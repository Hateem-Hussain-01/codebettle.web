// Visitors analytics helpers (28 Dec 2026): path sanitising, bot and
// device classification, referrer sources, geo headers, IP hashing
// and the admin-page aggregation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDevice,
  classifyReferrer,
  decodeGeoHeader,
  isBotUserAgent,
  isExcludedVisitPath,
  readGeoHeaders,
  sanitiseVisitPath,
} from '../lib/visitors';
import { hashVisitorIp, summariseVisits, type PageVisit } from '../lib/db/visitors';
import { ADMIN_AREAS, areaForAdminPath } from '../lib/admin-access';

test('sanitiseVisitPath strips query/hash and normalises slashes', () => {
  assert.equal(sanitiseVisitPath('/courses?ref=abc#top'), '/courses');
  assert.equal(sanitiseVisitPath('/'), '/');
  assert.equal(sanitiseVisitPath('courses'), '/courses');
  assert.equal(sanitiseVisitPath('/courses//python/'), '/courses/python');
  assert.equal(sanitiseVisitPath('  /blog/post-1  '), '/blog/post-1');
});

test('sanitiseVisitPath rejects non-paths and caps length', () => {
  assert.equal(sanitiseVisitPath(''), null);
  assert.equal(sanitiseVisitPath(null), null);
  assert.equal(sanitiseVisitPath(42), null);
  assert.equal(sanitiseVisitPath('https://evil.example/x'), null);
  assert.equal(sanitiseVisitPath('//evil.example/x'), null);
  assert.equal(sanitiseVisitPath('/a\\b'), null);
  const long = sanitiseVisitPath(`/${'a'.repeat(500)}`);
  assert.equal(long?.length, 300);
});

test('isExcludedVisitPath covers admin/api/auth plus extra prefixes', () => {
  assert.equal(isExcludedVisitPath('/admin'), true);
  assert.equal(isExcludedVisitPath('/admin/visitors'), true);
  assert.equal(isExcludedVisitPath('/api/visitors'), true);
  assert.equal(isExcludedVisitPath('/auth/login'), true);
  assert.equal(isExcludedVisitPath('/courses'), false);
  assert.equal(isExcludedVisitPath('/administrator'), false);
  assert.equal(isExcludedVisitPath('/portal-secret/visitors', ['/portal-secret']), true);
});

test('isBotUserAgent flags crawlers, previews, scripts and empty UA', () => {
  assert.equal(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1)'), true);
  assert.equal(isBotUserAgent('facebookexternalhit/1.1'), true);
  assert.equal(isBotUserAgent('WhatsApp/2.23.20.0'), true);
  assert.equal(isBotUserAgent('HeadlessChrome/120.0'), true);
  assert.equal(isBotUserAgent('curl/8.4.0'), true);
  assert.equal(isBotUserAgent('python-requests/2.31'), true);
  assert.equal(isBotUserAgent(''), true);
  assert.equal(isBotUserAgent(null), true);
  assert.equal(
    isBotUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    ),
    false,
  );
  assert.equal(
    isBotUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
    ),
    false,
  );
});

