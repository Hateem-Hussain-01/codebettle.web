import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { buildCspHeader, generateNonce, isHttpsRequest, isSameOriginRequest, supabaseStorageOrigin } from '../lib/security';
import { proxy } from '../proxy';

/**
 * Phase 7 - nonce Content-Security-Policy (SEC-09 fix).
 * Before Phase 7 there was no CSP at all. Now every page request gets
 * a fresh nonce and a CSP header; Next.js stamps the nonce on its own
 * inline scripts during server rendering.
 */

function nonceOf(csp: string | null): string | null {
  if (!csp) return null;
  const m = csp.match(/'nonce-([^']+)'/);
  return m ? m[1] : null;
}

test('buildCspHeader locks scripts to the nonce + strict-dynamic', () => {
  const csp = buildCspHeader('abc123');
  assert.ok(csp.includes("script-src 'self' 'nonce-abc123' 'strict-dynamic'"), csp);
  assert.equal(csp.includes('unsafe-eval'), false, csp);
  assert.equal(csp.includes("script-src 'self' 'unsafe-inline'"), false, csp);
});

test('dev builds add unsafe-eval (React needs it for dev error stacks)', () => {
  assert.ok(buildCspHeader('n', true).includes("'unsafe-eval'"));
  assert.equal(buildCspHeader('n', false).includes("'unsafe-eval'"), false);
});

test('style-src keeps unsafe-inline (React/framer-motion inline styles need it)', () => {
  assert.ok(buildCspHeader('n').includes("style-src 'self' 'unsafe-inline'"));
});

test('the header locks down the rest: no objects, no framing, self-only forms', () => {
  const csp = buildCspHeader('n');
  assert.ok(csp.includes("default-src 'self'"), csp);
  assert.ok(csp.includes("img-src 'self' data: https:"), csp);
  assert.ok(csp.includes("font-src 'self' data:"), csp);
  assert.ok(csp.includes("connect-src 'self'"), csp);
  assert.ok(csp.includes("object-src 'none'"), csp);
  assert.ok(csp.includes("base-uri 'self'"), csp);
  assert.ok(csp.includes("form-action 'self'"), csp);
  assert.ok(csp.includes("frame-ancestors 'none'"), csp);
  // upgrade-insecure-requests is HTTPS-only (Oracle plain-HTTP
  // rendering, 11 Dec 2026): the default header must NOT carry it -
  // on plain HTTP it makes browsers upgrade CSS/JS/images to HTTPS,
  // which fails against a plaintext port.
  assert.equal(csp.includes('upgrade-insecure-requests'), false, csp);
});

test('upgrade-insecure-requests is sent only when opted in (HTTPS requests)', () => {
  assert.equal(buildCspHeader('n').includes('upgrade-insecure-requests'), false);
  assert.equal(
    buildCspHeader('n', false, { upgradeInsecureRequests: false }).includes('upgrade-insecure-requests'),
    false,
  );
  assert.ok(
    buildCspHeader('n', false, { upgradeInsecureRequests: true }).includes('upgrade-insecure-requests'),
  );
  // The opt-in composes with the framing exemption.
  const embed = buildCspHeader('n', false, { allowFraming: true, upgradeInsecureRequests: true });
  assert.ok(embed.includes('upgrade-insecure-requests'));
  assert.match(embed, /frame-ancestors \*/);
});

test('connect-src names the storage origin so signed uploads can PUT to Supabase', () => {
  // Regression (26 Dec 2026): success story image upload failed in
  // the browser with a connection error because connect-src was
  // 'self' only while the signed-upload PUT goes to Supabase.
  const csp = buildCspHeader('n', false, { storageOrigin: 'https://example.supabase.co' });
  assert.ok(csp.includes("connect-src 'self' https://example.supabase.co;"), csp);
  // Testimonial videos play from Supabase Storage: media-src must
  // name the same origin or default-src 'self' blocks playback.
  assert.ok(csp.includes("media-src 'self' blob: https://example.supabase.co;"), csp);
  // No origin configured: stays self-only.
  assert.ok(buildCspHeader('n').includes("connect-src 'self';"));
  assert.ok(buildCspHeader('n').includes("media-src 'self' blob:;"));
  assert.ok(buildCspHeader('n', false, { storageOrigin: null }).includes("connect-src 'self';"));
  // Anything that is not a clean https origin is never emitted.
  for (const bad of ['http://example.supabase.co', 'https://example.supabase.co/path', "https://x.co'; script-src *", '*']) {
    const badCsp = buildCspHeader('n', false, { storageOrigin: bad });
    assert.ok(badCsp.includes("connect-src 'self';"), badCsp);
  }
});

