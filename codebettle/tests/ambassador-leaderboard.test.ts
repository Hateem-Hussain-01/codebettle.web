/**
 * Public ambassador leaderboard (25 Dec 2026) - /ambassadors.
 *
 * Ranking: ACTIVE ambassadors only, paid referrals first, credits
 * earned as the tiebreak, name A to Z for a stable order. The
 * serializer is the privacy boundary: display fields only, never
 * emails or account ids. Wiring (page, footer, dashboard, sitemap)
 * is asserted by source inspection, following the existing pattern.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isLeaderboardZeroState,
  rankAmbassadors,
  type AmbassadorLeaderboardInput,
} from '../lib/ambassador-leaderboard';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

function input(overrides: Partial<AmbassadorLeaderboardInput>): AmbassadorLeaderboardInput {
  return {
    status: 'active',
    name: 'Ambassador',
    referralCode: 'ABCDEF',
    paidReferrals: 0,
    creditsEarned: 0,
    ...overrides,
  };
}

test('ranking: paid referrals first, credits earned breaks the tie', () => {
  const entries = rankAmbassadors([
    input({ name: 'Credits Rich', referralCode: 'AAAAAA', paidReferrals: 2, creditsEarned: 900 }),
    input({ name: 'Paid Leader', referralCode: 'BBBBBB', paidReferrals: 5, creditsEarned: 100 }),
    input({ name: 'Tie Low Credits', referralCode: 'CCCCCC', paidReferrals: 2, creditsEarned: 200 }),
    input({ name: 'No Score', referralCode: 'DDDDDD', paidReferrals: 0, creditsEarned: 0 }),
  ]);
  assert.deepEqual(
    entries.map((e) => [e.rank, e.name]),
    [
      [1, 'Paid Leader'],
      [2, 'Credits Rich'],
      [3, 'Tie Low Credits'],
      [4, 'No Score'],
    ],
  );
});

test('ranking: inactive ambassadors are excluded, equal rows order by name', () => {
  const entries = rankAmbassadors([
    input({ name: 'Zara', referralCode: 'ZZZZZZ' }),
    input({ name: 'Inactive Star', referralCode: 'IIIIII', status: 'inactive', paidReferrals: 99, creditsEarned: 9900 }),
    input({ name: 'Ali', referralCode: 'AAAAAA' }),
  ]);
  assert.deepEqual(entries.map((e) => e.name), ['Ali', 'Zara']);
  assert.deepEqual(entries.map((e) => e.rank), [1, 2]);
});

test('zero state: all-zero board is intentional, empty board ranks to []', () => {
  const entries = rankAmbassadors([
    input({ name: 'Hateem', referralCode: 'FG2SZU' }),
    input({ name: 'Areeba Imran', referralCode: 'U5W5GK' }),
  ]);
  assert.equal(entries.length, 2);
  assert.ok(isLeaderboardZeroState(entries));
  assert.deepEqual(rankAmbassadors([]), []);
  assert.ok(isLeaderboardZeroState([]));
  const scored = rankAmbassadors([input({ paidReferrals: 1 })]);
  assert.ok(!isLeaderboardZeroState(scored));
});

test('serializer: only display fields survive - no email, ids or group link', () => {
  const wide = {
    ...input({ name: '  Areeba Imran  ', referralCode: 'u5w5gk', paidReferrals: 3, creditsEarned: 300 }),
    email: 'private@example.com',
    id: 'ambassador-id',
    userId: 'user-id',
    groupLink: 'https://chat.example.com/secret',
  } as AmbassadorLeaderboardInput;
  const [entry] = rankAmbassadors([wide]);
  assert.deepEqual(Object.keys(entry).sort(), [
    'avatarUrl',
    'creditsEarned',
    'name',
    'paidReferrals',
    'rank',
    'referralCode',
  ]);
  assert.equal(entry.name, 'Areeba Imran');
  assert.equal(entry.referralCode, 'U5W5GK');
  const serialized = JSON.stringify(entry);
  assert.ok(!serialized.includes('private@example.com'));
  assert.ok(!serialized.includes('ambassador-id'));
  assert.ok(!serialized.includes('user-id'));
  assert.ok(!serialized.includes('secret'));
});

test('serializer: blank name falls back to a generic label, never an email; bad counts and avatars are cleaned', () => {
  const [entry] = rankAmbassadors([
    input({
      name: '   ',
      avatarUrl: 'javascript:alert(1)',
      paidReferrals: -4,
      creditsEarned: Number.NaN,
    }),
  ]);
  assert.equal(entry.name, 'CodeBettle Ambassador');
  assert.equal(entry.avatarUrl, undefined);
  assert.equal(entry.paidReferrals, 0);
  assert.equal(entry.creditsEarned, 0);
  const [withAvatar] = rankAmbassadors([
    input({ avatarUrl: 'https://example.com/avatar.png', paidReferrals: 2.9 }),
  ]);
  assert.equal(withAvatar.avatarUrl, 'https://example.com/avatar.png');
  assert.equal(withAvatar.paidReferrals, 2);
});

test('wiring: public page, footer, dashboard and sitemap link the leaderboard', () => {
  const page = read('app/ambassadors/page.tsx');
  assert.ok(page.includes("title: 'Ambassador Leaderboard | CodeBettle'"));
  assert.ok(page.includes('listPublicAmbassadorLeaderboard'));
  assert.ok(page.includes('The race is just getting started'), 'zero state copy');
  assert.ok(page.includes('Paid referrals'));
  assert.ok(page.includes('Credits earned'));
  assert.ok(!page.includes('\u2014'), 'no em dash in page copy');
  const service = read('lib/services/ambassador-leaderboard-service.ts');
  assert.ok(service.includes("entry.kind !== 'earn'"), 'credits earned counts earn entries only');
  assert.ok(service.includes('.stats.payments'), 'paid referrals come from the 3-stage payments count');
  assert.ok(!service.includes("select('id', 'name', 'email')"), 'service never selects email');
  const footer = read('components/layout/Footer.tsx');
  assert.ok(footer.includes('href="/ambassadors"'));
  const dashboard = read('app/student/ambassador/ambassador-dashboard-client.tsx');
  assert.ok(dashboard.includes('href="/ambassadors"'));
  const sitemap = read('app/sitemap.ts');
  assert.ok(sitemap.includes("path: '/ambassadors'"));
});
