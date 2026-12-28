import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-helpers';
import { getSiteSettings } from '@/lib/services/settings-service';

/**
 * GET /api/portal/announcement - the portal announcement popup
 * content (Hateem, 28 Dec 2026). Signed-in users only; every portal
 * (student / ambassador / writer / team / teacher / admin) reads the
 * same announcement. Admin edits text + on/off in Admin > Settings.
 * Never throws: settings reads are fail-safe with defaults.
 */
export async function GET() {
  const auth = await requireSession();
  if ('error' in auth) return auth.error;
  const s = await getSiteSettings();
  return NextResponse.json({
    announcement: {
      enabled: s.portalAnnouncementEnabled,
      title: s.portalAnnouncementTitle,
      body: s.portalAnnouncementBody,
      buttonText: s.portalAnnouncementButtonText,
      buttonUrl: s.portalAnnouncementButtonUrl,
    },
  });
}
