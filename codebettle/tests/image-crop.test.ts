// Admin image adjust crop math (Hateem, 26 Dec 2026): the adjust
// dialog frame matches the display aspect (team card 4/3), drag and
// zoom can never leave a gap, and the starting position keeps the
// head of a portrait photo in frame instead of cutting it off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  clampOffset,
  coverScale,
  initialOffset,
  sourceRect,
  zoomOffset,
} from '../lib/image-crop';

const FRAME = { width: 400, height: 300 }; // 4/3 team card frame

test('cover scale fills the frame on both axes', () => {
  // Zohad portrait photo 1211x1600 into the 4/3 frame.
  const scale = coverScale(1211, 1600, FRAME);
  assert.ok(1211 * scale >= FRAME.width);
  assert.ok(1600 * scale >= FRAME.height);
  assert.ok(Math.abs(1211 * scale - FRAME.width) < 0.001);
});

test('initial offset keeps the head of a portrait photo in frame', () => {
  const scale = coverScale(1211, 1600, FRAME);
  const offset = initialOffset(1211, 1600, FRAME, scale);
  const rect = sourceRect(FRAME, offset, scale);
  // Head starts about 7 percent down the source photo; the visible
  // window must start above that, with headroom.
  assert.ok(rect.sy < 1600 * 0.07, `window starts at ${rect.sy}, head would be cut`);
  assert.ok(rect.sy >= 0);
  assert.ok(Math.abs(rect.sw / rect.sh - 4 / 3) < 0.001);
});

test('clamp offset never leaves a gap at any edge', () => {
  const scale = coverScale(1211, 1600, FRAME) * 2;
  const clamped = clampOffset({ x: 500, y: -5000 }, 1211, 1600, FRAME, scale);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, FRAME.height - 1600 * scale);
});

test('zoom keeps the frame centre on the same image spot', () => {
  const base = coverScale(1211, 1600, FRAME);
  const start = initialOffset(1211, 1600, FRAME, base);
  const zoomed = zoomOffset(start, 1211, 1600, FRAME, base, base * 2);
  const centreBefore = {
    x: (FRAME.width / 2 - start.x) / base,
    y: (FRAME.height / 2 - start.y) / base,
  };
  const centreAfter = {
    x: (FRAME.width / 2 - zoomed.x) / (base * 2),
    y: (FRAME.height / 2 - zoomed.y) / (base * 2),
  };
  assert.ok(Math.abs(centreBefore.x - centreAfter.x) < 0.001);
  assert.ok(Math.abs(centreBefore.y - centreAfter.y) < 0.001);
});

test('landscape photo wider than the frame centres horizontally', () => {
  const scale = coverScale(2000, 1000, FRAME);
  const offset = initialOffset(2000, 1000, FRAME, scale);
  assert.equal(offset.x, (FRAME.width - 2000 * scale) / 2);
  assert.equal(offset.y, 0);
});

test('team card and dialog use the top-biased focal position', () => {
  const card = readFileSync('components/sections/TeamSection.tsx', 'utf8');
  const dialog = readFileSync('components/sections/TeamMemberDialog.tsx', 'utf8');
  assert.ok(card.includes('object-[center_12%]'));
  assert.ok(dialog.includes('object-[center_12%]'));
});

test('admin team, review and CEO photo fields open the adjust dialog', () => {
  const team = readFileSync('app/admin/success-stories-management/management-client.tsx', 'utf8');
  const reviews = readFileSync('app/admin/reviews/reviews-client.tsx', 'utf8');
  const settings = readFileSync('app/admin/settings/page.tsx', 'utf8');
  assert.ok(team.includes('ImageAdjustDialog'));
  assert.ok(reviews.includes('ImageAdjustDialog'));
  assert.ok(settings.includes('ImageAdjustDialog'));
});
