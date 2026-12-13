import type { NextApiRequest, NextApiResponse } from "next";
import { configured, rateLimited, sameOrigin } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  if (!sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  if (!configured()) return res.status(503).json({ detail: "Account service is not configured." });
  if (await rateLimited(req, 5)) return res.status(429).json({ detail: "Too many password updates. Please try again shortly." });
  const token = typeof req.body?.access_token === "string" ? req.body.access_token : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!token || password.length < 8) return res.status(422).json({ detail: "Use the password reset link and choose a password with at least 8 characters." });
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, { method: "PUT", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    if (!response.ok) return res.status(400).json({ detail: "This reset link is invalid or expired. Request another email." });
    return res.status(200).json({ updated: true });
  } catch { return res.status(503).json({ detail: "Unable to update the password right now." }); }
}
