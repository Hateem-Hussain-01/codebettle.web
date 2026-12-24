/**
 * Google sign-in (OAuth 2.0 authorization-code flow) - protocol core.
 *
 * The app uses custom opaque sessions (lib/auth.ts), not next-auth, so
 * Google sign-in is implemented server-side against Google's endpoints
 * and then hands off to the existing session creation. This module is
 * the pure/testable part: env presence, PKCE, the signed state cookie
 * payload, the authorization URL, and id_token verification. The
 * account logic (link / create / referral) lives in
 * lib/services/google-auth-service.ts; the HTTP routes are
 * app/api/auth/google/route.ts (start) and
 * app/api/auth/callback/google/route.ts (callback).
 *
 * Security rules:
 * - GOOGLE_CLIENT_SECRET is read server-side only and never leaves
 *   this process (it is used for the code exchange and as the HMAC
 *   key for the state cookie - never sent to the browser or logged).
 * - Scopes are openid + email + profile only.
 * - State (CSRF) + PKCE (S256) on every flow; the state cookie is
 *   httpOnly, SameSite=Lax (the callback is a top-level GET redirect
 *   from Google, so Lax still sends it), 10-minute lifetime, and
 *   HMAC-signed so the referral code / redirect inside it cannot be
 *   tampered with.
 * - The id_token signature is verified against Google's JWKS and the
 *   issuer, audience, expiry and email_verified claims are checked
 *   before any account is linked or created.
 */
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify as cryptoVerify } from 'node:crypto';

export const GOOGLE_OAUTH_COOKIE = 'cb_google_oauth';
export const GOOGLE_OAUTH_COOKIE_MAX_AGE_S = 60 * 10; // 10 minutes
export const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_SCOPES = 'openid email profile';

export interface GoogleAuthConfig {
  clientId: string;
  clientSecret: string;
}

/**
 * Read the Google OAuth config from the environment. Returns null
 * when either variable is missing or blank - callers then hide the
 * button / refuse the flow gracefully. Presence only: the secret
 * value itself is never exposed to the client.
 */
export function getGoogleAuthConfig(
  env: Record<string, string | undefined> = process.env,
): GoogleAuthConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

/** True when Google sign-in is configured (both env vars present). */
export function isGoogleAuthConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return getGoogleAuthConfig(env) !== null;
}

/**
 * The exact redirect URI for this deployment. Google requires an
 * exact match with the URI registered in the Google Cloud console:
 * https://codebettle.com/api/auth/callback/google. So on the
 * production domain (apex or www) the apex URI is always used, even
 * when the visitor started on www - otherwise Google would reject
 * the www variant. Any other host (local dev, preview) uses its own
 * origin, which the developer registers separately if needed.
 */
export function googleRedirectUri(
  requestUrl: string,
  headers?: { get(name: string): string | null },
): string {
  return `${publicOrigin(requestUrl, headers)}/api/auth/callback/google`;
}

/**
 * The public origin of this deployment, for building redirect URLs.
 * Behind the Oracle reverse proxy the app itself sees
 * http://localhost:3002, so the request URL alone would produce a
 * localhost redirect_uri that Google rejects (and a localhost
 * post-login redirect). The proxy's x-forwarded-host / Host header
 * carries the real domain; on codebettle.com (apex or www) the
 * canonical apex origin is always used. Any other host (local dev)
 * keeps the request origin.
 */
export function publicOrigin(
  requestUrl: string,
  headers?: { get(name: string): string | null },
): string {
  const forwardedHost =
    headers?.get('x-forwarded-host')?.split(',')[0].trim().toLowerCase() ||
    headers?.get('host')?.split(',')[0].trim().toLowerCase();
  if (forwardedHost === 'codebettle.com' || forwardedHost === 'www.codebettle.com') {
    return 'https://codebettle.com';
  }
  const url = new URL(requestUrl);
  if (url.hostname === 'codebettle.com' || url.hostname === 'www.codebettle.com') {
    return 'https://codebettle.com';
  }
  return url.origin;
}

const base64url = (buf: Buffer): string => buf.toString('base64url');

/** PKCE pair (RFC 7636, S256). The verifier stays in the signed cookie. */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(48));
  const challenge = base64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

/** Build the Google authorization URL the start route redirects to. */
export function buildGoogleAuthUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: 'S256',
    // Always let the user pick the account - a shared family computer
    // must not silently sign in as whoever used Google last.
    prompt: 'select_account',
  });
  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// Signed state cookie payload.
// ---------------------------------------------------------------------------

