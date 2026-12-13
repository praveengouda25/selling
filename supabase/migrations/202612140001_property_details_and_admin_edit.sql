-- Add optional property and seller details without changing or deleting existing records.
alter table public.properties
  add column if not exists property_age_years integer,
  add column if not exists ownership_type text,
  add column if not exists property_facing text,
  add column if not exists amenities text[] not null default '{}'::text[],
  add column if not exists road_access text,
  add column if not exists water_available boolean,
  add column if not exists electricity_available boolean;

alter table public.sellers
  add column if not exists seller_occupation text;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.properties'::regclass
      and conname = 'properties_property_age_years_check'
  ) then
    alter table public.properties
      add constraint properties_property_age_years_check
      check (property_age_years is null or property_age_years between 0 and 200);
  end if;

  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.properties'::regclass
      and conname = 'properties_property_facing_check'
  ) then
    alter table public.properties
      add constraint properties_property_facing_check
      check (property_facing is null or property_facing in (
        'North', 'South', 'East', 'West', 'North-East', 'North-West', 'South-East', 'South-West'
      ));
  end if;
end;
$$;

-- Perform the property, seller, and image-record edits as one database transaction.
-- Storage uploads happen before this call; obsolete files are removed after it commits.
create or replace function public.admin_update_property(
  p_property_id uuid,
  p_actor_id uuid,
  p_property jsonb,
  p_seller jsonb,
  p_images jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  old_status text;
  old_paths text[];
  image_item record;
  existing_count integer;
  primary_count integer;
  new_count integer;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_actor_id and role in ('admin', 'property_manager')
  ) then
    raise exception 'Not authorized to edit properties' using errcode = '42501';
  end if;

  select listing_status into old_status
  from public.properties where id = p_property_id for update;
  if not found then
    raise exception 'Property not found' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_images) is distinct from 'array'
    or jsonb_array_length(p_images) < 1
    or jsonb_array_length(p_images) > 5 then
    raise exception 'A property must have between one and five images' using errcode = '22023';
  end if;

  select count(*) filter (where coalesce((value->>'is_primary')::boolean, false)),
         count(*) filter (where value->>'kind' = 'existing'),
         count(*) filter (where value->>'kind' = 'new')
    into primary_count, existing_count, new_count
  from jsonb_array_elements(p_images);
  if primary_count <> 1 then
    raise exception 'Exactly one property image must be primary' using errcode = '22023';
  end if;
  if existing_count <> (
    select count(distinct (value->>'id')::uuid)
    from jsonb_array_elements(p_images) where value->>'kind' = 'existing'
  ) then
    raise exception 'Duplicate image record' using errcode = '22023';
  end if;
  if existing_count <> (
    select count(*) from public.property_images i
    where i.property_id = p_property_id and i.id in (
      select (value->>'id')::uuid from jsonb_array_elements(p_images)
      where value->>'kind' = 'existing'
    )
  ) then
    raise exception 'Image does not belong to this property' using errcode = '22023';
  end if;
  if new_count <> (
    select count(*) from jsonb_array_elements(p_images)
    where value->>'kind' = 'new' and nullif(value->>'storage_path', '') is not null
      and nullif(value->>'image_url', '') is not null
  ) then
    raise exception 'Invalid new image record' using errcode = '22023';
  end if;

  select coalesce(array_agg(i.storage_path), array[]::text[])
    into old_paths
  from public.property_images i
  where i.property_id = p_property_id
    and not exists (
      select 1 from jsonb_array_elements(p_images) entry
      where entry->>'kind' = 'existing' and (entry->>'id')::uuid = i.id
    );

  update public.properties set
    property_title = p_property->>'property_title',
    property_slug = p_property->>'property_slug',
    property_category = p_property->>'property_category',
    property_type = p_property->>'property_type',
    property_location = p_property->>'property_location',
    city = p_property->>'city',
    locality = nullif(p_property->>'locality', ''),
    area_sqft = (p_property->>'area_sqft')::numeric,
    expected_price = (p_property->>'expected_price')::numeric,
    bedrooms = nullif(p_property->>'bedrooms', '')::integer,
    bathrooms = nullif(p_property->>'bathrooms', '')::integer,
    property_description = p_property->>'property_description',
    property_status = p_property->>'property_status',
    listing_status = p_property->>'listing_status',
    is_featured = coalesce((p_property->>'is_featured')::boolean, false),
    is_verified = coalesce((p_property->>'is_verified')::boolean, false),
    property_age_years = nullif(p_property->>'property_age_years', '')::integer,
    ownership_type = nullif(p_property->>'ownership_type', ''),
    property_facing = nullif(p_property->>'property_facing', ''),
    amenities = array(select jsonb_array_elements_text(coalesce(p_property->'amenities', '[]'::jsonb))),
    road_access = nullif(p_property->>'road_access', ''),
    water_available = nullif(p_property->>'water_available', '')::boolean,
    electricity_available = nullif(p_property->>'electricity_available', '')::boolean
  where id = p_property_id;

  insert into public.sellers (
    property_id, user_id, seller_full_name, mobile_number, email,
    preferred_contact, ownership_confirmation, terms_confirmation, seller_occupation
  ) values (
    p_property_id,
    (select seller_user_id from public.properties where id = p_property_id),
    p_seller->>'seller_full_name', p_seller->>'mobile_number', lower(p_seller->>'email'),
    p_seller->>'preferred_contact', coalesce((p_seller->>'ownership_confirmation')::boolean, true),
    true, nullif(p_seller->>'seller_occupation', '')
  )
  on conflict (property_id) do update set
    user_id = excluded.user_id,
    seller_full_name = excluded.seller_full_name,
    mobile_number = excluded.mobile_number,
    email = excluded.email,
    preferred_contact = excluded.preferred_contact,
    ownership_confirmation = excluded.ownership_confirmation,
    seller_occupation = excluded.seller_occupation;

  for image_item in
    select value, ordinality from jsonb_array_elements(p_images) with ordinality
  loop
    if image_item.value->>'kind' = 'existing' then
      update public.property_images set
        is_primary = (image_item.value->>'is_primary')::boolean,
        display_order = (image_item.ordinality - 1)::integer
      where id = (image_item.value->>'id')::uuid and property_id = p_property_id;
    elsif image_item.value->>'kind' = 'new' then
      insert into public.property_images (
        property_id, image_url, storage_path, is_primary, display_order
      ) values (
        p_property_id, image_item.value->>'image_url', image_item.value->>'storage_path',
        (image_item.value->>'is_primary')::boolean, (image_item.ordinality - 1)::integer
      );
    else
      raise exception 'Unknown image type' using errcode = '22023';
    end if;
  end loop;

  delete from public.property_images i
  where i.property_id = p_property_id
    and not exists (
      select 1 from jsonb_array_elements(p_images) entry
      where entry->>'kind' = 'existing' and (entry->>'id')::uuid = i.id
    );

  if old_status is distinct from p_property->>'listing_status' then
    insert into public.property_status_history (property_id, changed_by, old_status, new_status, reason)
    values (p_property_id, p_actor_id, old_status, p_property->>'listing_status', 'Status changed while editing property');
  end if;

  insert into public.admin_activity_logs (admin_id, action, entity_type, entity_id, details)
  values (
    p_actor_id, 'edit', 'property', p_property_id,
    jsonb_build_object('property_title', p_property->>'property_title', 'listing_status', p_property->>'listing_status', 'image_count', jsonb_array_length(p_images))
  );

  return jsonb_build_object('obsolete_storage_paths', to_jsonb(old_paths));
end;
$$;

revoke all on function public.admin_update_property(uuid, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.admin_update_property(uuid, uuid, jsonb, jsonb, jsonb) to service_role;
