import type { NextApiRequest, NextApiResponse } from "next";
import { currentProfile } from "../../../lib/supabase";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    const profile = await currentProfile(req, res);
    if (!profile) return res.status(401).json({ authenticated: false });
    return res.status(200).json({ authenticated: true, profile });
  } catch { return res.status(503).json({ detail: "Session service is temporarily unavailable." }); }
}
