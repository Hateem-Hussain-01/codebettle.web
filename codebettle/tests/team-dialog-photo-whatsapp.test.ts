// Team card dialog, team photos, WhatsApp number (Hateem, 28 Dec 2026).
//
// 1. Clicking a team card trapped the fixed dialog inside the card:
//    TiltCard applies a transform, which makes it the containing
//    block for fixed descendants, so the dialog overlapped the grid
//    while body scroll stayed locked. The dialog must portal to
//    document.body and restore the previous body overflow on close.
// 2. Team photos were raw full-size <img> files (CEO PNG about
//    1.3 MB) with no error fallback, so cards looked blank/broken
//    while loading. TeamPhoto uses next/image for Supabase photos,
//    lazy loading, and an initials fallback on missing/failed photos.
// 3. Every WhatsApp chat link uses 03217855411
//    (https://wa.me/923217855411). Phone display/tel stays the
//    305 number - only wa.me links changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const full = join(root, dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(join(dir, name)));
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(relative(root, full));
  }
  return out;
}

test('team dialog portals to body and restores scroll on close', () => {
  const dialog = read('components/sections/TeamMemberDialog.tsx');
  assert.ok(dialog.includes('createPortal('), 'dialog must portal out of the tilted card');
  assert.ok(dialog.includes('document.body'), 'portal target must be document.body');
  assert.ok(dialog.includes('previousOverflow'), 'scroll lock must save the previous overflow');
  assert.ok(
    dialog.includes('document.body.style.overflow = previousOverflow'),
    'close must restore the previous overflow, not leave scroll locked',
  );
  const card = read('components/sections/TeamCardInteractive.tsx');
  assert.ok(card.includes('useCallback'), 'onClose must be stable so the dialog effect does not re-run');
});

test('team photos use TeamPhoto with initials fallback', () => {
  const photo = read('components/sections/TeamPhoto.tsx');
  assert.ok(photo.includes("from 'next/image'"), 'Supabase photos must be resized by next/image');
  assert.ok(photo.includes('onError'), 'failed photos must fall back to initials');
  assert.ok(photo.includes('loading="lazy"'), 'team photos must lazy-load');
  assert.ok(read('components/sections/TeamSection.tsx').includes('<TeamPhoto'));
  assert.ok(read('components/sections/TeamMemberDialog.tsx').includes('<TeamPhoto'));
});

test('every wa.me link is 923217855411; phone display unchanged', () => {
  for (const file of [...sourceFiles('app'), ...sourceFiles('components'), ...sourceFiles('lib')]) {
    const src = read(file);
    for (const m of src.matchAll(/wa\.me\/(\d+)/g)) {
      assert.equal(m[1], '923217855411', `${file} has wa.me/${m[1]}`);
    }
  }
  const social = read('lib/social.ts');
  assert.ok(social.includes("defaultUrl: 'https://wa.me/923217855411'"));
  assert.ok(social.includes("CONTACT_PHONE = '+92 305 5261893'"), 'phone display stays the 305 number');
  assert.ok(social.includes("CONTACT_PHONE_LINK = 'tel:+923055261893'"), 'tel link stays the 305 number');
});

test('home testimonials come from real approved success stories', () => {
  const home = read('app/page.tsx');
  assert.ok(home.includes('listApprovedSuccessStories'), 'home must read approved success stories');
  assert.ok(!home.includes('listTestimonials'), 'home must not read the dummy Testimonial table');
  assert.ok(home.includes("!s.id.startsWith('seed-')"), 'seed stories must be excluded from home');
  assert.ok(home.includes('s.featured'), 'featured real stories come first on home');
  const section = read('components/sections/TestimonialsSection.tsx');
  assert.ok(section.includes('/success-stories/${story.id}'), 'cards link to the full story');
  assert.ok(!section.includes('StarRating'), 'no invented star ratings on real stories');
});
