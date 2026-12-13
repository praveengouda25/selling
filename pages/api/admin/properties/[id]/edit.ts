import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "crypto";
import { readFile, unlink } from "fs/promises";
import formidable, { File } from "formidable";
import { configured, db, publicImageUrl, removeImages, requireRole, sameOrigin, uploadImage } from "../../../../../lib/supabase";

export const config = { api: { bodyParser: false, responseLimit: "12mb" } };
const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const allowedTypes: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const allowedFacing = ["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"];
const allowedAmenities = ["Balcony", "Covered Parking", "Lift", "Garden", "Security", "Solar", "Clubhouse", "Drainage"];

function parseForm(req: NextApiRequest) {
  const form = formidable({ multiples: true, maxFiles: MAX_IMAGES, maxFileSize: MAX_IMAGE_SIZE, maxTotalFileSize: MAX_IMAGES * MAX_IMAGE_SIZE });
  return new Promise<{ fields: formidable.Fields; files: formidable.Files }>((resolve, reject) => {
    form.parse(req, (error, fields, files) => error ? reject(error) : resolve({ fields, files }));
  });
}

const field = (fields: formidable.Fields, name: string) => {
  const value = fields[name];
  return (Array.isArray(value) ? value[0] : value)?.toString().trim() || "";
};

