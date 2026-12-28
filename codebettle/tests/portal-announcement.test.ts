import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { createFakeDb } from './fake-db';
import {
  DEFAULT_SETTINGS,
  getSiteSettings,
  updateSiteSettings,
} from '../lib/services/settings-service';

/** Portal announcement popup (Hateem, 28 Dec 2026). */

test.beforeEach(() => {
  __setDbClient(createFakeDb().asClient());
});
test.afterEach(() => {
  __resetDbClient();
});

test('default announcement: Batch 10, enabled, no fee line', async () => {
  const s = await getSiteSettings();
  assert.equal(s.portalAnnouncementEnabled, true);
  assert.match(s.portalAnnouncementTitle, /Batch 10/);
  assert.match(s.portalAnnouncementBody, /Full Stack Python Development/);
  assert.doesNotMatch(s.portalAnnouncementBody, /2,?800|fee/i);
  assert.equal(s.portalAnnouncementButtonUrl, '/courses/full-stack-python-development');
  assert.equal(DEFAULT_SETTINGS.portalAnnouncementEnabled, true);
});

test('admin can turn it off and edit text', async () => {
  await updateSiteSettings({
    portalAnnouncementEnabled: false,
    portalAnnouncementTitle: 'New announcement',
  });
  const s = await getSiteSettings();
  assert.equal(s.portalAnnouncementEnabled, false);
  assert.equal(s.portalAnnouncementTitle, 'New announcement');
});

test('popup mounted in shared portal layout with daily dismiss', () => {
  const layout = readFileSync('components/layout/PortalLayout.tsx', 'utf8');
  assert.match(layout, /PortalAnnouncementPopup/);
  const popup = readFileSync('components/notifications/PortalAnnouncementPopup.tsx', 'utf8');
  assert.match(popup, /cb-portal-announcement-dismissed-/);
  assert.match(popup, /\/api\/portal\/announcement/);
  assert.match(popup, /Close announcement/);
});
