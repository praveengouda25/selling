import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, requireRole, sameOrigin } from "../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Account service is not configured." });
  const profile = await requireRole(req, res, ["seller", "admin", "property_manager"]); if (!profile) return;
  try {
    if (req.method === "GET") {
      const rows = await db<any[]>("saved_properties", `?user_id=eq.${profile.id}&select=property_id,created_at,properties!inner(id,property_reference,property_title,property_slug,property_location,expected_price,listing_status)&order=created_at.desc`);
      return res.status(200).json(rows.filter(row=>row.properties.listing_status==="approved"));
    }
    if (!sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
    const propertyId = String(req.body?.property_id || "");
    if (!propertyId) return res.status(422).json({ detail: "Choose a property." });
    if (req.method === "POST") {
      const rows = await db<any[]>("properties", `?id=eq.${encodeURIComponent(propertyId)}&listing_status=eq.approved&select=id&limit=1`);
      if (!rows.length) return res.status(404).json({ detail: "Property not found." });
      await db("saved_properties", "", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ user_id: profile.id, property_id: propertyId }) });
      return res.status(201).json({ saved: true });
    }
    if (req.method === "DELETE") {
      await db("saved_properties", `?user_id=eq.${profile.id}&property_id=eq.${encodeURIComponent(propertyId)}`, { method: "DELETE" });
      return res.status(200).json({ saved: false });
    }
    return res.status(405).end();
  } catch { return res.status(503).json({ detail: "Unable to update saved properties." }); }
}
