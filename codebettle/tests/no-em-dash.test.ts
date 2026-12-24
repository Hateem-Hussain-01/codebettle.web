// No em dashes on the website (owner rule, re-stated 25 Dec 2026:
// the em dash character must never appear in any website copy, on
// any web, ever - hyphens are allowed). The whole source was swept
// clean on 25 Dec 2026 (3,854 em dashes and 49 en dashes replaced
// with hyphens across app/, components/, lib/, tests/, public/);
// this guard keeps it that way by scanning the user-visible source
// trees. The character is written as a unicode escape below so this
// file itself stays clean.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const EM_DASH = '\u2014';

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

test('no em dash anywhere in app/, components/ or lib/', () => {
  const offenders: string[] = [];
  for (const top of ['app', 'components', 'lib']) {
    for (const file of walk(join(root, top))) {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch {
        continue; // binary asset (favicon, images) - not copy
      }
      if (text.includes(EM_DASH)) {
        offenders.push(file.slice(root.length + 1));
      }
    }
  }
  assert.equal(
    offenders.length,
    0,
    'em dash found (use a hyphen instead):\n' +
      offenders.map((f) => `  ${f}`).join('\n'),
  );
});
