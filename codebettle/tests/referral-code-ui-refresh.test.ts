import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const client = readFileSync(join(root, 'app/admin/referral-codes/referral-codes-client.tsx'), 'utf8');

test('saving a referral code refreshes the visible code and copy target immediately', () => {
  assert.match(client, /savedCode\?: string/);
  assert.match(client, /code: savedCode \?\? row\?\.code \?\? x\.code/);
  assert.match(client, /`Code changed to \$\{code\}`,\s+code,/);
  assert.match(client, /onClick=\{\(\) => copyCode\(row\.code\)\}/);
  assert.match(client, /if \(savedCode\) setCopiedCode\(null\)/);
});

test('referral code editor stays open when saving fails', () => {
  assert.match(client, /const saved = await patchRow\(/);
  assert.match(client, /if \(saved\) setEditingId\(null\)/);
  assert.doesNotMatch(client, /await patchRow\(row\.id, \{ action: 'change-code'[\s\S]*?setEditingId\(null\);/);
});
