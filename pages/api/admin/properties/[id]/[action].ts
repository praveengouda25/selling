import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, removeImages, requireRole, sameOrigin } from "../../../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Admin service is not configured." });
  const admin = await requireRole(req, res, ["admin", "property_manager"]); if (!admin) return;
  if (req.method !== "GET" && !sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  const id = String(req.query.id || ""), action = String(req.query.action || "");
  try {
    const rows = await db<any[]>("properties", `?id=eq.${encodeURIComponent(id)}&select=*&limit=1`);
    const property = rows[0];
    if (!property) return res.status(404).json({ detail: "Property not found." });
    if (req.method === "POST" && ["approve", "reject"].includes(action)) {
      const reason = typeof req.body?.feedback === "string" ? req.body.feedback.trim().slice(0, 2000) : "";
      if (action === "reject" && !reason) return res.status(422).json({ detail: "A reason is required to reject a property." });
      const nextStatus = action === "approve" ? "approved" : "rejected";
      await db("properties", `?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ listing_status: nextStatus, rejection_reason: action === "reject" ? reason : null }) });
      await Promise.all([
        db("property_status_history", "", { method: "POST", body: JSON.stringify({ property_id: id, changed_by: admin.id, old_status: property.listing_status, new_status: nextStatus, reason: reason || null }) }),
        db("admin_activity_logs", "", { method: "POST", body: JSON.stringify({ admin_id: admin.id, action, entity_type: "property", entity_id: id, details: { reference: property.property_reference, reason } }) }),
      ]);
      return res.status(200).json({ property_code: property.property_reference, approval_status: nextStatus });
    }
    if (req.method === "POST" && ["feature", "unfeature", "verify", "unverify"].includes(action)) {
      const column = action.includes("feature") ? "is_featured" : "is_verified", value = action === "feature" || action === "verify";
      await db("properties", `?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ [column]: value }) });
      await db("admin_activity_logs", "", { method: "POST", body: JSON.stringify({ admin_id: admin.id, action, entity_type: "property", entity_id: id }) });
      return res.status(200).json({ [column]: value });
    }
    if (req.method === "PATCH") {
      const allowed = ["property_title", "property_category", "property_type", "property_location", "area_sqft", "expected_price", "bedrooms", "bathrooms", "property_description", "property_status"];
      const updates: Record<string, unknown> = {};
      for (const key of allowed) if (req.body?.[key] !== undefined) updates[key] = req.body[key];
      if (!Object.keys(updates).length) return res.status(422).json({ detail: "No supported property fields were supplied." });
      await db("properties", `?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(updates) });
      await db("admin_activity_logs", "", { method: "POST", body: JSON.stringify({ admin_id: admin.id, action: "edit", entity_type: "property", entity_id: id, details: updates }) });
      return res.status(200).json({ updated: true });
    }
    if (req.method === "DELETE") {
      const images = await db<any[]>("property_images", `?property_id=eq.${encodeURIComponent(id)}&select=storage_path`);
      await db("properties", `?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      await removeImages(images.map((x) => x.storage_path));
      await db("admin_activity_logs", "", { method: "POST", body: JSON.stringify({ admin_id: admin.id, action: "delete", entity_type: "property", entity_id: id, details: { reference: property.property_reference } }) }).catch(() => undefined);
      return res.status(200).json({ deleted: true, property_code: property.property_reference });
    }
    return res.status(405).json({ detail: "Method not allowed." });
  } catch { return res.status(503).json({ detail: "Unable to update this property right now." }); }
}
