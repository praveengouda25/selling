import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, rateLimited, setSessionCookie, setRefreshCookie } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ detail: "Method not allowed." });
  if (!configured()) return res.status(503).json({ detail: "Account service is not configured." });
  if (await rateLimited(req, 5)) return res.status(429).json({ detail: "Too many attempts. Please try again shortly." });
  const { full_name, phone, email, password } = req.body || {};
  if (typeof full_name !== "string" || full_name.trim().length < 2 || typeof phone !== "string" || !/^\+?[0-9\s()-]{8,20}$/.test(phone) || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || password.length < 8) {
    return res.status(422).json({ detail: "Enter a valid name, mobile number, email, and password of at least 8 characters." });
  }
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/signup`, {
      method: "POST", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password, data: { full_name: full_name.trim() } }),
    });
    const result = await response.json();
    if (!response.ok) return res.status(response.status).json({ detail: result.msg || result.message || "Unable to create account." });
    if (!result.user?.id) return res.status(400).json({ detail: "Unable to create account." });
    await db("profiles", "", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: result.user.id, full_name: full_name.trim(), email: email.trim().toLowerCase(), mobile_number: phone.trim(), role: "seller" }) });
    try {
      const matchedSellers = await db<any[]>("sellers", `?or=(email.eq.${encodeURIComponent(email.trim().toLowerCase())},mobile_number.eq.${encodeURIComponent(phone.trim())})&user_id=is.null&select=property_id`);
      const propertyIds = matchedSellers.map((seller) => seller.property_id);
      if (propertyIds.length) {
        await db("sellers", `?property_id=in.(${propertyIds.join(",")})`, { method: "PATCH", body: JSON.stringify({ user_id: result.user.id }) });
        await db("properties", `?id=in.(${propertyIds.join(",")})`, { method: "PATCH", body: JSON.stringify({ seller_user_id: result.user.id }) });
      }
    } catch { /* Account creation should complete even when previous public submissions cannot be linked. */ }
    if (result.access_token) setSessionCookie(res, result.access_token, result.expires_in || 3600);
    if (result.refresh_token) setRefreshCookie(res, result.refresh_token);
    return res.status(201).json({ role: "seller", requires_email_confirmation: !result.access_token });
  } catch {
    return res.status(503).json({ detail: "Unable to create account right now. Please try again." });
  }
}