function validImageContent(bytes: Buffer, type: string) {
  if (type === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  return false;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PATCH") return res.status(405).json({ detail: "Method not allowed." });
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  if (!sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  const admin = await requireRole(req, res, ["admin", "property_manager"]);
  if (!admin) return;

  const uploaded: string[] = [];
  const temporaryFiles: string[] = [];
  try {
    const { fields, files } = await parseForm(req);
    const rawPayload = field(fields, "property_payload");
    let payload: any;
    try { payload = JSON.parse(rawPayload); } catch { return res.status(422).json({ detail: "The property edit form is invalid." }); }
    const propertyId = String(req.query.id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(propertyId)) return res.status(400).json({ detail: "Invalid property reference." });

    const currentRows = await db<any[]>("properties", `?id=eq.${encodeURIComponent(propertyId)}&select=property_title,property_slug&limit=1`);
    if (!currentRows.length) return res.status(404).json({ detail: "Property not found." });
    const current = currentRows[0];

    const title = typeof payload.property_title === "string" ? payload.property_title.trim() : "";
    const category = typeof payload.property_category === "string" ? payload.property_category.trim() : "";
    const propertyType = typeof payload.property_type === "string" ? payload.property_type.trim() : "";
    const location = typeof payload.property_location === "string" ? payload.property_location.trim() : "";
    const city = typeof payload.city === "string" && payload.city.trim() ? payload.city.trim() : "Mysuru";
    const locality = typeof payload.locality === "string" ? payload.locality.trim() : "";
    const area = Number(payload.area_sqft);
    const price = Number(payload.expected_price);
    const bedrooms = payload.bedrooms === "" || payload.bedrooms === null ? null : Number(payload.bedrooms);
    const bathrooms = payload.bathrooms === "" || payload.bathrooms === null ? null : Number(payload.bathrooms);
    const age = payload.property_age_years === "" || payload.property_age_years === null ? null : Number(payload.property_age_years);
    const description = typeof payload.property_description === "string" ? payload.property_description.trim() : "";
    const status = String(payload.listing_status || "");
    const availability = String(payload.property_status || "");
    const facing = payload.property_facing ? String(payload.property_facing) : null;
    const amenities = Array.isArray(payload.amenities) ? payload.amenities : [];
    const seller = payload.seller || {};
    const sellerName = typeof seller.seller_full_name === "string" ? seller.seller_full_name.trim() : "";
    const sellerPhone = typeof seller.mobile_number === "string" ? seller.mobile_number.trim() : "";
    const sellerEmail = typeof seller.email === "string" ? seller.email.trim().toLowerCase() : "";
    const sellerOccupation = typeof seller.seller_occupation === "string" ? seller.seller_occupation.trim() : "";
    const preferredContact = String(seller.preferred_contact || "");

    if (!title || title.length > 255 || !category || category.length > 80 || !propertyType || propertyType.length > 80 || !location || location.length > 255 || city.length > 120 || locality.length > 120 || !Number.isFinite(area) || area <= 0 || !Number.isFinite(price) || price <= 0 || !description || description.length > 12000 || !["pending", "approved", "rejected", "draft", "archived"].includes(status) || !["available", "under_offer", "sold", "rented"].includes(availability) || (bedrooms !== null && (!Number.isInteger(bedrooms) || bedrooms < 0)) || (bathrooms !== null && (!Number.isInteger(bathrooms) || bathrooms < 0)) || (age !== null && (!Number.isInteger(age) || age < 0 || age > 200)) || (facing !== null && !allowedFacing.includes(facing)) || (payload.ownership_type && String(payload.ownership_type).length > 80) || (payload.road_access && String(payload.road_access).length > 200) || ![null, true, false].includes(payload.water_available) || ![null, true, false].includes(payload.electricity_available) || !Array.isArray(amenities) || amenities.length > 30 || amenities.some((item: unknown) => typeof item !== "string" || !allowedAmenities.includes(item)) || !sellerName || sellerName.length > 160 || sellerOccupation.length > 120 || !/^\+?[0-9\s()-]{8,20}$/.test(sellerPhone) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sellerEmail) || !["Phone", "WhatsApp", "Email"].includes(preferredContact) || seller.ownership_confirmation !== true) {
      return res.status(422).json({ detail: "Check the property and seller fields, then try again." });
    }

    const imagesRaw = files.new_images;
    const newFiles = (Array.isArray(imagesRaw) ? imagesRaw : imagesRaw ? [imagesRaw] : []) as File[];
    temporaryFiles.push(...newFiles.map((file) => file.filepath));
    let manifest: any[];
    try { manifest = JSON.parse(field(fields, "image_manifest")); } catch { return res.status(422).json({ detail: "Choose between one and five valid property images." }); }
    if (!Array.isArray(manifest) || manifest.length < 1 || manifest.length > MAX_IMAGES || manifest.filter((image) => image?.is_primary === true).length !== 1) return res.status(422).json({ detail: "Keep at least one image and select exactly one primary photo." });
    if (newFiles.some((file) => file.size <= 0 || file.size > MAX_IMAGE_SIZE || !file.mimetype || !allowedTypes[file.mimetype])) return res.status(422).json({ detail: "Use JPEG, PNG, or WebP images no larger than 5 MB each." });

    const usedUploadIndexes = new Set<number>();
    const newManifestItems = manifest.filter((image) => image?.kind === "new");
    for (const image of newManifestItems) {
      if (!Number.isInteger(image.upload_index)) return res.status(422).json({ detail: "The selected image list is invalid." });
      const uploadIndex = Number(image.upload_index);
      if (uploadIndex < 0 || uploadIndex >= newFiles.length || usedUploadIndexes.has(uploadIndex)) return res.status(422).json({ detail: "The selected image list is invalid." });
      usedUploadIndexes.add(uploadIndex);
    }
    if (usedUploadIndexes.size !== newFiles.length) return res.status(422).json({ detail: "The selected image list is incomplete." });
    usedUploadIndexes.clear();
    const uploadBuffers: Buffer[] = [];
    for (const file of newFiles) {
      const bytes = await readFile(file.filepath);
      if (!validImageContent(bytes, file.mimetype || "")) return res.status(422).json({ detail: "One of the selected files is not a valid image." });
      uploadBuffers.push(bytes);
    }
    const rpcImages: Record<string, unknown>[] = [];
    for (let order = 0; order < manifest.length; order++) {
      const image = manifest[order];
      if (image?.kind === "existing" && typeof image.id === "string") {
        rpcImages.push({ kind: "existing", id: image.id, is_primary: image.is_primary === true });
      } else if (image?.kind === "new" && Number.isInteger(image.upload_index)) {
        const uploadIndex = Number(image.upload_index);
        if (uploadIndex < 0 || uploadIndex >= newFiles.length || usedUploadIndexes.has(uploadIndex)) return res.status(422).json({ detail: "The selected image list is invalid." });
        usedUploadIndexes.add(uploadIndex);
        const file = newFiles[uploadIndex];
        const bytes = uploadBuffers[uploadIndex];
        const storagePath = `${propertyId}/${randomUUID()}.${allowedTypes[file.mimetype || ""]}`;
        await uploadImage(storagePath, bytes, file.mimetype || "image/jpeg");
        uploaded.push(storagePath);
        rpcImages.push({ kind: "new", storage_path: storagePath, image_url: publicImageUrl(storagePath), is_primary: image.is_primary === true });
      } else {
        return res.status(422).json({ detail: "The selected image list is invalid." });
      }
    }
    const baseSlug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "property";
    const propertySlug = title === current.property_title ? current.property_slug : `${baseSlug}-${randomUUID().slice(0, 8)}`;
    const propertyPayload = {
      property_title: title, property_slug: propertySlug, property_category: category, property_type: propertyType,
      property_location: location, city, locality, area_sqft: area, expected_price: price,
      bedrooms, bathrooms, property_description: description, property_status: availability, listing_status: status,
      is_featured: payload.is_featured === true, is_verified: payload.is_verified === true,
      property_age_years: age, ownership_type: payload.ownership_type || null, property_facing: facing,
      amenities, road_access: payload.road_access || null, water_available: payload.water_available,
      electricity_available: payload.electricity_available,
    };
    const result = await db<any>("rpc/admin_update_property", "", {
      method: "POST",
      body: JSON.stringify({
        p_property_id: propertyId,
        p_actor_id: admin.id,
        p_property: propertyPayload,
        p_seller: { seller_full_name: sellerName, mobile_number: sellerPhone, email: sellerEmail, seller_occupation: sellerOccupation, preferred_contact: preferredContact, ownership_confirmation: true },
        p_images: rpcImages,
      }),
    });
    const obsolete = Array.isArray(result?.obsolete_storage_paths) ? result.obsolete_storage_paths.filter((path: unknown) => typeof path === "string") : [];
    let imageCleanupPending = false;
    try { await removeImages(obsolete); } catch { imageCleanupPending = obsolete.length > 0; }
    return res.status(200).json({ updated: true, image_cleanup_pending: imageCleanupPending });
  } catch (error: any) {
    await removeImages(uploaded).catch(() => undefined);
    if (error?.status === 409) return res.status(409).json({ detail: "A property with those details already exists. Check the title and try again." });
    return res.status(error?.httpCode === 413 ? 413 : 503).json({ detail: "Unable to save property changes. Confirm the latest property migration is applied and try again." });
  } finally {
    await Promise.all(temporaryFiles.map((path) => unlink(path).catch(() => undefined)));
  }
}
