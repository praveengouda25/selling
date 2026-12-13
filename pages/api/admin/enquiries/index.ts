import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, requireRole, sameOrigin } from "../../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  const admin = await requireRole(req, res, ["admin", "property_manager"]); if (!admin) return;
  if (req.method !== "GET" && !sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  try {
    if (req.method === "GET") {
      const rows = await db<any[]>("inquiries", "?select=*&order=created_at.desc");
      const ids = Array.from(new Set(rows.map((x) => x.property_id).filter(Boolean)));
      const properties = ids.length ? await db<any[]>("properties", `?id=in.(${ids.join(",")})&select=id,property_reference,property_title,property_slug`) : [];
      return res.status(200).json(rows.map((x) => ({ ...x, property: properties.find((p) => p.id === x.property_id) || null })));
    }
    if (req.method === "PATCH") {
      const id = String(req.body?.id || ""), status = String(req.body?.inquiry_status || "");
      if (!id || !["new", "contacted", "qualified", "closed", "spam"].includes(status)) return res.status(422).json({ detail: "Choose a valid inquiry status." });
      await db("inquiries", `?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ inquiry_status: status, assigned_to: admin.id }) });
      await db("admin_activity_logs", "", { method: "POST", body: JSON.stringify({ admin_id: admin.id, action: "update_status", entity_type: "inquiry", entity_id: id, details: { status } }) });
      return res.status(200).json({ updated: true });
    }
    return res.status(405).end();
  } catch { return res.status(503).json({ detail: "Unable to process inquiries right now." }); }
}
