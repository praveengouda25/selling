import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, requireRole, sameOrigin } from "../../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  const admin = await requireRole(req, res, ["admin", "property_manager"]); if (!admin) return;
  if (req.method !== "GET" && !sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  const type = String(req.query.type || "");
  const table = type === "categories" ? "categories" : type === "locations" ? "locations" : null;
  if (!table) return res.status(404).json({ detail: "Catalog type not found." });
  try {
    if (req.method === "GET") return res.status(200).json(await db<any[]>(table, "?select=*&order=name.asc"));
    if (req.method === "POST") {
      const name = String(req.body?.name || "").trim().slice(0, 100);
      if (!name) return res.status(422).json({ detail: "Enter a name." });
      const row: Record<string, unknown> = { name, is_active: true };
      if (table === "categories") row.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      else { row.city = String(req.body?.city || "Mysuru").trim().slice(0, 100); row.locality = name; }
      const created = await db<any[]>(table, "?select=*", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
      return res.status(201).json(created[0]);
    }
    if (req.method === "PATCH") {
      const id = String(req.body?.id || ""), name = String(req.body?.name || "").trim().slice(0, 100);
      if (!id || !name) return res.status(422).json({ detail: "Choose a record and enter its name." });
      const updates: Record<string, unknown> = { name, is_active: req.body?.is_active !== false };
      if (table === "categories") updates.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      else updates.locality = name;
      await db(table, `?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(updates) });
      return res.status(200).json({ updated: true });
    }
    if (req.method === "DELETE") {
      const id = String(req.body?.id || "");
      if (!id) return res.status(422).json({ detail: "Choose a record to remove." });
      await db(table, `?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      return res.status(200).json({ deleted: true });
    }
    return res.status(405).end();
  } catch (error: any) {
    return res.status(error?.status === 409 ? 409 : 503).json({ detail: error?.status === 409 ? "That name already exists." : "Unable to update the catalog." });
  }
}
