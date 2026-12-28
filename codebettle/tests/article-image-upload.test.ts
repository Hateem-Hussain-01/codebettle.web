// Article image upload button (Hateem, 28 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('styled gold upload button with preview, change and remove', () => {
  const upload = read('components/ui/ArticleImageUpload.tsx');
  assert.ok(upload.includes('Upload Article Image'));
  assert.ok(upload.includes('bg-primary'));
  assert.ok(upload.includes('Article image preview'));
  assert.ok(upload.includes('Change image'));
  assert.ok(upload.includes('Remove'));
  assert.ok(upload.includes('URL.createObjectURL'));
  assert.ok(!upload.includes('Choose File'));
});

test('writer new and blog submit forms use the styled upload', () => {
  for (const rel of ['components/blog/WriterArticleForm.tsx', 'app/blog/submit/submit-blog-client.tsx']) {
    const form = read(rel);
    assert.ok(form.includes('ArticleImageUpload'), rel);
    assert.ok(!form.includes('type="file"'), rel);
  }
});
