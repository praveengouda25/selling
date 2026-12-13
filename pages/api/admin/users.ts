import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, requireRole, sameOrigin } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  const admin = await requireRole(req, res, ["admin"]); if (!admin) return;
  if (req.method !== "GET" && !sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  try {
    if (req.method === "GET") return res.status(200).json(await db<any[]>("profiles", "?select=id,full_name,email,mobile_number,role,created_at&order=created_at.desc"));
    if (req.method === "PATCH") {
      const id = String(req.body?.id || ""), role = String(req.body?.role || "");
      if (!id || id === admin.id || !["admin", "property_manager", "seller"].includes(role)) return res.status(422).json({ detail: "Choose a valid account and role." });
      await db("profiles", `?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ role }) });
      await db("admin_activity_logs", "", { method: "POST", body: JSON.stringify({ admin_id: admin.id, action: "change_role", entity_type: "profile", entity_id: id, details: { role } }) });
      return res.status(200).json({ updated: true });
    }
    return res.status(405).end();
  } catch { return res.status(503).json({ detail: "Unable to load or update accounts." }); }
}
