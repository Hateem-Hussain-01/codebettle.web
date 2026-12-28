// Testimonials carousel (Hateem, 28 Dec 2026): cards enter from
// the right, move left continuously, seamless duplicate loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('testimonials: continuous right-to-left seamless carousel', () => {
  const section = read('components/sections/TestimonialsSection.tsx');
  assert.ok(section.includes('data-testid="testimonials-carousel"'));
  assert.ok(section.includes('const half = [...stories, ...stories]'), 'set duplicated');
  assert.ok(section.includes('data-loop-half'), 'two identical halves for the wrap');
  assert.ok(section.includes('position += (SPEED_PX_PER_SECOND'), 'auto-scroll moves cards left');
  assert.ok(section.includes('position -= half'), 'invisible seamless wrap');
  assert.ok(section.includes('[scroll-behavior:auto]'), 'opts out of global smooth scrolling');
  assert.ok(section.includes('requestAnimationFrame'), 'smooth continuous motion');
});

test('testimonials: pause on hover/touch/focus, swipe, reduced motion', () => {
  const section = read('components/sections/TestimonialsSection.tsx');
  assert.ok(section.includes('onMouseEnter={pause}'), 'pause on hover');
  assert.ok(section.includes('onTouchStart={pause}'), 'pause on touch');
  assert.ok(section.includes('onFocus={pause}'), 'pause on keyboard focus');
  assert.ok(section.includes('overflow-x-auto'), 'native swipe/scroll on mobile');
  assert.ok(
    section.includes("matchMedia('(prefers-reduced-motion: reduce)')"),
    'no auto-scroll for reduced-motion visitors',
  );
  assert.ok(section.includes('aria-hidden={duplicate'), 'duplicates hidden from screen readers');
  assert.ok(section.includes('tabIndex={duplicate ? -1'), 'duplicate links not tabbable');
});

test('testimonials: existing card effects kept', () => {
  const section = read('components/sections/TestimonialsSection.tsx');
  assert.ok(section.includes('<TiltCard max={2.4}'), 'tilt at 20 percent, max 2.4 degrees');
  assert.ok(!section.includes('max={5}'), 'full-strength tilt gone');
  assert.ok(section.includes('--glow-x') && section.includes('--glow-y'), 'glow follows mouse');
  assert.ok(section.includes('rgba(249,115,22,0.14)'), 'soft orange glow at preview opacity');
  assert.ok(section.includes('rgba(250,204,21,0.08)'), 'soft gold glow at preview opacity');
  assert.ok(section.includes('group-hover:opacity-100'), 'glow shows on hover');
  assert.ok(section.includes('whileInView={{ opacity: 1, y: 0 }}'), 'fade-rise on scroll kept');
  assert.ok(section.includes('hover:-translate-y-1'), 'hover lift kept');
  assert.ok(section.includes('hover:border-primary/30'), 'hover gold border kept');
  assert.ok(section.includes('hover:shadow-'), 'hover shadow kept');
});

test('tilt: every card site-wide at max 2.4, glow only on testimonials', () => {
  const tilt = read('components/ui/TiltCard.tsx');
  assert.ok(tilt.includes('max = 2.4'), 'TiltCard default is 2.4 degrees');
  const files = [
    'app/about/page.tsx',
    'app/blog/page.tsx',
    'app/contact/page.tsx',
    'app/courses/courses-client.tsx',
    'app/success-stories/page.tsx',
    'app/success-stories/stories-client.tsx',
    'components/sections/BlogPreview.tsx',
    'components/sections/HowItWorks.tsx',
    'components/sections/ReviewsCarousel.tsx',
    'components/sections/StatsSection.tsx',
    'components/sections/TeamSection.tsx',
    'components/sections/featured-courses-client.tsx',
  ];
  for (const file of files) {
    const src = read(file);
    assert.ok(src.includes('max={2.4}'), `${file} tilts at 2.4`);
    assert.ok(!/max=\{[0-9.]+\}/.test(src.replaceAll('max={2.4}', '')), `${file} has no stronger tilt`);
    assert.ok(!src.includes('249,115,22'), `${file} has no orange glow`);
  }
});
