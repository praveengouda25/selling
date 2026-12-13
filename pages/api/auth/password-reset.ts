import type { NextApiRequest, NextApiResponse } from "next";
import { configured, rateLimited, sameOrigin } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  if (!sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  if (!configured()) return res.status(503).json({ detail: "Account service is not configured." });
  if (await rateLimited(req, 4)) return res.status(429).json({ detail: "Please wait before requesting another reset email." });
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(422).json({ detail: "Enter a valid email address." });
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) return res.status(503).json({ detail: "Password recovery is not configured." });
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(`${site}/login?recovery=1`)}`, { method: "POST", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    if (!response.ok) return res.status(503).json({ detail: "Unable to request a reset email right now." });
    return res.status(200).json({ sent: true });
  } catch { return res.status(503).json({ detail: "Unable to request a reset email right now." }); }
}
