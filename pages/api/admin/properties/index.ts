import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, publicProperty, requireRole } from "../../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  const admin = await requireRole(req, res, ["admin", "property_manager"]); if (!admin) return;
  try {
    const rows = await db<any[]>("properties", "?select=*&order=created_at.desc");
    const ids = rows.map(x => x.id);
    const [images, sellers] = await Promise.all([
      ids.length ? db<any[]>("property_images", `?property_id=in.(${ids.join(",")})&order=display_order.asc`) : Promise.resolve([]),
      ids.length ? db<any[]>("sellers", `?property_id=in.(${ids.join(",")})`) : Promise.resolve([]),
    ]);
    return res.status(200).json(rows.map((row) => {
      const seller = sellers.find((x) => x.property_id === row.id);
      const propertyImages = images.filter((x) => x.property_id === row.id).sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order);
      return { ...publicProperty(row, propertyImages), id: row.id, city: row.city, locality: row.locality, property_status: row.property_status, images: propertyImages.map((image) => ({ id: image.id, image_url: image.image_url, storage_path: image.storage_path, is_primary: image.is_primary, display_order: image.display_order })), seller: seller ? { full_name: seller.seller_full_name, email: seller.email, phone: seller.mobile_number, occupation: seller.seller_occupation || "", preferred_contact: seller.preferred_contact, ownership_confirmation: seller.ownership_confirmation } : { full_name: "", email: null, phone: "", occupation: "", preferred_contact: "Phone", ownership_confirmation: true }, rejection_feedback: row.rejection_reason };
    }));
  } catch { return res.status(503).json({ detail: "Unable to load property submissions." }); }
}
