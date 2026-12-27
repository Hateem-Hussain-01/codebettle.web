import { NextRequest, NextResponse } from 'next/server';
import { getRequestSession, hasAdminCapability } from '@/lib/api-helpers';
import { getAdminBasePath } from '@/lib/admin-url';
import { checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import {
  classifyDevice,
  classifyReferrer,
  isBotUserAgent,
  isExcludedVisitPath,
  readGeoHeaders,
  sanitiseVisitPath,
} from '@/lib/visitors';
import { recordPageVisit } from '@/lib/db/visitors';

/**
 * POST /api/visitors - record one page visit (28 Dec 2026).
 *
 * Called by the VisitorBeacon in the root layout on every public
 * route change. Always answers { ok: true } for well-formed calls,
 * including the ones it deliberately does not record (bots, admin
 * sessions, excluded paths, rate-limited floods), so the beacon
 * never surfaces an error to a visitor.
 *
 * Recorded per visit: path, referrer source + host, device, city /
 * country when the edge provides geo headers, a salted hash of the
 * IP (never the raw IP), and the signed-in user's name + role when
 * there is a session. Admin sessions are excluded so the team's own
 * browsing does not inflate the numbers.
 */
export async function POST(request: NextRequest) {
  const ok = NextResponse.json({ ok: true });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request body' }, { status: 400 });
  }
  const input = (body ?? {}) as { path?: unknown; referrer?: unknown };
  const path = sanitiseVisitPath(input.path);
  if (!path) {
    return NextResponse.json({ ok: false, error: 'Invalid path' }, { status: 400 });
  }

  // Admin (including the secret admin base path), API and auth areas
  // are never counted.
  if (isExcludedVisitPath(path, [`/${getAdminBasePath()}`])) return ok;

  const userAgent = request.headers.get('user-agent');
  if (isBotUserAgent(userAgent)) return ok;

  // Light flood guard: a real visitor cannot view 120 pages a minute.
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`visitors:${ip}`, 120, 60 * 1000);
  if (!limit.allowed) return ok;

  const session = await getRequestSession().catch(() => null);
  if (session && hasAdminCapability(session)) return ok;

  const referrer = typeof input.referrer === 'string' ? input.referrer.slice(0, 500) : '';
  const { source, host } = classifyReferrer(
    referrer,
    request.headers.get('host'),
  );
  const { city, country } = readGeoHeaders(request.headers);

  try {
    await recordPageVisit({
      path,
      referrerSource: source,
      referrerHost: host,
      device: classifyDevice(userAgent),
      city,
      country,
      ip,
      userId: session?.id ?? null,
      userName: session?.name ?? null,
      userRole: session?.role ?? null,
    });
  } catch {
    // Analytics storage must never break the visitor's page; the
    // beacon ignores the response either way.
    return ok;
  }
  return ok;
}