test('classifyDevice: mobile, tablet, desktop', () => {
  assert.equal(classifyDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148'), 'Mobile');
  assert.equal(classifyDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36'), 'Mobile');
  assert.equal(classifyDevice('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1'), 'Tablet');
  assert.equal(classifyDevice('Mozilla/5.0 (Linux; Android 13; SM-X710) Safari/537.36'), 'Tablet');
  assert.equal(classifyDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0'), 'Desktop');
  assert.equal(classifyDevice(null), 'Desktop');
});

test('classifyReferrer maps known sources and keeps only the host', () => {
  assert.deepEqual(classifyReferrer('https://www.google.com/search?q=codebettle'), {
    source: 'Google',
    host: 'www.google.com',
  });
  assert.deepEqual(classifyReferrer('https://www.google.com.pk/'), {
    source: 'Google',
    host: 'www.google.com.pk',
  });
  assert.equal(classifyReferrer('https://l.facebook.com/l.php?u=x').source, 'Facebook');
  assert.equal(classifyReferrer('https://www.instagram.com/').source, 'Instagram');
  assert.equal(classifyReferrer('https://www.linkedin.com/feed/').source, 'LinkedIn');
  assert.equal(classifyReferrer('https://www.youtube.com/watch?v=x').source, 'YouTube');
  assert.equal(classifyReferrer('https://youtu.be/abc').source, 'YouTube');
  assert.equal(classifyReferrer('https://wa.me/923001234567').source, 'WhatsApp');
  assert.deepEqual(classifyReferrer('https://news.example.org/story'), {
    source: 'Other',
    host: 'news.example.org',
  });
});

test('classifyReferrer: empty, invalid and same-site count as Direct', () => {
  assert.deepEqual(classifyReferrer(''), { source: 'Direct', host: null });
  assert.deepEqual(classifyReferrer(null), { source: 'Direct', host: null });
  assert.deepEqual(classifyReferrer('not a url'), { source: 'Direct', host: null });
  assert.deepEqual(classifyReferrer('https://codebettle.com/courses', 'codebettle.com'), {
    source: 'Direct',
    host: null,
  });
  assert.deepEqual(classifyReferrer('https://www.codebettle.com/', 'codebettle.com'), {
    source: 'Direct',
    host: null,
  });
});

test('geo headers decode and fall back in order', () => {
  assert.equal(decodeGeoHeader('Lahore'), 'Lahore');
  assert.equal(decodeGeoHeader('New%20York'), 'New York');
  assert.equal(decodeGeoHeader(''), null);
  assert.equal(decodeGeoHeader(null), null);
  assert.equal(decodeGeoHeader('XX'), null);

  const headers = new Map([
    ['x-vercel-ip-city', 'Faisalabad'],
    ['x-vercel-ip-country', 'PK'],
  ]);
  assert.deepEqual(readGeoHeaders({ get: (n) => headers.get(n) ?? null }), {
    city: 'Faisalabad',
    country: 'PK',
  });
  const cf = new Map([['cf-ipcountry', 'PK']]);
  assert.deepEqual(readGeoHeaders({ get: (n) => cf.get(n) ?? null }), {
    city: null,
    country: 'PK',
  });
  assert.deepEqual(readGeoHeaders({ get: () => null }), { city: null, country: null });
});

test('hashVisitorIp is stable, truncated and never the raw IP', () => {
  const hash = hashVisitorIp('203.0.113.7');
  assert.equal(hash, hashVisitorIp('203.0.113.7'));
  assert.notEqual(hash, hashVisitorIp('203.0.113.8'));
  assert.equal(hash.length, 32);
  assert.match(hash, /^[0-9a-f]{32}$/);
  assert.ok(!hash.includes('203'));
});

function visit(partial: Partial<PageVisit>): PageVisit {
  return {
    id: Math.random().toString(36).slice(2),
    path: '/',
    referrerSource: 'Direct',
    referrerHost: null,
    device: 'Desktop',
    city: null,
    country: null,
    userName: null,
    userRole: null,
    ipHash: 'hash-a',
    createdAt: new Date(),
    ...partial,
  };
}

test('summariseVisits counts today (PKT), 7d, 30d and uniques', () => {
  const now = new Date('2026-12-28T10:00:00.000Z'); // 15:00 PKT
  const visits = [
    visit({ path: '/', ipHash: 'a', createdAt: new Date('2026-12-28T09:00:00Z') }),
    // 2026-12-27 20:30 UTC is already 28 Dec 01:30 PKT: counts today.
    visit({ path: '/courses', ipHash: 'a', createdAt: new Date('2026-12-27T20:30:00Z') }),
    // 2026-12-27 18:00 UTC is 27 Dec 23:00 PKT: not today, within 7d.
    visit({ path: '/courses', ipHash: 'b', createdAt: new Date('2026-12-27T18:00:00Z') }),
    visit({ path: '/blog', ipHash: 'c', createdAt: new Date('2026-12-10T10:00:00Z') }),
  ];
  const stats = summariseVisits(visits, now);
  assert.equal(stats.today, 2);
  assert.equal(stats.last7Days, 3);
  assert.equal(stats.last30Days, 4);
  assert.equal(stats.uniqueVisitors30Days, 3);
  assert.deepEqual(stats.topPages[0], { label: '/courses', count: 2 });
  assert.equal(stats.recent.length, 4);
  assert.equal(stats.capped, false);
});

test('visitors is an admin area right after reports', () => {
  const keys = ADMIN_AREAS.map((a) => a.key);
  assert.equal(keys.indexOf('visitors'), keys.indexOf('reports') + 1);
  assert.equal(areaForAdminPath('/admin/visitors'), 'visitors');
});
