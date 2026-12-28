// Blog article layout (Hateem, 28 Dec 2026): title first, header
// image below the title, then the body; writer details sticky on
// the side with no submit button and no free-to-write line there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = readFileSync(join(root, 'app/blog/[slug]/page.tsx'), 'utf8');

test('article order is title, header image, then body', () => {
  const title = page.indexOf('{post.title}</h1>');
  const image = page.indexOf('src={post.thumbnail}');
  const body = page.indexOf('dangerouslySetInnerHTML={{ __html: rich.html }}');
  assert.ok(title > -1 && image > title && body > image);
});

test('writer sidebar is sticky with no submit button or free line', () => {
  assert.ok(page.includes('lg:sticky lg:top-24'));
  assert.ok(!page.includes('Submit Your Blog'));
  assert.ok(!page.includes('Free to write'));
  assert.ok(!page.includes('/blog/submit'));
});
