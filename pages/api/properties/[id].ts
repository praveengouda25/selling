import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, publicProperty } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ detail: "Method not allowed." });
  if (!configured()) return res.status(503).json({ detail: "Property service is not configured." });
  try {
    const id = String(req.query.id || "");
    const by = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id) ? "id" : /^V9-/i.test(id) ? "property_reference" : "property_slug";
    const lookup = by === "property_reference" ? id.toUpperCase() : id;
    const rows = await db<any[]>("properties", `?${by}=eq.${encodeURIComponent(lookup)}&listing_status=eq.approved&limit=1`);
    if (!rows.length) return res.status(404).json({ detail: "Property not found." });
    const images = await db<any[]>("property_images", `?property_id=eq.${rows[0].id}&select=*&order=display_order.asc`);
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json(publicProperty(rows[0], images));
  } catch { return res.status(503).json({ detail: "Property details are temporarily unavailable." }); }
}
