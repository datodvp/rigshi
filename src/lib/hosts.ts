/**
 * Host classification shared by the proxy (routing) and the server (shop
 * lookup). Pure: no I/O, safe to import anywhere.
 *
 *   rigshi.ge                 → owner dashboard (login + shop management, D-42)
 *   www.rigshi.ge             → redirect to rigshi.ge (one cookie host)
 *   admin.rigshi.ge           → super admin
 *   {slug}.rigshi.ge          → shop booking site (by slug)
 *   anything else             → shop booking site (by custom domain)
 *
 * Locally ROOT_DOMAIN=localhost, so localhost:3000 (dashboard), demo.localhost:3000 …
 * app.rigshi.ge is no special host any more: it is the reserved slug "app" (404).
 */

export type HostTarget =
  | { kind: "app" }
  | { kind: "www" }
  | { kind: "admin" }
  | { kind: "site"; lookup: { slug: string } | { domain: string } };

/** Lowercase, drop port and trailing dot. */
export function normalizeHost(host: string): string {
  let h = host.trim().toLowerCase();
  if (h.startsWith("[")) return h; // IPv6 literal; never a shop
  h = h.replace(/:\d+$/, "").replace(/\.$/, "");
  return h;
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export function classifyHost(rawHost: string | null | undefined, rootDomain: string): HostTarget {
  const host = normalizeHost(rawHost ?? "");
  const root = normalizeHost(rootDomain);

  if (host === "" || host === root) return { kind: "app" };
  if (host === `www.${root}`) return { kind: "www" };
  if (host === `admin.${root}`) return { kind: "admin" };

  if (host.endsWith(`.${root}`)) {
    const label = host.slice(0, -(root.length + 1));
    // Only one label deep, e.g. madmen.rigshi.ge (not a.b.rigshi.ge).
    return { kind: "site", lookup: { slug: SLUG_RE.test(label) ? label : "" } };
  }

  // Custom domain; www.madmen.ge and madmen.ge are the same shop.
  return { kind: "site", lookup: { domain: host.replace(/^www\./, "") } };
}

/**
 * True when the host segment of an internal /s/{host} URL (still
 * URL-encoded, as in route params) names the same host as the real request
 * Host header. Guards the internal route tree against direct requests such as
 * localhost:3000/s/othershop.rigshi.ge/c/x.png that skip the proxy rewrite.
 */
export function routeHostMatches(encodedParamHost: string, requestHost: string | null): boolean {
  if (!requestHost) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(encodedParamHost);
  } catch {
    return false;
  }
  const a = normalizeHost(decoded);
  return a !== "" && a === normalizeHost(requestHost);
}
