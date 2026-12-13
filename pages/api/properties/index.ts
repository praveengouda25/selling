import type { NextApiRequest, NextApiResponse } from "next";
import { configured, currentProfile, db, dbCount, publicProperty, publicImageUrl, rateLimited, uploadImage, removeImages } from "../../../lib/supabase";
import { randomUUID } from "crypto";
import { readFile, unlink } from "fs/promises";
import formidable, { File } from "formidable";

export const config = { api: { bodyParser: false, responseLimit: "12mb" } };
const MAX_IMAGES = 5;
const MAX_SIZE = 5 * 1024 * 1024;
const allowedTypes: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const allowedFacing = ["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"];
const allowedAvailability = ["available", "under_offer", "sold", "rented"];
const allowedAmenities = ["Balcony", "Covered Parking", "Lift", "Garden", "Security", "Solar", "Clubhouse", "Drainage"];

function parseForm(req: NextApiRequest): Promise<{ fields: formidable.Fields; files: formidable.Files }> {
  const form = formidable({ multiples: true, maxFiles: MAX_IMAGES, maxFileSize: MAX_SIZE });
  return new Promise((resolve, reject) => form.parse(req, (error, fields, files) => error ? reject(error) : resolve({ fields, files })));
}
function validImageContent(file: Buffer, type: string) {
  if (type === "image/jpeg") return file.length > 3 && file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff;
  if (type === "image/png") return file.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === "image/webp") return file.subarray(0,4).toString() === "RIFF" && file.subarray(8,12).toString() === "WEBP";
  return false;
}
const field = (fields: formidable.Fields, name: string) => {
  const v = fields[name]; return (Array.isArray(v) ? v[0] : v)?.toString().trim() || "";
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Property service is not configured." });
  if (req.method === "GET") {
    try {
      const params = new URLSearchParams({ select: "*", listing_status: "eq.approved", order: "is_featured.desc,created_at.desc" });
      const search = String(req.query.search || "").trim().slice(0, 80).replace(/[(),]/g, "");
      const category = String(req.query.category || "").trim().slice(0, 80).replace(/[(),]/g, "");
      const propertyType = String(req.query.type || "").trim().slice(0, 80).replace(/[(),]/g, "");
      const location = String(req.query.location || "").trim().slice(0, 80).replace(/[(),]/g, "");
      const minPrice = Number(req.query.min_price), maxPrice = Number(req.query.max_price);
      const minArea = Number(req.query.min_area);
      const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(60, Math.max(1, Number(req.query.limit) || 60));
      if (search) params.set("or", `(property_title.ilike.*${search}*,property_location.ilike.*${search}*,property_description.ilike.*${search}*)`);
      if (category) params.set("property_category", `eq.${category}`);
      if (propertyType) params.set("property_type", `eq.${propertyType}`);
      if (location) params.set("property_location", `ilike.*${location}*`);
      if (Number.isFinite(minPrice) && minPrice > 0 && Number.isFinite(maxPrice) && maxPrice > 0) params.set("and", `(expected_price.gte.${minPrice},expected_price.lte.${maxPrice})`);
      else if (Number.isFinite(minPrice) && minPrice > 0) params.set("expected_price", `gte.${minPrice}`);
      else if (Number.isFinite(maxPrice) && maxPrice > 0) params.set("expected_price", `lte.${maxPrice}`);
      if (Number.isFinite(minArea) && minArea > 0) params.set("area_sqft", `gte.${minArea}`);
      const sort = String(req.query.sort || "newest");
      params.set("order", sort === "price_asc" ? "expected_price.asc" : sort === "price_desc" ? "expected_price.desc" : sort === "area_asc" ? "area_sqft.asc" : sort === "area_desc" ? "area_sqft.desc" : "is_featured.desc,created_at.desc");
      params.set("limit", String(limit)); params.set("offset", String((page - 1) * limit));
      const rows = await db<any[]>("properties", `?${params.toString()}`);
      const countParams = new URLSearchParams(params); countParams.set("select", "id"); countParams.delete("limit"); countParams.delete("offset"); countParams.delete("order");
      const total = await dbCount("properties", `?${countParams.toString()}`);
      res.setHeader("X-Total-Count", String(total));
      const ids = rows.map((row) => row.id);
      const images = ids.length ? await db<any[]>("property_images", `?property_id=in.(${ids.join(",")})&select=*&order=display_order.asc`) : [];
      res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
      return res.status(200).json(rows.map((row) => publicProperty(row, images.filter((image) => image.property_id === row.id))));
    } catch { return res.status(503).json({ detail: "Listings are temporarily unavailable." }); }
  }
  if (req.method !== "POST") return res.status(405).json({ detail: "Method not allowed." });
  if (await rateLimited(req, 4, 60_000)) return res.status(429).json({ detail: "Too many property submissions. Please try again shortly." });

  const uploaded: string[] = [];
  const temporaryFiles: string[] = [];
  let propertyId: string | undefined;
  try {
    const { fields, files } = await parseForm(req);
    const title = field(fields, "title"), category = field(fields, "category"), propertyType = field(fields, "property_type"), location = field(fields, "location");
    const area = Number(field(fields, "area_sqft")), price = Number(field(fields, "expected_price"));
    const description = field(fields, "description"), sellerName = field(fields, "seller_full_name"), phone = field(fields, "seller_phone"), email = field(fields, "seller_email");
    const imagesRaw = files.images;
    const images = (Array.isArray(imagesRaw) ? imagesRaw : imagesRaw ? [imagesRaw] : []) as File[];
    temporaryFiles.push(...images.map((image) => image.filepath));
    const bedroomsText=field(fields,"bedrooms"),bathroomsText=field(fields,"bathrooms");
    const city = field(fields, "city") || "Mysuru";
    const locality = field(fields, "locality") || location.split(",")[0].trim();
    const ageText = field(fields, "property_age_years");
    const propertyAge = ageText ? Number(ageText) : null;
    const facing = field(fields, "property_facing");
    const propertyStatus = field(fields, "property_status") || "available";
    const ownershipType = field(fields, "ownership_type");
    const roadAccess = field(fields, "road_access");
    const boolValue = (value: string) => value === "true" ? true : value === "false" ? false : null;
    const amenitiesText = field(fields, "amenities");
    let amenities: string[] = [];
    try { amenities = amenitiesText ? JSON.parse(amenitiesText) : []; } catch { amenities = []; }
    const primaryImageIndex = Number(field(fields, "primary_image_index"));
    if (!title || title.length > 255 || !category || category.length>80 || !propertyType || propertyType.length>80 || !location || location.length > 255 || city.length > 120 || locality.length > 120 || !Number.isFinite(area) || area < 1 || area>9999999999 || !Number.isFinite(price) || price < 1 || price>999999999999 || !description || description.length > 12000 || !sellerName || sellerName.length > 160 || field(fields, "seller_occupation").length > 120 || !/^\+?[0-9\s()-]{8,20}$/.test(phone) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || field(fields, "ownership_confirmation") !== "true" || field(fields,"terms_confirmation")!=="true" || !["Phone","WhatsApp","Email"].includes(field(fields,"preferred_contact")||"Phone") || !allowedAvailability.includes(propertyStatus) || (facing && !allowedFacing.includes(facing)) || ownershipType.length > 80 || roadAccess.length > 200 || (ageText && (!Number.isInteger(propertyAge) || propertyAge! < 0 || propertyAge! > 200)) || !Array.isArray(amenities) || amenities.length > 30 || amenities.some((item) => typeof item !== "string" || !allowedAmenities.includes(item)) || (bedroomsText && (!Number.isInteger(Number(bedroomsText)) || Number(bedroomsText)<0)) || (bathroomsText && (!Number.isInteger(Number(bathroomsText)) || Number(bathroomsText)<0))) {
      return res.status(422).json({ detail: "Complete all required property, seller, and ownership fields with valid values." });
    }
    if (images.length < 1) return res.status(422).json({ detail: "Upload at least one property photo before submitting." });
    if (images.length > MAX_IMAGES || !Number.isInteger(primaryImageIndex) || primaryImageIndex < 0 || primaryImageIndex >= images.length || images.some((image) => image.size <= 0 || image.size > MAX_SIZE || !image.mimetype || !allowedTypes[image.mimetype])) return res.status(422).json({ detail: "Upload one to five JPEG, PNG, or WebP photos, each no larger than 5 MB, and select a primary photo." });
    const slugBase = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "property";
    const slug = `${slugBase}-${randomUUID().slice(0, 8)}`;
    const profile = await currentProfile(req).catch(() => null);
    const matchingProfiles = profile ? [] : await db<any[]>("profiles", `?or=(email.eq.${encodeURIComponent(email.toLowerCase())},mobile_number.eq.${encodeURIComponent(phone)})&select=id&limit=1`).catch(() => []);
    const sellerUserId = profile?.id || matchingProfiles[0]?.id || null;
    const inserted = await db<any[]>("properties", "?select=id,property_reference", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ property_title: title, property_slug: slug, property_category: category, property_type: propertyType, property_location: location, city, locality: locality || null, area_sqft: area, expected_price: price, bedrooms: field(fields, "bedrooms") ? Number(field(fields, "bedrooms")) : null, bathrooms: field(fields, "bathrooms") ? Number(field(fields, "bathrooms")) : null, property_description: description, property_status: propertyStatus, listing_status: "pending", seller_user_id: sellerUserId, property_age_years: propertyAge, ownership_type: ownershipType || null, property_facing: facing || null, amenities, road_access: roadAccess || null, water_available: boolValue(field(fields, "water_available")), electricity_available: boolValue(field(fields, "electricity_available")) }) });
    propertyId = inserted[0].id;
    const ref = inserted[0].property_reference;
    await db("sellers", "", { method: "POST", body: JSON.stringify({ property_id: propertyId, user_id: sellerUserId, seller_full_name: sellerName, seller_occupation: field(fields, "seller_occupation") || null, mobile_number: phone, email: email.toLowerCase(), preferred_contact: field(fields, "preferred_contact") || "Phone", ownership_confirmation: true, terms_confirmation: true }) });
    const imageRows = [];
    for (let i = 0; i < images.length; i++) {
      const image = images[i], ext = allowedTypes[image.mimetype || ""];
      const path = `${propertyId}/${randomUUID()}.${ext}`;
      const bytes=await readFile(image.filepath);
      if(!validImageContent(bytes,image.mimetype||"")) throw new Error("Invalid image contents.");
      await uploadImage(path, bytes, image.mimetype || "image/jpeg"); uploaded.push(path);
      imageRows.push({ property_id: propertyId, image_url: publicImageUrl(path), storage_path: path, is_primary: i === primaryImageIndex, display_order: i });
    }
    if (imageRows.length) await db("property_images", "", { method: "POST", body: JSON.stringify(imageRows) });
    return res.status(201).json({ property_code: ref, approval_status: "pending", image_count: imageRows.length });
  } catch (error: any) {
    if (uploaded.length) await removeImages(uploaded).catch(() => undefined);
    if (propertyId) await db("properties", `?id=eq.${propertyId}`, { method: "DELETE" }).catch(() => undefined);
    return res.status(error?.httpCode === 413 ? 413 : error?.status || 400).json({ detail: "Unable to submit the property. Check the supplied details and try again." });
  } finally {
    await Promise.all(temporaryFiles.map((path) => unlink(path).catch(() => undefined)));
  }
}
