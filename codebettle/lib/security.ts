import bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'node:crypto';

/**
 * Pure security helpers. No Next.js imports here so this module is
 * unit-testable with the plain Node test runner.
 */

export const BCRYPT_COST = 12;
export const MIN_PASSWORD_LENGTH = 8;

/** Hash a plaintext password with bcrypt (cost 12). Never store or log the input. */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

/**
 * Constant-time password check. Returns false (never throws) for a
 * malformed stored hash so a corrupt record cannot crash login.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

/**
 * A bcrypt hash (cost 12) of a random value, generated once with
 * bcryptjs - used to keep login timing uniform when the email does not
 * exist. It is a hash of an UNKNOWN random value, not a credential:
 * no password can ever match it, and it is never used to grant access.
 * The previous value was 62 chars (a valid bcrypt hash is 60), so
 * bcrypt.compare threw immediately and unknown-email logins returned
 * in ~0 ms vs ~500 ms for a real comparison (HIGH-A1 timing oracle).
 */
export const DUMMY_HASH = '$2b$12$HIjmbnAn678l2Sq0ErupSu/.K4iNixgblKn25IPEQBIF/v4kQEkDq';

/** Validate a new password. Returns an error message or null when valid. */
export function validatePassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return null;
}

/** Normalise an email for storage and lookup (trim + lowercase). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Opaque, unguessable session token (64 hex chars). Only its SHA-256 hash is ever stored. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

/** SHA-256 hash of a session token. The raw token is never stored or logged. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Allow only same-origin relative redirects (prevents the open-redirect on
 * login, where `?redirect=` was passed to the router unchecked).
 * Accepts "/student/dashboard"; rejects "//evil.com", "https://…", "javascript:…".
 */
