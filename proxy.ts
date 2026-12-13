import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const adminPage = path.startsWith("/admin/") && path !== "/admin/login";
  const sellerPage = path === "/seller/dashboard" || path === "/seller/profile" || path === "/seller/my-properties";
  if (!adminPage && !sellerPage) return NextResponse.next();
  let token = request.cookies.get("v9_session")?.value;
  let rotated: { access_token: string; refresh_token: string; expires_in: number } | null = null;
  const loginPath = adminPage ? "/admin/login" : "/login";
  if (!token) return NextResponse.redirect(new URL(loginPath, request.url));
  try {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!base || !key) return NextResponse.redirect(new URL(loginPath, request.url));
    let authResponse = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!authResponse.ok && request.cookies.get("v9_refresh")?.value) {
      const refreshedResponse = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: request.cookies.get("v9_refresh")?.value }), cache: "no-store" });
      if (refreshedResponse.ok) {
        const refreshed = await refreshedResponse.json();
        rotated = refreshed;
        token = refreshed.access_token;
        authResponse = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
      }
    }
    if (!authResponse.ok) return NextResponse.redirect(new URL(loginPath, request.url));
    const user = await authResponse.json();
    const profileResponse = await fetch(`${base}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!profileResponse.ok) return NextResponse.redirect(new URL(loginPath, request.url));
    const profiles = await profileResponse.json();
    const role = profiles[0]?.role;
    if (adminPage && !["admin", "property_manager"].includes(role)) return NextResponse.redirect(new URL("/admin/login", request.url));
    if (sellerPage && !["seller", "admin", "property_manager"].includes(role)) return NextResponse.redirect(new URL("/login", request.url));
    const response = NextResponse.next();
    if (rotated) {
      const secure = process.env.NODE_ENV === "production";
      response.cookies.set("v9_session", rotated.access_token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: rotated.expires_in || 3600 });
      response.cookies.set("v9_refresh", rotated.refresh_token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    return response;
  } catch { return NextResponse.redirect(new URL(loginPath, request.url)); }
}

export const config = { matcher: ["/admin/:path*", "/seller/:path*"] };
