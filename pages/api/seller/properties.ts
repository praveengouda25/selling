import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, requireRole } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Seller service is not configured." });
  const profile = await requireRole(req, res, ["seller", "admin", "property_manager"]); if (!profile) return;
  try {
    const rows = await db<any[]>("properties", `?seller_user_id=eq.${profile.id}&select=id,property_reference,property_title,property_location,listing_status,rejection_reason&order=created_at.desc`);
    return res.status(200).json(rows.map((x) => ({ id: x.id, property_code: x.property_reference, title: x.property_title, location: x.property_location, approval_status: x.listing_status, rejection_feedback: x.rejection_reason })));
  } catch { return res.status(503).json({ detail: "Unable to load your properties." }); }
}
