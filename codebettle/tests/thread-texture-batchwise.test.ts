import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('home gold thread starts at marquee, no dashed line, knot at Batch 10', () => {
  const thread = read('../components/sections/HomeThread.tsx');
  assert.ok(thread.includes("getElementById('thread-start')"));
  assert.ok(thread.includes("getElementById('thread-knot')"));
  assert.ok(!thread.includes('strokeDasharray="6'));
  // Thread starts below the marquee so it never cuts the
  // "Our learners work with" label (Hateem, 28 Dec 2026).
  assert.ok(thread.includes('startRect.bottom - mainRect.top'));
  assert.ok(!thread.includes('startRect.height / 2'));
  // Gentle Recapzo-style weave, not a straight rail.
  assert.ok(thread.includes('curveX'));
  assert.ok(thread.includes('apexY'));
  const marquee = read('../components/sections/SkillsMarquee.tsx');
  assert.ok(marquee.includes('id="thread-start"'));
  const cta = read('../components/sections/CTABanner.tsx');
  assert.ok(cta.includes('id="thread-knot"'));
  assert.ok(cta.includes('Register for Batch 10'));
  const home = read('../app/page.tsx');
  assert.ok(home.includes('<HomeThread />'));
});

test('blog article background uses the login grid texture', () => {
  const blog = read('../app/blog/[slug]/page.tsx');
  assert.ok(blog.includes("backgroundSize: '60px 60px'"));
  assert.ok(blog.includes('color-mix(in srgb, var(--color-foreground) 12%'));
  assert.ok(blog.includes('bg-primary/5 blur-[100px]'));
});

test('admin enrollments batch-wise grouping and filter', () => {
  const client = read('../app/admin/enrollments/enrollments-client.tsx');
  assert.ok(client.includes('All Batches'));
  assert.ok(client.includes('groups.map'));
  assert.ok(client.includes('batchId='));
  const api = read('../app/api/admin/enrollments/route.ts');
  assert.ok(api.includes("params.get('batchId')"));
  const batches = read('../lib/db/batches.ts');
  assert.ok(batches.includes('export async function getAllBatches'));
});

test('assign course modal has red Unassign with confirm', () => {
  const client = read('../app/admin/instructors/instructors-client.tsx');
  assert.ok(client.includes('Unassign'));
  assert.ok(client.includes('variant="danger"'));
  assert.ok(client.includes('window.confirm'));
  assert.ok(client.includes('instructorId: null'));
  const schema = read('../lib/api-schemas.ts');
  assert.ok(schema.includes('instructorId: z.string().min(1).nullable().optional()'));
});
