import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import CourseCard from '../components/ui/CourseCard';
import type { Course } from '../lib/db/types';

/**
 * Cards + Coming Soon (Hateem, 25 Dec 2026):
 * - course cards never show the trainer/instructor name;
 * - a Coming Soon course shows the badge and a Coming Soon state
 *   instead of Enroll, on the card and the detail page, and the
 *   enrollment service rejects it server-side;
 * - team cards open full details on click, the LinkedIn icon sits
 *   right of the name when a URL exists, and hover movement is
 *   reduced (tilt 2, lift 2px, photo zoom 1.02);
 * - decorative section backgrounds sit at reduced opacity.
 */

function cardCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 'course-1', slug: 'py-crash', title: 'Python Crash Course', description: 'Intro',
    longDescription: 'Long', thumbnail: '/t.png', category: 'Web Development', level: 'beginner',
    price: 1500, isFree: false, instructorId: 'inst-1', zoomLink: '', status: 'published',
    isFeatured: false, isComingSoon: false, isCompleted: false,
    modules: [{ id: 'mod-1', title: 'Intro', lessons: [] }],
    requirements: [], whatYouLearn: [], tags: [], enrolledCount: 3, rating: 4.5, reviewCount: 2,
    createdAt: '2024-04-01', updatedAt: '2024-04-01',
    ...overrides,
  };
}

function renderCard(course: Course): string {
  return renderToStaticMarkup(createElement(CourseCard, { course }));
}

test('course card shows no trainer/instructor name', () => {
  const html = renderCard(cardCourse());
  assert.doesNotMatch(html, /By /);
  assert.match(html, /Enroll Now/);
  assert.doesNotMatch(html, /Coming Soon/);
});

test('Coming Soon course card shows the badge and no Enroll action', () => {
  const html = renderCard(cardCourse({ isComingSoon: true, isFeatured: true }));
  assert.match(html, /Coming Soon/);
  assert.doesNotMatch(html, /Enroll Now/);
  // Coming Soon wins over the Featured badge.
  assert.doesNotMatch(html, />Featured</);
});

test('enrollment service rejects Coming Soon courses server-side', () => {
  const src = readFileSync('lib/services/enrollment-service.ts', 'utf8');
  assert.match(src, /course\.isComingSoon/);
  assert.match(src, /coming soon and is not open for enrolment/);
});

test('course detail page shows Coming Soon instead of the enroll action', () => {
  const src = readFileSync('app/courses/[slug]/course-detail-client.tsx', 'utf8');
  assert.match(src, /course\.isComingSoon && !enrolled/);
  assert.match(src, /not open for enrollment yet/);
});

test('admin can toggle Coming Soon from the courses list', () => {
  const src = readFileSync('app/admin/courses/courses-client.tsx', 'utf8');
  assert.match(src, /toggleComingSoon/);
  assert.match(src, /isComingSoon: !course\.isComingSoon/);
});

test('team card opens full details, one LinkedIn icon top-right, reduced hover', () => {
  const src = readFileSync('components/sections/TeamSection.tsx', 'utf8');
  const shell = readFileSync('components/sections/TeamCardInteractive.tsx', 'utf8');
  const dialog = readFileSync('components/sections/TeamMemberDialog.tsx', 'utf8');
  // Click + keyboard open the dialog; Escape/backdrop close it.
  assert.match(src, /<TeamCardInteractive member=\{member\}>/);
  assert.match(shell, /setOpen\(true\)/);
  assert.match(dialog, /role="dialog"/);
  assert.match(dialog, /aria-modal="true"/);
  assert.match(dialog, /e\.key === 'Escape'/);
  // Full bio in the dialog, truncated on the card.
  assert.match(src, /line-clamp-3/);
  assert.match(dialog, /whitespace-pre-line/);
  // Exactly one LinkedIn icon per card, pinned top-right, only
  // when a URL exists (Hateem, 26 Dec 2026). LinkedIn is filtered
  // out of the bottom socials row and the dialog socials row, so
  // it can never render twice.
  assert.match(src, /teamLinkedInUrl\(member\)/);
  assert.match(src, /\{linkedinUrl && \(/);
  assert.match(src, /absolute top-3 right-3 z-10/);
  assert.match(src, /platform !== 'linkedin'/);
  assert.match(dialog, /platform !== 'linkedin'/);
  assert.equal(src.split('<LinkedInIcon').length - 1, 1, 'card renders LinkedInIcon once');
  assert.equal(dialog.split('<LinkedInIcon').length - 1, 1, 'dialog renders LinkedInIcon once');
  // Reduced hover movement: tilt 2.4 (20 percent, Hateem 28 Dec 2026), lift 2px, photo zoom 1.02.
  assert.match(src, /max=\{2\.4\}/);
  assert.match(src, /hover:-translate-y-0\.5/);
  assert.match(src, /group-hover:scale-\[1\.02\]/);
  assert.doesNotMatch(src, /hover:-translate-y-1\b/);
  assert.doesNotMatch(src, /group-hover:scale-105/);
});

test('decorative section backgrounds sit at reduced opacity', () => {
  const backdrop = readFileSync('components/ui/PremiumBackdrop.tsx', 'utf8');
  assert.match(backdrop, /bg-primary\/\[0\.03\]/);
  assert.match(backdrop, /bg-primary\/\[0\.02\]/);
  assert.match(backdrop, /opacity-\[0\.015\]/);
  const hero = readFileSync('components/sections/HeroSection.tsx', 'utf8');
  assert.match(hero, /absolute inset-0 opacity-30/);
  const scene = readFileSync('components/sections/HeroSceneWrapper.tsx', 'utf8');
  assert.match(scene, /HERO_SCENE_OPACITY = 0\.2/);
  for (const page of [
    'app/about/page.tsx',
    'app/blog/page.tsx',
    'app/contact/page.tsx',
    'app/courses/courses-client.tsx',
    'app/success-stories/page.tsx',
  ]) {
    const src = readFileSync(page, 'utf8');
    assert.doesNotMatch(src, /bg-primary\/10 blur-2xl/, page);
    assert.match(src, /bg-primary\/5 blur-2xl/, page);
  }
});
