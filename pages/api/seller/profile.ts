import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, requireRole, sameOrigin } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!configured()) return res.status(503).json({ detail: "Seller service is not configured." });
  const profile = await requireRole(req, res, ["seller", "admin", "property_manager"]); if (!profile) return;
  if (req.method === "GET") return res.status(200).json(profile);
  if (req.method !== "PATCH") return res.status(405).end();
  if (!sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  const full_name = typeof req.body?.full_name === "string" ? req.body.full_name.trim() : "";
  const mobile_number = typeof req.body?.mobile_number === "string" ? req.body.mobile_number.trim() : "";
  if (full_name.length < 2 || !/^\+?[0-9\s()-]{8,20}$/.test(mobile_number)) return res.status(422).json({ detail: "Enter a valid name and mobile number." });
  try {
    await db("profiles", `?id=eq.${profile.id}`, { method: "PATCH", body: JSON.stringify({ full_name, mobile_number }) });
    return res.status(200).json({ full_name, mobile_number, email: profile.email });
  } catch { return res.status(503).json({ detail: "Unable to save your profile." }); }
}
