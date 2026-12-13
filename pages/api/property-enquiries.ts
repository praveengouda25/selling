import type { NextApiRequest, NextApiResponse } from "next";
import { createHash } from "crypto";
import { configured, db, rateLimited } from "../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ detail: "Method not allowed." });
  if (!configured()) return res.status(503).json({ detail: "Enquiry service is not configured." });
  if (await rateLimited(req, 5)) return res.status(429).json({ detail: "Too many enquiries. Please try again shortly." });
  const { property_id, customer_name, buyer_name, mobile_number, buyer_phone, email, buyer_email, message, website } = req.body || {};
  if (website) return res.status(201).json({ status: "received" });
  const name = customer_name || buyer_name, phone = mobile_number || buyer_phone, address = email || buyer_email;
  if (typeof name !== "string" || name.trim().length < 2 || typeof address !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || typeof message !== "string" || message.trim().length < 5 || message.length > 5000 || (phone && !/^\+?[0-9\s()-]{8,20}$/.test(phone))) return res.status(422).json({ detail: "Enter valid contact details and an enquiry message." });
  try {
    let propertyId: string | null = null;
    if (property_id) {
      const lookup = String(property_id).trim();
      const column = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(lookup) ? "id" : /^V9-/i.test(lookup) ? "property_reference" : "property_slug";
      const value = column === "property_reference" ? lookup.toUpperCase() : lookup;
      const rows = await db<any[]>("properties", `?${column}=eq.${encodeURIComponent(value)}&listing_status=eq.approved&limit=1&select=id`);
      if (!rows.length) return res.status(404).json({ detail: "Property not found." });
      propertyId = rows[0].id;
    }
    const dedupe_key=createHash("sha256").update([propertyId||"",address.trim().toLowerCase(),phone||"",message.trim(),Math.floor(Date.now()/60_000)].join("|")).digest("hex");
    await db("inquiries", "?on_conflict=dedupe_key", { method: "POST", headers:{Prefer:"resolution=ignore-duplicates,return=minimal"}, body: JSON.stringify({ property_id: propertyId, customer_name: name.trim(), mobile_number: phone?.trim() || null, email: address.trim().toLowerCase(), message: message.trim(), dedupe_key }) });
    return res.status(201).json({ status: "received" });
  } catch { return res.status(503).json({ detail: "Unable to send your enquiry. Please try again." }); }
}