export function getSafeRedirect(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  if (raw.includes('\\')) return fallback;
  try {
    const url = new URL(raw, 'http://localhost');
    if (url.origin !== 'http://localhost') return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Content-Security-Policy (Phase 7 - SEC-09).
// ---------------------------------------------------------------------------

/**
 * Build the Content-Security-Policy header value for one request.
 * Pure function - unit-tested. The proxy (proxy.ts) generates one fresh
 * nonce per request; Next.js reads the nonce out of the CSP header
 * during server rendering and stamps it on the framework's own inline
 * scripts, so a nonce-based policy works without 'unsafe-inline' on
 * script-src.
 *
 * Deliberate exception - style-src keeps 'unsafe-inline': React and
 * framer-motion set inline `style="..."` attributes, which a nonce
 * does NOT cover (nonces only apply to <style> blocks). A nonce-only
 * style-src would break the app's styling, so inline styles stay
 * allowed; scripts - the XSS vector that matters - are nonce-locked.
 *
 * img-src allows https: because course thumbnails (Unsplash) and
 * avatars (DiceBear) are hot-linked in the seed data (SEC-10, still
 * open as a dependency, documented in the runbook).
 * connect-src is 'self' plus, when configured, the exact Supabase
 * storage origin: success story uploads PUT file bytes from the
 * browser DIRECTLY to Supabase Storage through a signed upload URL
 * (lib/services/success-story-storage.ts). Without that origin in
 * connect-src the browser blocks the PUT before it leaves the page
 * and the form reports a connection failure (26 Dec 2026). The
 * media-src likewise names that origin: testimonial videos play
 * straight from Supabase Storage, and without media-src the
 * default-src 'self' fallback blocks them (28 Dec 2026, Ayyan
 * video would not load). The origin comes from the server env (NEXT_PUBLIC_SUPABASE_URL /
 * SUPABASE_URL) via supabaseStorageOrigin() in proxy.ts - never a
 * wildcard, never client-supplied.
 *
 * `upgrade-insecure-requests` is sent ONLY when
 * `opts.upgradeInsecureRequests` is true: on a plain-HTTP deployment
 * the directive makes browsers upgrade every subresource URL (CSS,
 * JS, images) to HTTPS, which fails against a plaintext port - this
 * broke the Oracle deployment (http://137.23.48.167:8082) on 11 Dec
 * 2026, rendering the site unstyled. The proxy passes the flag only
 * for HTTPS requests (see isHttpsRequest), so Vercel keeps the
 * directive and plain-HTTP deployments omit it.
 */
export function buildCspHeader(
  nonce: string,
  isDev = false,
  opts?: { allowFraming?: boolean; upgradeInsecureRequests?: boolean; storageOrigin?: string | null },
): string {
  // Embed exemption (Forms GHL upgrade): the standalone embed render
  // (?embed=1 on /forms/[slug]) is designed to be framed by other
  // sites, so for that render ONLY frame-ancestors is '*' instead of
  // 'none'. Everything else keeps 'none' - see shouldAllowFraming()
  // and proxy.ts, which is the only caller that ever passes
  // allowFraming: true.
  const frameAncestors = opts?.allowFraming ? 'frame-ancestors *;' : "frame-ancestors 'none';";
  // upgrade-insecure-requests is HTTPS-only (see the doc comment
  // above): gated on opts.upgradeInsecureRequests, default omitted.
  const upgrade = opts?.upgradeInsecureRequests ? 'upgrade-insecure-requests;' : '';
  // Signed-upload PUTs go browser -> Supabase Storage directly, so
  // connect-src needs that one exact origin. Only a clean https
  // origin (scheme + host, nothing else) is ever emitted.
  const storageOrigin =
    opts?.storageOrigin && /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(opts.storageOrigin)
      ? ` ${opts.storageOrigin}`
      : '';
  const csp = `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''};
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: https:;
    font-src 'self' data:;
    connect-src 'self'${storageOrigin};
    media-src 'self' blob:${storageOrigin};
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    ${frameAncestors}
    ${upgrade}
  `;
  return csp.replace(/\s{2,}/g, ' ').trim();
}

/**
 * The Supabase storage origin the browser may PUT signed uploads to,
 * derived from the server env URL. Returns null when unset or not a
 * clean https URL, in which case connect-src stays 'self' only.
 */
export function supabaseStorageOrigin(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Is this request the standalone embed render, which alone may be
 * framed? True only for a /forms/<slug> page request with exactly
 * `?embed=1`. Every other path - including /forms itself without the
 * param, and the admin preview (`?preview=1`) - stays unframeable.
 * Pure so the proxy and the tests share the rule.
 */
export function shouldAllowFraming(pathname: string, embedParam: string | null): boolean {
  return pathname.startsWith('/forms/') && pathname !== '/forms/' && embedParam === '1';
}

// ---------------------------------------------------------------------------
// Same-origin check (NEW-5 - CSRF defence-in-depth) + API CSP (NEW-10).
// ---------------------------------------------------------------------------

/**
 * True when a request is same-origin (or carries no Origin/Referer to
 * judge by). A cross-site form POST or fetch carries an Origin header
 * naming the attacker's site; a same-origin request names this app's
 * own origin. Requests with NO Origin and NO Referer (curl,
 * server-side fetches, non-browser clients) are allowed - the absence
 * of the header is not proof of forgery, and the SameSite=Lax session
 * cookie is the primary CSRF defence for those. A literal "null"
 * Origin (sandboxed iframe / file:// page) is never same-origin.
 *
 * `request` only needs `url` + `headers.get`, so the proxy (Edge) and
 * the API helpers (Node) share the rule - and unit tests can pass a
 * plain object.
 *
 * Proxy-aware (25 Dec 2026): behind Caddy on codebettle.com the app
 * sees plain HTTP upstream, so request.url's origin is
 * http://codebettle.com while the browser Origin is
 * https://codebettle.com - every mutation (login included) was
 * rejected as cross-origin. When x-forwarded-proto is present, the
 * effective origin is rebuilt from it (first value, mirroring
 * isHttpsRequest) plus x-forwarded-host (falling back to the Host
 * header, then the URL host). This stays a true same-origin check,
 * not a domain allowlist: the candidate must equal the origin the
 * client actually connected to. Forwarded headers are trusted the
 * same way isHttpsRequest trusts them - only Caddy/nginx/Vercel
 * front the app, and the app port is not publicly reachable.
 */
export function isSameOriginRequest(request: {
  url: string;
  headers: { get(name: string): string | null };
}): boolean {
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const candidate = origin ?? referer;
  if (!candidate) return true;
  if (candidate === 'null') return false;
  let requestOrigin: string;
  try {
    const url = new URL(request.url);
    const forwardedProto = request.headers.get('x-forwarded-proto');
    if (forwardedProto) {
      const proto = forwardedProto.split(',')[0].trim().toLowerCase();
      if (proto !== 'http' && proto !== 'https') return false;
      const host =
        request.headers.get('x-forwarded-host')?.split(',')[0].trim() ||
        request.headers.get('host')?.trim() ||
        url.host;
      // A host with whitespace or a path separator is not a host -
      // fail closed rather than build a nonsense origin.
      if (!host || /[\s/]/.test(host)) return false;
      requestOrigin = new URL(`${proto}://${host}`).origin;
    } else {
      requestOrigin = url.origin;
    }
  } catch {
    return false;
  }
  try {
    return new URL(candidate).origin === requestOrigin;
  } catch {
    return false;
  }
}

/**
 * True when this request arrived over HTTPS. The first value of the
 * `x-forwarded-proto` header wins (proxies append, so a list like
 * "https, http" means the client-facing hop was HTTPS); without the
 * header, the request URL's own protocol decides. An unparseable URL
 * is treated as not-HTTPS (fail closed: the CSP then omits
 * upgrade-insecure-requests, which is the safe side on plain HTTP).
 *
 * `request` only needs `url` + `headers.get`, same shape as
 * isSameOriginRequest, so the proxy (Edge) and unit tests (plain
 * objects) share the rule. The proxy uses this to decide whether
 * the CSP may carry upgrade-insecure-requests: Vercel sets
 * x-forwarded-proto: https, the Oracle nginx sets http, and local
 * dev has no header and an http: URL.
 */
export function isHttpsRequest(request: {
  url: string;
  headers: { get(name: string): string | null };
}): boolean {
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) {
    return forwarded.split(',')[0].trim().toLowerCase() === 'https';
  }
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Restrictive CSP for API + static responses (NEW-10). API responses
 * are JSON, never documents - but if one is ever navigated to directly
 * or served with a sniffable type, this stops it becoming an XSS
 * vector: nothing may load, nothing may frame it, and `sandbox`
 * treats it as a unique origin with no script execution. Static
 * assets loaded as subresources ignore this header; loaded directly
 * they render as inert text.
 */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; sandbox";

/** One fresh, unpredictable nonce per request (base64 of a UUID). */
export function generateNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}
