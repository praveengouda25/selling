import type { NextApiRequest, NextApiResponse } from "next";
import { configured, db, rateLimited, setSessionCookie, setRefreshCookie } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ detail: "Method not allowed." });
  if (!configured()) return res.status(503).json({ detail: "Account service is not configured." });
  if (await rateLimited(req, 8)) return res.status(429).json({ detail: "Too many sign-in attempts. Please try again shortly." });
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string") return res.status(422).json({ detail: "Enter your email and password." });
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const result = await response.json();
    if (!response.ok || !result.access_token) return res.status(401).json({ detail: "Invalid email or password." });
    const profiles = await db<any[]>("profiles", `?id=eq.${encodeURIComponent(result.user.id)}&select=role`);
    const role = profiles[0]?.role;
    if (!role) return res.status(403).json({ detail: "This account is not authorized for this site." });
    setSessionCookie(res, result.access_token, result.expires_in || 3600);
    if (result.refresh_token) setRefreshCookie(res, result.refresh_token);
    return res.status(200).json({ role });
  } catch {
    return res.status(503).json({ detail: "Unable to sign in right now. Please try again." });
  }
}
