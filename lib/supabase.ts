import type { NextApiRequest, NextApiResponse } from "next";
import { createHash } from "crypto";
import type { PropertyImageRow, PropertyRow } from "./database.types";

const baseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function configured() {
  return Boolean(baseUrl() && serviceKey() && anonKey());
}

function headers(extra: Record<string, string> = {}) {
  const key = serviceKey();
  if (!baseUrl() || !key) throw new Error("Supabase server configuration is missing.");
  // New Supabase secret keys are opaque and must not be sent as bearer tokens.
  // Legacy service_role keys are JWTs and need Authorization to assume service_role.
  return {
    apikey: key,
    ...(key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }),
    "Content-Type": "application/json",
    ...extra,
  };
}

export async function db<T = any>(table: string, query = "", init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${baseUrl()}/rest/v1/${table}${query}`, {
    ...init,
    headers: { ...headers(), ...(init.headers as Record<string, string> | undefined) },
  });
  const text = await response.text();
  const value = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const message = typeof value?.message === "string" ? value.message : "Database operation failed.";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return value as T;
}

export async function dbCount(table: string, query: string) {
  const response = await fetch(`${baseUrl()}/rest/v1/${table}${query}`, { method: "HEAD", headers: headers({ Prefer: "count=exact" }) });
  if (!response.ok) throw new Error("Database count failed.");
  const value = Number((response.headers.get("content-range") || "").split("/")[1]);
  return Number.isFinite(value) ? value : 0;
}

export function publicImageUrl(path: string) {
  return `${baseUrl()}/storage/v1/object/public/property-images/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export async function uploadImage(path: string, file: Buffer, contentType: string) {
  const response = await fetch(`${baseUrl()}/storage/v1/object/property-images/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST",
    headers: { ...headers({ "Content-Type": contentType, "x-upsert": "false" }), "cache-control": "3600" },
    body: new Uint8Array(file),
  });
  if (!response.ok) throw new Error("An image could not be uploaded.");
}

export async function removeImages(paths: string[]) {
  if (!paths.length) return;
  const response = await fetch(`${baseUrl()}/storage/v1/object/property-images`, {
    method: "DELETE",
    headers: headers(),
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!response.ok) throw new Error("One or more property images could not be removed from storage.");
}

export async function authUser(token: string) {
  const response = await fetch(`${baseUrl()}/auth/v1/user`, {
    headers: { apikey: anonKey() || "", Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  return response.json();
}

export const SESSION_COOKIE = "v9_session";

export function cookieToken(req: NextApiRequest) {
  return req.cookies[SESSION_COOKIE] || "";
}

export async function currentProfile(req: NextApiRequest, res?: NextApiResponse) {
  const token = cookieToken(req);
  if (!token) return null;
  let user = await authUser(token);
  if (!user?.id && req.cookies["v9_refresh"]) {
    const response = await fetch(`${baseUrl()}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: anonKey() || "", "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: req.cookies["v9_refresh"] }),
    });
    const refreshed = await response.json();
    if (response.ok && refreshed.access_token && refreshed.user?.id) {
      user = refreshed.user;
      const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
      const current = res?.getHeader("Set-Cookie");
      const cookies = Array.isArray(current) ? current.map(String) : current ? [String(current)] : [];
      cookies.push(`${SESSION_COOKIE}=${encodeURIComponent(refreshed.access_token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${refreshed.expires_in || 3600}${secure}`);
      cookies.push(`v9_refresh=${encodeURIComponent(refreshed.refresh_token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`);
      res?.setHeader("Set-Cookie", cookies);
    }
  }
  if (!user?.id) return null;
  const profiles = await db<any[]>("profiles", `?id=eq.${encodeURIComponent(user.id)}&select=id,full_name,email,mobile_number,role`);
  return profiles[0] || null;
}

export async function requireRole(req: NextApiRequest, res: NextApiResponse, roles: string[]) {
  try {
    const profile = await currentProfile(req, res);
    if (!profile || !roles.includes(profile.role)) {
      res.status(403).json({ detail: "You do not have permission to perform this action." });
      return null;
    }
    return profile;
  } catch {
    res.status(503).json({ detail: "Authentication service is temporarily unavailable." });
    return null;
  }
}

const requestTimes = new Map<string, number[]>();
export async function rateLimited(req: NextApiRequest, limit = 5, windowMs = 60_000) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0]) || req.socket.remoteAddress || "unknown";
  const scope = (req.url || "request").split("?")[0];
  const scopedKey = `${scope}|${ip}`;
  if (configured()) {
    try {
      const key = createHash("sha256").update(scopedKey).digest("hex");
      const response = await fetch(`${baseUrl()}/rest/v1/rpc/consume_api_rate_limit`, {
        method: "POST", headers: headers(),
        body: JSON.stringify({ p_key: key, p_limit: limit, p_window_seconds: Math.ceil(windowMs / 1000) }),
      });
      if (response.ok) return !(await response.json());
    } catch { /* Fall back to a local limit when the database is temporarily unavailable. */ }
  }
  const now = Date.now();
  const recent = (requestTimes.get(scopedKey) || []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) return true;
  recent.push(now);
  requestTimes.set(scopedKey, recent);
  if (requestTimes.size > 2000) {
    requestTimes.forEach((times, key) => { if (times.every((time: number) => now - time >= windowMs)) requestTimes.delete(key); });
  }
  return false;
}

export function setSessionCookie(res: NextApiResponse, token: string, maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`);
}

export function setRefreshCookie(res: NextApiResponse, token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const current = res.getHeader("Set-Cookie");
  const cookies = Array.isArray(current) ? current.map(String) : current ? [String(current)] : [];
  cookies.push(`v9_refresh=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`);
  res.setHeader("Set-Cookie", cookies);
}

export function clearSessionCookie(res: NextApiResponse) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", [`${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`, `v9_refresh=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`]);
}

export function sameOrigin(req: NextApiRequest) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

export function publicProperty(row: PropertyRow, images: PropertyImageRow[] = []) {
  const ordered = [...images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order);
  return {
    id: row.id,
    property_code: row.property_reference,
    slug: row.property_slug,
    title: row.property_title,
    category: row.property_category,
    property_type: row.property_type,
    location: row.property_location,
    city: row.city,
    locality: row.locality,
    area_sqft: Number(row.area_sqft),
    expected_price: Number(row.expected_price),
    description: row.property_description,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    approval_status: row.listing_status,
    availability_status: row.property_status,
    is_featured: row.is_featured,
    is_verified: row.is_verified,
    property_age_years: row.property_age_years ?? null,
    ownership_type: row.ownership_type ?? null,
    property_facing: row.property_facing ?? null,
    amenities: row.amenities || [],
    road_access: row.road_access ?? null,
    water_available: row.water_available ?? null,
    electricity_available: row.electricity_available ?? null,
    created_at: row.created_at,
    image_urls: ordered.map((image) => image.image_url),
  };
}
