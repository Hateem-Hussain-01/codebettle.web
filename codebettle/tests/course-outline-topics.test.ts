import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseOutlineText, getOutlineModules } from '../lib/course-outline-topics';

/**
 * Course detail page: curriculum topics from the outline PDF fill the
 * left column (no huge empty space next to the enrolment card).
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const OUTLINE_TEXT = `
Python Programming:
From Zero to AI-Powered Apps
12 modules | 4 phases | No prior experience needed
Phase 1: Foundations
Learn to think in code.
1 Getting Started
• What programming is and why Python
• Variables and basic data types
Project step: A script that greets the user.
2 Operators and Control Flow
• Arithmetic, comparison, and logical operators
• if / elif / else
Project step: A menu-driven loop.
Python Programming: From Zero to AI-Powered Apps Page 2
Phase 2: Intermediate
3 Data Structures
• Lists, tuples, sets, dictionaries
• Slicing and
list comprehensions
`;

test('parseOutlineText extracts numbered modules, phases and bullet topics', () => {
  const modules = parseOutlineText(OUTLINE_TEXT);
  assert.equal(modules.length, 3);
  assert.equal(modules[0].title, 'Getting Started');
  assert.equal(modules[0].phase, 'Phase 1: Foundations');
  assert.deepEqual(modules[0].topics, [
    'What programming is and why Python',
    'Variables and basic data types',
  ]);
  assert.equal(modules[1].number, 2);
  assert.equal(modules[2].phase, 'Phase 2: Intermediate');
  // Wrapped bullet lines are joined back into one topic.
  assert.equal(modules[2].topics[1], 'Slicing and list comprehensions');
  // Project steps and the "12 modules" header are not topics/modules.
  assert.ok(!JSON.stringify(modules).includes('Project step'));
});

test('parseOutlineText returns [] for text without the outline structure', () => {
  assert.deepEqual(parseOutlineText('Hello world\nNo modules here'), []);
  assert.deepEqual(parseOutlineText(''), []);
});

test('getOutlineModules is fail-safe: no URL or bad URL gives []', async () => {
  assert.deepEqual(await getOutlineModules(null), []);
  assert.deepEqual(await getOutlineModules(undefined), []);
  assert.deepEqual(await getOutlineModules('not-a-url'), []);
  assert.deepEqual(await getOutlineModules('ftp://example.com/x.pdf'), []);
});

test('course detail page renders curriculum in the left hero column, once', () => {
  const client = read('app/courses/[slug]/course-detail-client.tsx');
  assert.equal(client.split('>Course Curriculum<').length - 1, 1);
  // Curriculum sits before the enrolment card in source order (left column).
  assert.ok(client.indexOf('Course Curriculum') < client.indexOf('Enrollment card'));
  // Outline topics with check icons, DB modules as fallback.
  assert.match(client, /outlineModules\.map/);
  assert.match(client, /CheckCircle/);
  assert.match(client, /course\.modules\.map/);
  // Enrolment card stays sticky and top-aligned.
  assert.match(client, /self-start/);
  assert.match(client, /sticky top-20/);
  // No em dash in the new copy.
  assert.ok(!client.includes('—'));
});

test('server page fetches outline modules and passes them to the client', () => {
  const page = read('app/courses/[slug]/page.tsx');
  assert.match(page, /getOutlineModules\(course\.outlineUrl\)/);
  assert.match(page, /outlineModules=\{outlineModules\}/);
});
