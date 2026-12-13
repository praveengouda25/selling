import type { NextApiRequest, NextApiResponse } from "next";
import { configured, dbCount, requireRole } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  const admin = await requireRole(req, res, ["admin", "property_manager"]); if (!admin) return;
  try {
    const [total_users,total_properties,pending_properties,approved_properties,rejected_properties,total_enquiries,new_contact_messages] = await Promise.all([
      dbCount("profiles", "?select=id"), dbCount("properties", "?select=id"),
      dbCount("properties", "?select=id&listing_status=eq.pending"), dbCount("properties", "?select=id&listing_status=eq.approved"),
      dbCount("properties", "?select=id&listing_status=eq.rejected"), dbCount("inquiries", "?select=id&property_id=not.is.null"),
      dbCount("inquiries", "?select=id&inquiry_status=eq.new&property_id=is.null"),
    ]);
    return res.status(200).json({ total_users,total_properties,pending_properties,approved_properties,rejected_properties,total_enquiries,new_contact_messages });
  } catch { return res.status(503).json({ detail: "Unable to load dashboard statistics." }); }
}