export interface GoogleOAuthState {
  /** Random CSRF state echoed back by Google. */
  state: string;
  /** PKCE code verifier for the token exchange. */
  verifier: string;
  /** Referral code typed on the register form, carried through. */
  referralCode?: string;
  /** Same-site path to land on after sign-in (validated on use). */
  redirect?: string;
  /** Epoch ms when the flow started (cookie also expires). */
  issuedAt: number;
}

function signPayload(payloadB64: string, secret: string): string {
  return base64url(createHmac('sha256', secret).update(`google-oauth:${payloadB64}`).digest());
}

/** Serialize + HMAC-sign the state payload for the httpOnly cookie. */
export function encodeGoogleOAuthState(payload: GoogleOAuthState, secret: string): string {
  const body = base64url(Buffer.from(JSON.stringify(payload), 'utf8'));
  return `${body}.${signPayload(body, secret)}`;
}

/**
 * Verify + parse the state cookie. Returns null on any tampering,
 * malformed value, or an expired flow (older than the cookie age).
 */
export function decodeGoogleOAuthState(
  value: string | undefined | null,
  secret: string,
  now: number = Date.now(),
): GoogleOAuthState | null {
  if (!value) return null;
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = value.slice(0, dot);
  const signature = value.slice(dot + 1);
  const expected = signPayload(body, secret);
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const p = parsed as Partial<GoogleOAuthState>;
  if (typeof p.state !== 'string' || !p.state) return null;
  if (typeof p.verifier !== 'string' || !p.verifier) return null;
  if (typeof p.issuedAt !== 'number') return null;
  if (now - p.issuedAt > GOOGLE_OAUTH_COOKIE_MAX_AGE_S * 1000) return null;
  return {
    state: p.state,
    verifier: p.verifier,
    referralCode: typeof p.referralCode === 'string' ? p.referralCode : undefined,
    redirect: typeof p.redirect === 'string' ? p.redirect : undefined,
    issuedAt: p.issuedAt,
  };
}

/** Constant-time state comparison for the callback. */
export function statesMatch(expected: string, presented: string | null | undefined): boolean {
  if (!presented) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(presented);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// id_token verification (RS256 against Google's JWKS).
// ---------------------------------------------------------------------------

export interface GoogleProfile {
  /** Google subject id (stable per Google account). */
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

interface Jwk {
  kid?: string;
  kty?: string;
  alg?: string;
  n?: string;
  e?: string;
}

export type JwksFetcher = () => Promise<{ keys: Jwk[] }>;

let jwksCache: { keys: Jwk[]; fetchedAt: number } | null = null;

const defaultJwksFetcher: JwksFetcher = async () => {
  const now = Date.now();
  if (jwksCache && now - jwksCache.fetchedAt < 60 * 60 * 1000) {
    return { keys: jwksCache.keys };
  }
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error('Could not fetch Google signing keys');
  const data = (await res.json()) as { keys: Jwk[] };
  jwksCache = { keys: data.keys, fetchedAt: now };
  return data;
};

function decodeJwtPart(part: string): Record<string, unknown> | null {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Verify a Google id_token and return the profile, or null when
 * anything is off: malformed token, unknown key, bad signature,
 * wrong issuer/audience, expired, or a missing email. The caller
 * decides what emailVerified=false means (the account service
 * refuses to link or create in that case).
 */
export async function verifyGoogleIdToken(
  idToken: string,
  clientId: string,
  options: { fetchJwks?: JwksFetcher; nowSeconds?: number } = {},
): Promise<GoogleProfile | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const header = decodeJwtPart(parts[0]);
  const claims = decodeJwtPart(parts[1]);
  if (!header || !claims) return null;
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

  const iss = claims.iss;
  if (iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com') return null;
  if (claims.aud !== clientId) return null;
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds) return null;
  if (typeof claims.sub !== 'string' || !claims.sub) return null;
  if (typeof claims.email !== 'string' || !claims.email.includes('@')) return null;

  let keys: Jwk[];
  try {
    keys = (await (options.fetchJwks ?? defaultJwksFetcher)()).keys;
  } catch {
    return null;
  }
  const jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk || !jwk.n || !jwk.e) return null;

  let signatureOk = false;
  try {
    const key = createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' });
    signatureOk = cryptoVerify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      key,
      Buffer.from(parts[2], 'base64url'),
    );
  } catch {
    return null;
  }
  if (!signatureOk) return null;

  return {
    sub: claims.sub,
    email: claims.email,
    // Google sends a boolean; older tokens sent the string "true".
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : undefined,
    picture: typeof claims.picture === 'string' && claims.picture.startsWith('https://') ? claims.picture : undefined,
  };
}
