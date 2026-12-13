-- V9 Properties schema. Run in Supabase SQL Editor or with Supabase CLI.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text unique,
  mobile_number text unique,
  role text not null default 'seller' check (role in ('admin','property_manager','seller')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null default 'Mysuru',
  locality text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (name, city)
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  property_reference text not null unique default ('V9-' || upper(substr(encode(gen_random_bytes(8),'hex'),1,8))),
  property_title text not null,
  property_slug text not null unique,
  property_category text not null,
  category_id uuid references public.categories(id) on delete set null,
  property_type text not null,
  property_location text not null,
  location_id uuid references public.locations(id) on delete set null,
  city text not null default 'Mysuru',
  locality text,
  area_sqft numeric(12,2) not null check (area_sqft > 0),
  expected_price numeric(14,2) not null check (expected_price > 0),
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  bathrooms integer check (bathrooms is null or bathrooms >= 0),
  property_description text not null,
  property_status text not null default 'available' check (property_status in ('available','under_offer','sold','rented')),
  listing_status text not null default 'pending' check (listing_status in ('pending','approved','rejected','draft','archived')),
  rejection_reason text,
  is_featured boolean not null default false,
  is_verified boolean not null default false,
  seller_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references public.properties(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  seller_full_name text not null,
  mobile_number text not null,
  email text not null,
  preferred_contact text not null default 'Phone' check (preferred_contact in ('Phone','WhatsApp','Email')),
  ownership_confirmation boolean not null default false check (ownership_confirmation),
  terms_confirmation boolean not null default false check (terms_confirmation),
  created_at timestamptz not null default now()
);

create table public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  image_url text not null,
  storage_path text not null unique,
  is_primary boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties(id) on delete set null,
  customer_name text not null,
  mobile_number text,
  email text not null,
  subject text,
  message text not null,
  inquiry_status text not null default 'new' check (inquiry_status in ('new','contacted','qualified','closed','spam')),
  dedupe_key text unique,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.saved_properties (
  user_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, property_id)
);

create table public.property_status_history (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  changed_by uuid references public.profiles(id) on delete set null,
  old_status text,
  new_status text not null,
  reason text,
  created_at timestamptz not null default now()
);

create table public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.api_rate_limits (
  request_key text primary key,
  window_started_at timestamptz not null,
  hits integer not null check (hits > 0)
);
alter table public.api_rate_limits enable row level security;

create function public.consume_api_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare allowed boolean;
begin
  insert into public.api_rate_limits as current_limit (request_key, window_started_at, hits)
  values (p_key, now(), 1)
  on conflict (request_key) do update set
    window_started_at = case when current_limit.window_started_at < now() - make_interval(secs => p_window_seconds) then now() else current_limit.window_started_at end,
    hits = case when current_limit.window_started_at < now() - make_interval(secs => p_window_seconds) then 1 else current_limit.hits + 1 end
  returning hits <= p_limit into allowed;
  return allowed;
end;
$$;
revoke all on function public.consume_api_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, integer, integer) to service_role;

create index properties_public_idx on public.properties (listing_status, created_at desc);
create index properties_category_idx on public.properties (category_id, property_category);
create index properties_location_idx on public.properties (location_id, city, locality);
create index properties_price_idx on public.properties (expected_price);
create index properties_featured_idx on public.properties (is_featured) where is_featured;
create index properties_slug_idx on public.properties (property_slug);
create index property_images_property_idx on public.property_images (property_id, display_order);
create index inquiries_property_idx on public.inquiries (property_id, created_at desc);
create index inquiries_status_idx on public.inquiries (inquiry_status, created_at desc);
create index status_history_property_idx on public.property_status_history (property_id, created_at desc);
create index admin_logs_created_idx on public.admin_activity_logs (created_at desc);

create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger properties_updated_at before update on public.properties for each row execute function public.set_updated_at();

create function public.link_property_catalog() returns trigger language plpgsql as $$
declare category_slug text;
begin
  category_slug := trim(both '-' from regexp_replace(lower(new.property_category), '[^a-z0-9]+', '-', 'g'));
  insert into public.categories (name, slug) values (new.property_category, category_slug)
    on conflict (slug) do update set name = excluded.name
    returning id into new.category_id;
  insert into public.locations (name, city, locality) values (coalesce(nullif(new.locality,''), new.property_location), new.city, coalesce(nullif(new.locality,''), new.property_location))
    on conflict (name, city) do update set locality = excluded.locality
    returning id into new.location_id;
  return new;
end;
$$;
create trigger properties_catalog_refs before insert or update of property_category, property_location, city, locality on public.properties
for each row execute function public.link_property_catalog();

-- Role assignment is intentionally only available to trusted server-side code.
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.locations enable row level security;
alter table public.properties enable row level security;
alter table public.sellers enable row level security;
alter table public.property_images enable row level security;
alter table public.inquiries enable row level security;
alter table public.saved_properties enable row level security;
alter table public.property_status_history enable row level security;
alter table public.admin_activity_logs enable row level security;

create policy "Public read active categories" on public.categories for select using (is_active);
create policy "Public read active locations" on public.locations for select using (is_active);
create policy "Public and owners read approved or own properties" on public.properties for select using (listing_status = 'approved' or auth.uid() = seller_user_id);
create policy "Public and owners read approved or own property images" on public.property_images for select using (
  exists (select 1 from public.properties p where p.id = property_id and (p.listing_status = 'approved' or p.seller_user_id = auth.uid()))
);
create policy "Users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users manage own saved properties" on public.saved_properties for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Sellers read their own contact records" on public.sellers for select using (auth.uid() = user_id);
create policy "Sellers read their own status history" on public.property_status_history for select using (
  exists (select 1 from public.properties p where p.id = property_id and p.seller_user_id = auth.uid())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-images','property-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Read public property images" on storage.objects for select to public
using (bucket_id = 'property-images');
