/**
 * Visitors analytics - pure classification helpers (28 Dec 2026).
 *
 * No Next.js / DB imports: everything here is unit-testable in node
 * (tests/visitors.test.ts). The API route (app/api/visitors) and the
 * storage layer (lib/db/visitors.ts) build on these helpers.
 *
 * Privacy rules baked in here:
 * - Only the path is kept (query string and hash are stripped, length
 *   capped) so tokens or personal data in a URL never reach storage.
 * - The referrer is reduced to a source label + host name; the full
 *   referrer URL is never stored.
 * - IP addresses are hashed by the caller (see hashVisitorIp in
 *   lib/db/visitors.ts); a raw IP never reaches the database.
 */

export type VisitorDevice = 'Mobile' | 'Tablet' | 'Desktop';

export type ReferrerSource =
  | 'Google'
  | 'WhatsApp'
  | 'Facebook'
  | 'Instagram'
  | 'LinkedIn'
  | 'YouTube'
  | 'Direct'
  | 'Other';

/** Paths that are never counted as visits (checked client and server). */
const EXCLUDED_PREFIXES = ['/admin', '/api', '/auth'] as const;

export const MAX_VISIT_PATH_LENGTH = 300;

/**
 * Normalise a client-supplied path: strip query/hash, force a leading
 * slash, collapse duplicate slashes, cap the length. Returns null for
 * anything that is not a usable site path (empty, absolute URL,
 * protocol-relative, backslashes, control characters).
 */
export function sanitiseVisitPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Absolute or protocol-relative URLs are not site paths.
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\')) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  let path = trimmed.split('?')[0].split('#')[0];
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (!path) path = '/';
  return path.slice(0, MAX_VISIT_PATH_LENGTH);
}

/**
 * True when a path must not be recorded: admin, API and auth areas.
 * `extraPrefixes` lets the server also exclude the secret admin base
 * path (lib/admin-url.ts) without leaking it to the client bundle.
 */
export function isExcludedVisitPath(
  path: string,
  extraPrefixes: readonly string[] = [],
): boolean {
  const prefixes = [...EXCLUDED_PREFIXES, ...extraPrefixes];
  return prefixes.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

const BOT_UA_PATTERN =
  /bot|crawler|spider|headless|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|discordbot|slackbot|twitterbot|linkedinbot|pinterest|embedly|quora link preview|vkshare|skypeuripreview|nuzzel|outbrain|yandex|baiduspider|sogou|exabot|ia_archiver|archive\.org_bot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|perplexitybot|applebot|duckduckbot|googlebot|bingbot|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|statuscake|python-requests|python-urllib|curl\/|wget\/|go-http-client|java\/|libwww|httpclient|axios\/|node-fetch|okhttp|scrapy|phantomjs|selenium|puppeteer|playwright|monitor|preview/i;

/** True for crawlers, link-preview fetchers, monitors and scripts. */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent || !userAgent.trim()) return true;
  return BOT_UA_PATTERN.test(userAgent);
}

/** Mobile / Tablet / Desktop from a user-agent string. */
export function classifyDevice(userAgent: string | null | undefined): VisitorDevice {
  const ua = userAgent ?? '';
  if (/ipad|tablet|kindle|silk|playbook/i.test(ua)) return 'Tablet';
  // Android tablets omit "Mobile"; Android phones include it.
  if (/android/i.test(ua) && !/mobile/i.test(ua)) return 'Tablet';
  if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini|iemobile/i.test(ua)) {
    return 'Mobile';
  }
  return 'Desktop';
}

export interface ReferrerClassification {
  source: ReferrerSource;
  /** Referrer host name only (never the full URL); null for Direct. */
  host: string | null;
}

const SOURCE_HOSTS: ReadonlyArray<{ source: ReferrerSource; pattern: RegExp }> = [
  { source: 'Google', pattern: /(^|\.)google\.[a-z.]+$/ },
  { source: 'WhatsApp', pattern: /(^|\.)(whatsapp\.com|wa\.me)$/ },
  { source: 'Facebook', pattern: /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/ },
  { source: 'Instagram', pattern: /(^|\.)instagram\.com$/ },
  { source: 'LinkedIn', pattern: /(^|\.)linkedin\.com$/ },
  { source: 'YouTube', pattern: /(^|\.)(youtube\.com|youtu\.be)$/ },
];

/**
 * Classify a document.referrer value into a friendly source label.
 * Empty/invalid referrers and same-site referrers (internal
 * navigation, or the site linking to itself) count as Direct.
 */
export function classifyReferrer(
  referrer: string | null | undefined,
  ownHost?: string | null,
): ReferrerClassification {
  if (!referrer || !referrer.trim()) return { source: 'Direct', host: null };
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return { source: 'Direct', host: null };
  }
  if (!host) return { source: 'Direct', host: null };
  const own = (ownHost ?? '').toLowerCase().replace(/^www\./, '');
  const bare = host.replace(/^www\./, '');
  if (own && (bare === own || bare === 'codebettle.com')) {
    return { source: 'Direct', host: null };
  }
  if (!own && bare === 'codebettle.com') return { source: 'Direct', host: null };
  for (const { source, pattern } of SOURCE_HOSTS) {
    if (pattern.test(host)) return { source, host };
  }
  return { source: 'Other', host };
}

/**
 * Read a geo header value (city/country). Vercel URL-encodes the city
 * (e.g. "New%20York"); Cloudflare sends a plain country code. Returns
 * null for missing, empty or placeholder values.
 */
export function decodeGeoHeader(value: string | null | undefined): string | null {
  if (!value) return null;
  let decoded = value.trim();
  if (!decoded || decoded === 'XX' || decoded === 'T1') return null;
  try {
    decoded = decodeURIComponent(decoded.replace(/\+/g, ' ')).trim();
  } catch {
    // Keep the raw value if it is not valid percent-encoding.
  }
  if (!decoded) return null;
  return decoded.slice(0, 100);
}

/** First present geo header wins; city and country are read separately. */
export function readGeoHeaders(headers: {
  get(name: string): string | null;
}): { city: string | null; country: string | null } {
  const city =
    decodeGeoHeader(headers.get('x-vercel-ip-city')) ??
    decodeGeoHeader(headers.get('cf-ipcity')) ??
    decodeGeoHeader(headers.get('x-city'));
  const country =
    decodeGeoHeader(headers.get('x-vercel-ip-country')) ??
    decodeGeoHeader(headers.get('cf-ipcountry')) ??
    decodeGeoHeader(headers.get('x-country')) ??
    decodeGeoHeader(headers.get('x-country-code'));
  return { city, country };
}
