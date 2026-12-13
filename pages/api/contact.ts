import type { NextApiRequest, NextApiResponse } from "next";
import { createHash } from "crypto";
import { configured, db, rateLimited } from "../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ detail: "Method not allowed." });
  if (!configured()) return res.status(503).json({ detail: "Contact service is not configured." });
  if (await rateLimited(req, 5)) return res.status(429).json({ detail: "Too many messages. Please try again shortly." });
  const { name, email, phone, subject, message, website } = req.body || {};
  if (website) return res.status(200).json({ status: "received" });
  if (typeof name !== "string" || name.trim().length < 2 || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof message !== "string" || message.trim().length < 5 || message.length > 5000 || (phone && !/^\+?[0-9\s()-]{8,20}$/.test(phone))) return res.status(422).json({ detail: "Enter valid contact details and a message." });
  try {
    const bucket = Math.floor(Date.now()/60_000);
    const dedupe_key = createHash("sha256").update([email.trim().toLowerCase(),phone||"",message.trim(),bucket].join("|")).digest("hex");
    await db("inquiries", "?on_conflict=dedupe_key", { method: "POST", headers:{Prefer:"resolution=ignore-duplicates,return=minimal"}, body: JSON.stringify({ customer_name: name.trim(), email: email.trim().toLowerCase(), mobile_number: phone?.trim() || null, subject: typeof subject === "string" ? subject.slice(0, 150) : "General Enquiry", message: message.trim(), dedupe_key }) });
    return res.status(201).json({ status: "received" });
  } catch { return res.status(503).json({ detail: "Unable to send your enquiry. Please try again." }); }
}
