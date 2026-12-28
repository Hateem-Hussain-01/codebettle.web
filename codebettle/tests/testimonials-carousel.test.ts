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
  assert.ok(section.includes('scroller.scrollLeft += '), 'auto-scroll moves cards left');
  assert.ok(section.includes('scroller.scrollLeft -= half'), 'invisible seamless wrap');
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
  assert.ok(!section.includes('TiltCard'), 'no 3D tilt on testimonial cards (Hateem, 28 Dec 2026)');
  assert.ok(section.includes('whileInView={{ opacity: 1, y: 0 }}'), 'fade-rise on scroll kept');
  assert.ok(section.includes('hover:-translate-y-1'), 'hover lift kept');
  assert.ok(section.includes('hover:border-primary/30'), 'hover gold border kept');
  assert.ok(section.includes('hover:shadow-'), 'hover shadow kept');
});
