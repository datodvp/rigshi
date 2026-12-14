import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { classifyHost, normalizeHost } from "@/lib/hosts";

/**
 * Host-based routing. Every page request is rewritten to an internal route
 * tree, so internal paths (/s/…, /dashboard/…) are never reachable directly:
 *
 *   {shop host}/path   → /s/{host}/path   (shop resolved + 404 in the layout)
 *   {root}/path        → /dashboard/path   (owner login + dashboard, D-42)
 *   www.{root}/path    → 308 redirect to {root}/path
 *   admin.{root}/path  → /admin/path
 *
 * Shop hosts: no database or auth access here (the proxy runs on
 * every request; the shop lookup happens once in the /s/[host] layout).
 *
 * Root (dashboard) and admin hosts: the Supabase auth session is refreshed here
 * (refreshSession below), because Server Components can't write cookies. This
 * is NOT the auth check: pages call requireOwner() and actions getOwner(),
 * which verify the user themselves.
 */
export async function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  const rootDomain = process.env.ROOT_DOMAIN ?? "localhost";
  const target = classifyHost(host, rootDomain);
  const { pathname, search } = request.nextUrl;
  if (target.kind === "www") {
    // Production: absolute 308 to the root. In `next dev` request.url is always
    // localhost:3000, so Next shortens the Location to a path and www.localhost
    // redirects to itself; harmless, nobody uses www locally.
    const { protocol, port } = request.nextUrl;
    const origin = `${protocol}//${normalizeHost(rootDomain)}${port ? `:${port}` : ""}`;
    return NextResponse.redirect(new URL(`${pathname}${search}`, origin), 308);
  }
  const path = pathname === "/" ? "" : pathname;

  let internal: string;
  switch (target.kind) {
    case "app":
      internal = `/dashboard${path}`;
      break;
    case "admin":
      internal = `/admin${path}`;
      break;
    case "site":
      internal = `/s/${encodeURIComponent(host ?? "")}${path}`;
      break;
  }
  const url = new URL(`${internal}${search}`, request.url);

  if (target.kind !== "app" && target.kind !== "admin") return NextResponse.rewrite(url);

  const refreshed = await refreshSession(request);
  // Forward the (possibly refreshed) cookies to the page, and set them on the
  // browser via the rewrite response.
  const response = NextResponse.rewrite(url, { request: { headers: request.headers } });
  for (const { name, value, options } of refreshed.cookies) {
    response.cookies.set(name, value, options);
  }
  for (const [key, value] of Object.entries(refreshed.headers)) response.headers.set(key, value);
  return response;
}

type CookieToSet = {
  name: string;
  value: string;
  options: Parameters<NextResponse["cookies"]["set"]>[2];
};

/**
 * Refreshes an expired Supabase access token using the refresh token cookie.
 * Updates `request.cookies` in place (so the page sees the new tokens) and
 * returns the Set-Cookie list for the browser. Skipped when there is no auth
 * cookie; failures never break routing (the page then sees no session and
 * redirects to /login).
 */
async function refreshSession(
  request: NextRequest,
): Promise<{ cookies: CookieToSet[]; headers: Record<string, string> }> {
  const out: { cookies: CookieToSet[]; headers: Record<string, string> } = {
    cookies: [],
    headers: {},
  };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const hasAuthCookie = request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  if (!url || !key || !hasAuthCookie) return out;

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          out.cookies = toSet;
          out.headers = headers;
        },
      },
    });
    // Verifies the JWT and refreshes the session when it has expired. Do not
    // put code between createServerClient and this call.
    await supabase.auth.getClaims();
  } catch (e) {
    console.error("[proxy] session refresh failed", e instanceof Error ? e.message : e);
  }
  return out;
}

export const config = {
  matcher: [
    // Everything except Next internals, API routes and static files.
    "/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)",
  ],
};