test('supabaseStorageOrigin derives the origin from env, fail-closed', () => {
  assert.equal(
    supabaseStorageOrigin({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' }),
    'https://abc.supabase.co',
  );
  assert.equal(supabaseStorageOrigin({ SUPABASE_URL: 'https://abc.supabase.co/' }), 'https://abc.supabase.co');
  assert.equal(supabaseStorageOrigin({}), null);
  assert.equal(supabaseStorageOrigin({ NEXT_PUBLIC_SUPABASE_URL: 'http://abc.supabase.co' }), null);
  assert.equal(supabaseStorageOrigin({ NEXT_PUBLIC_SUPABASE_URL: 'not a url' }), null);
});

test('generateNonce is unpredictable and unique per call', () => {
  const a = generateNonce();
  const b = generateNonce();
  assert.ok(a.length > 10);
  assert.notEqual(a, b);
  assert.equal(buildCspHeader(a).includes(`'nonce-${a}'`), true);
});

test('proxy: a public page gets a CSP header with a fresh nonce per request', async () => {
  const first = await proxy(new NextRequest('http://localhost/auth/login'));
  const second = await proxy(new NextRequest('http://localhost/auth/login'));
  const n1 = nonceOf(first.headers.get('Content-Security-Policy'));
  const n2 = nonceOf(second.headers.get('Content-Security-Policy'));
  assert.ok(n1, 'first response has a nonce');
  assert.ok(n2, 'second response has a nonce');
  assert.notEqual(n1, n2, 'nonces differ per request');
  assert.equal(first.status, 200);
});

test('proxy: the portal gate still works - no cookie redirects, cookie passes with CSP', async () => {
  const anon = await proxy(new NextRequest('http://localhost/student/dashboard'));
  assert.equal(anon.status, 307);
  assert.equal(anon.headers.get('location'), 'http://localhost/auth/login');
  assert.ok(nonceOf(anon.headers.get('Content-Security-Policy')), 'redirect also carries CSP');

  const authed = await proxy(
    new NextRequest('http://localhost/student/dashboard', {
      headers: { cookie: 'cb_session=opaque-token' },
    }),
  );
  assert.equal(authed.status, 200);
  assert.ok(nonceOf(authed.headers.get('Content-Security-Policy')), 'authed response carries CSP');
});

// ---------------------------------------------------------------------------
// isHttpsRequest - decides whether the CSP may carry
// upgrade-insecure-requests (HTTPS-only, Oracle plain-HTTP fix).
// ---------------------------------------------------------------------------

function httpsReq(url: string, forwardedProto?: string | null) {
  return {
    url,
    headers: {
      get: (name: string) => {
        if (name === 'x-forwarded-proto') return forwardedProto ?? null;
        return null;
      },
    },
  };
}

test('isHttpsRequest: x-forwarded-proto https wins, http loses, first of a list wins', () => {
  assert.equal(isHttpsRequest(httpsReq('http://localhost/', 'https')), true);
  assert.equal(isHttpsRequest(httpsReq('http://localhost/', 'http')), false);
  // Proxies append: "https, http" means the client-facing hop was HTTPS.
  assert.equal(isHttpsRequest(httpsReq('http://localhost/', 'https, http')), true);
  assert.equal(isHttpsRequest(httpsReq('https://example.com/', 'http, https')), false);
  // Case-insensitive.
  assert.equal(isHttpsRequest(httpsReq('http://localhost/', 'HTTPS')), true);
  assert.equal(isHttpsRequest(httpsReq('http://localhost/', ' https ')), true);
});

test('isHttpsRequest: no header falls back to the request URL protocol', () => {
  assert.equal(isHttpsRequest(httpsReq('https://codebettle.com/')), true);
  assert.equal(isHttpsRequest(httpsReq('http://137.23.48.167:8082/')), false);
  assert.equal(isHttpsRequest(httpsReq('http://localhost:3000/')), false);
});

test('isHttpsRequest: unparseable URL is not HTTPS (fail closed)', () => {
  assert.equal(isHttpsRequest(httpsReq('not a url')), false);
  assert.equal(isHttpsRequest(httpsReq('')), false);
});

test('proxy: plain-HTTP page response omits upgrade-insecure-requests; x-forwarded-proto: https keeps it', async () => {
  // Oracle nginx sends X-Forwarded-Proto: http (and local dev has no
  // header): the directive must be absent or browsers upgrade every
  // subresource to HTTPS and the page renders unstyled.
  const http = await proxy(new NextRequest('http://localhost/auth/login'));
  const httpCsp = http.headers.get('Content-Security-Policy') ?? '';
  assert.equal(httpCsp.includes('upgrade-insecure-requests'), false, httpCsp);
  // Vercel sends x-forwarded-proto: https: the directive stays.
  const https = await proxy(
    new NextRequest('http://localhost/auth/login', {
      headers: { 'x-forwarded-proto': 'https' },
    }),
  );
  const httpsCsp = https.headers.get('Content-Security-Policy') ?? '';
  assert.ok(httpsCsp.includes('upgrade-insecure-requests'), httpsCsp);
});


// ---------------------------------------------------------------------------
// isSameOriginRequest behind the TLS-terminating proxy (25 Dec 2026).
// Caddy terminates HTTPS for codebettle.com and proxies plain HTTP to
// the app, so request.url says http:// while the browser Origin says
// https:// - login was rejected as cross-origin until the check
// learned to rebuild the effective origin from forwarded headers.
// ---------------------------------------------------------------------------

function originReq(url: string, headers: Record<string, string>) {
  return {
    url,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  };
}

test('same-origin: https Origin + forwarded https/host matches internal http request.url', () => {
  assert.equal(
    isSameOriginRequest(
      originReq('http://127.0.0.1:3002/api/auth/login', {
        origin: 'https://codebettle.com',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'codebettle.com',
      }),
    ),
    true,
  );
  // Host header fallback when x-forwarded-host is absent.
  assert.equal(
    isSameOriginRequest(
      originReq('http://127.0.0.1:3002/api/auth/login', {
        origin: 'https://codebettle.com',
        'x-forwarded-proto': 'https',
        host: 'codebettle.com',
      }),
    ),
    true,
  );
});

test('same-origin: a foreign Origin is still rejected behind the proxy', () => {
  assert.equal(
    isSameOriginRequest(
      originReq('http://127.0.0.1:3002/api/auth/login', {
        origin: 'https://evil.example',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'codebettle.com',
      }),
    ),
    false,
  );
});

test('same-origin: no forwarded headers keeps the request.url behaviour', () => {
  assert.equal(
    isSameOriginRequest(originReq('https://codebettle.com/api/auth/login', { origin: 'https://codebettle.com' })),
    true,
  );
  assert.equal(
    isSameOriginRequest(originReq('http://localhost:3000/api/auth/login', { origin: 'http://localhost:3000' })),
    true,
  );
  assert.equal(
    isSameOriginRequest(originReq('https://codebettle.com/api/auth/login', { origin: 'https://evil.example' })),
    false,
  );
});

test('same-origin: http Origin against forwarded https is rejected (scheme must match)', () => {
  assert.equal(
    isSameOriginRequest(
      originReq('http://127.0.0.1:3002/api/auth/login', {
        origin: 'http://codebettle.com',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'codebettle.com',
      }),
    ),
    false,
  );
});

test('same-origin: null/unparseable candidates and no candidate keep old behaviour', () => {
  const forwarded = { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'codebettle.com' };
  assert.equal(isSameOriginRequest(originReq('http://127.0.0.1:3002/x', { origin: 'null', ...forwarded })), false);
  assert.equal(isSameOriginRequest(originReq('http://127.0.0.1:3002/x', { origin: 'not a url', ...forwarded })), false);
  assert.equal(isSameOriginRequest(originReq('http://127.0.0.1:3002/x', { ...forwarded })), true);
});
