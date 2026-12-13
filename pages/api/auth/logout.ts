import type { NextApiRequest, NextApiResponse } from "next";
import { clearSessionCookie, cookieToken, sameOrigin } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ detail: "Method not allowed." });
  if (!sameOrigin(req)) return res.status(403).json({ detail: "Invalid request origin." });
  const token = cookieToken(req);
  if (token) await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/logout`, { method: "POST", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "", Authorization: `Bearer ${token}` } }).catch(() => undefined);
  clearSessionCookie(res);
  return res.status(200).json({ ok: true });
}
