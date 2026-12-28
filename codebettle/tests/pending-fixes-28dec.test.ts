import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('blog submit button right, free line removed', () => {
  const s = read('app/blog/page.tsx');
  assert.ok(s.includes('sm:justify-end'));
  assert.ok(!s.includes('Free to write. No word limit'));
});
test('gold accent opacity matches hero opacity-30', () => {
  assert.ok(read('components/ui/PageAccentScene.tsx').includes('opacity-30'));
  assert.ok(read('components/sections/HeroSection.tsx').includes('opacity-30'));
});
test('community section links and order', () => {
  const s = read('components/sections/CommunitySection.tsx');
  assert.ok(read('lib/social.ts').includes('https://whatsapp.com/channel/0029VbBXfZ5KgsNu8pVu5I1u'));
  assert.ok(s.includes('WhatsApp Community'));
  assert.ok(!s.includes("label: 'YouTube'"));
  const home = read('app/page.tsx');
  assert.ok(home.indexOf('<CTABanner />') < home.indexOf('<CommunitySection />'));
});
test('full stack roadmap and live batches', () => {
  const r = read('components/courses/FullStackRoadmap.tsx') + read('lib/full-stack-python-course.ts') + read('app/courses/[slug]/course-detail-client.tsx');
  for (const t of ['Module 1','Module 2','AI Engineering','LangGraph','FastAPI','React with TypeScript','Module 3','Docker','PKR 2,800 per month']) assert.ok(r.includes(t), t);
  assert.ok(read('app/courses/courses-client.tsx').includes('Live Batches'));
});
test('CTA compact and home bottom order', () => {
  assert.ok(read('components/sections/CTABanner.tsx').includes('py-10'));
  const home = read('app/page.tsx');
  assert.ok(home.indexOf('<HomeFaq />') < home.indexOf('<CTABanner />'));
  assert.ok(home.indexOf('<CTABanner />') < home.indexOf('<CommunitySection />'));
});
test('fee not on course cards, only detail', () => {
  assert.ok(read('components/ui/CourseCard.tsx').includes('showPrice = false'));
  assert.ok(read('app/courses/[slug]/course-detail-client.tsx').includes('formatPrice(discountedPrice)'));
});
