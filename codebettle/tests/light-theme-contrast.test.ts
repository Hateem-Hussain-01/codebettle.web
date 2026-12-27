// Light-theme contrast guards (Hateem, 28 Dec 2026).
//
// Bug: hero code-window strings ("Level up", "Future You", "Python")
// used text-primary-light, which is #FEF3C7 in light theme - invisible
// on the white code window. Admin banners/chips also used pale
// -200/-300 shades that had no light-mode remap, and the admin
// course-reviews page hardcoded dark zinc surfaces under
// text-foreground, which turns near-black in light theme.
//
// These tests pin the fix: string literals use the theme-safe
// code-string token, every pale text shade used in app/components has
// a darker light-mode remap in globals.css, and course-reviews uses
// theme surface tokens instead of fixed zinc surfaces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const full = join(root, dir, name);
    if (statSync(full).isDirectory()) out.push(...tsxFiles(join(dir, name)));
    else if (name.endsWith('.tsx')) out.push(relative(root, full));
  }
  return out;
}

test('hero string literals use the theme-safe code-string token', () => {
  const hero = read('components/sections/HeroSection.tsx');
  assert.equal((hero.match(/text-code-string/g) || []).length, 3);
  assert.ok(!hero.includes('text-primary-light'));
  const css = read('app/globals.css');
  // Dark keeps the exact old pale gold; light flips to dark gold.
  assert.ok(css.includes('--color-code-string: #FDE68A'));
  assert.ok(css.includes('--color-code-string: #8A6D00'));
});

test('every pale text shade in use has a light-mode remap', () => {
  const css = read('app/globals.css');
  const lightBlock = css.slice(css.indexOf('[data-theme="light"] {'));
  const used = new Set<string>();
  for (const file of [...tsxFiles('app'), ...tsxFiles('components')]) {
    const src = read(file);
    for (const m of src.matchAll(
      /text-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|gray|zinc|neutral|stone)-(100|200|300|400)\b/g,
    )) {
      used.add(`${m[1]}-${m[2]}`);
    }
  }
  // gray-400/zinc-400 etc are mid shades but were remapped for AA;
  // any shade in use must be remapped, so new pale classes fail here
  // until globals.css gets a darker light value for them.
  for (const shade of used) {
    assert.ok(
      lightBlock.includes(`--color-${shade}:`),
      `text-${shade} is used but has no light-mode remap in globals.css`,
    );
  }
});

test('no text-primary-light anywhere (invisible on white in light)', () => {
  for (const file of [...tsxFiles('app'), ...tsxFiles('components')]) {
    assert.ok(!read(file).includes('text-primary-light'), `${file} uses text-primary-light`);
  }
});

test('admin course-reviews uses theme surfaces, not fixed zinc', () => {
  const src = read('app/admin/course-reviews/course-reviews-client.tsx');
  assert.ok(!/bg-zinc-(900|950)/.test(src), 'fixed dark zinc surface survives into light theme');
  assert.ok(!/border-zinc-(700|800)/.test(src), 'fixed dark zinc border survives into light theme');
  assert.ok(src.includes('bg-dark-card'));
  assert.ok(src.includes('bg-background'));
});
