import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cycleFor, previousCycle, rankArticles, countdownParts, SURPRISE_PRIZE_TEXT } from '../lib/writer';

test('15 day cycle boundaries', () => {
  const c0 = cycleFor(new Date('2026-12-28T10:00:00Z'));
  assert.equal(c0.index, 0);
  assert.equal(cycleFor(new Date('2027-01-11T10:00:00Z')).index, 0);
  assert.equal(cycleFor(new Date('2027-01-12T10:00:00Z')).index, 1);
  assert.equal(previousCycle(new Date('2026-12-29T00:00:00Z')), null);
  assert.equal(previousCycle(new Date('2027-01-13T00:00:00Z'))?.index, 0);
});

test('ranking by views then full reads', () => {
  const ranked = rankArticles([
    { postId: '1', slug: 'a', title: 'A', authorName: 'X', authorId: 'u1', thumbnail: '', views: 5, fullReads: 1 },
    { postId: '2', slug: 'b', title: 'B', authorName: 'Y', authorId: 'u2', thumbnail: '', views: 9, fullReads: 0 },
    { postId: '3', slug: 'c', title: 'C', authorName: 'Z', authorId: 'u3', thumbnail: '', views: 5, fullReads: 4 },
  ]);
  assert.deepEqual(ranked.map((r) => r.slug), ['b', 'c', 'a']);
});

test('countdown and surprise prize copy', () => {
  assert.deepEqual(countdownParts(new Date('2027-01-12T00:00:00Z'), new Date('2027-01-10T12:30:00Z')), { days: 1, hours: 11, minutes: 30 });
  assert.equal(SURPRISE_PRIZE_TEXT, 'Surprise Prize by CodeBettle');
});

test('login chooser and switch button wiring', () => {
  const auth = readFileSync(new URL('../app/api/auth/route.ts', import.meta.url), 'utf8');
  assert.match(auth, /loginLandingUrl/);
  const portals = readFileSync(new URL('../lib/portals.ts', import.meta.url), 'utf8');
  assert.match(portals, /portals\.length >= 2[\s\S]*\/portal\/choose/);
  const layout = readFileSync(new URL('../components/layout/PortalLayout.tsx', import.meta.url), 'utf8');
  assert.match(layout, /Switch Portal/);
  assert.match(layout, /\/portal\/choose/);
  const choose = readFileSync(new URL('../app/portal/choose/page.tsx', import.meta.url), 'utf8');
  assert.match(choose, /Which portal would you like to/);
});
