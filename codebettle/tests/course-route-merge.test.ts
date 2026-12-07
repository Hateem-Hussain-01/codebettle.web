import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { __setDbClient } from '../lib/db/client';
import { createFakeDb, type FakeDb } from './fake-db';
import { getCourseBySlugOrId } from '../lib/db/courses';
import { GET as getCourse } from '../app/api/courses/[slug]/route';
import { GET as getBatches } from '../app/api/courses/[slug]/batches/route';

/**
 * Course route merge (Eman, 7 Dec 2026): app/api/courses had TWO
 * dynamic segments at the same level — [id] (only the batches route)
 * and [slug] (the single-course route) — and Next.js refuses that
 * ("You cannot use different slug names for the same dynamic path"),
 * 500ing every page on the Oracle deploy. There is now ONE segment,
 * [slug]; both handlers resolve the value as a slug first, then as a
 * course id, so the old /api/courses/<id>/batches callers keep working
 * and /api/courses/<slug> works too. Response shapes and status codes
 * are unchanged.
 */

const D = (s: string) => new Date(s);

let fake: FakeDb;

function seed() {
  fake.seed('User', [
    { id: 'inst-1', name: 'Usman', email: 'usman@codebettle.com', passwordHash: '$2b$12$hash', role: 'instructor', status: 'active', joinedAt: D('2024-01-01') },
  ]);
  fake.seed('Course', [
    {
      id: 'course-3', slug: 'python-machine-learning', title: 'Python Crash Course', description: 'Intro', longDescription: 'Long',
      thumbnail: '/t.png', category: 'Programming', level: 'beginner', pricePkr: 1500, isFree: false,
      instructorId: 'inst-1', zoomLink: 'https://zoom.us/j/1234567890', schedule: null, status: 'published',
      isFeatured: true, isCompleted: false, completedAt: null, requirements: [], whatYouLearn: [],
      tags: [], enrolledCount: 0, rating: 4.8, reviewCount: 0,
      createdAt: D('2024-04-01'), updatedAt: D('2024-04-01'),
    },
  ]);
  fake.seed('Batch', [
    {
      id: 'batch-python-08', courseId: 'course-3', batchNumber: 8, status: 'completed',
      startDate: null, endDate: null, capacity: null, instructorId: null,
      createdAt: D('2024-04-01'), updatedAt: D('2024-04-01'),
    },
  ]);
}

test.beforeEach(() => {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
  seed();
});

function get(url: string) {
  return new NextRequest(`http://localhost${url}`);
}

// --- structure: exactly one dynamic segment under app/api/courses ---

test('structure: [slug] is the only dynamic segment under app/api/courses; [id] is gone', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'api', 'courses');
  const dynamic = readdirSync(dir).filter((name) => name.startsWith('['));
  assert.deepEqual(dynamic, ['[slug]']);
  assert.equal(existsSync(join(dir, '[id]')), false);
  assert.equal(existsSync(join(dir, '[slug]', 'batches', 'route.ts')), true);
});

// --- resolver: slug first, then id ---

test('getCourseBySlugOrId resolves a slug, then falls back to an id', async () => {
  const bySlug = await getCourseBySlugOrId('python-machine-learning');
  assert.ok(bySlug);
  assert.equal(bySlug.id, 'course-3');
  const byId = await getCourseBySlugOrId('course-3');
  assert.ok(byId);
  assert.equal(byId.slug, 'python-machine-learning');
  assert.equal(await getCourseBySlugOrId('no-such-course'), null);
});

// --- single-course route: same shape and codes, slug or id ---

test('GET /api/courses/[slug] serves the course by slug (public DTO, no zoom link)', async () => {
  const res = await getCourse(get('/api/courses/python-machine-learning'), { params: Promise.resolve({ slug: 'python-machine-learning' }) });
  assert.equal(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  assert.equal(body.title, 'Python Crash Course');
  assert.equal('zoomLink' in body, false);
});

test('GET /api/courses/[slug] also serves the course by id (fallback)', async () => {
  const res = await getCourse(get('/api/courses/course-3'), { params: Promise.resolve({ slug: 'course-3' }) });
  assert.equal(res.status, 200);
  const body = await res.json() as Record<string, unknown>;
  assert.equal(body.slug, 'python-machine-learning');
});

test('GET /api/courses/[slug] 404s with the same body for an unknown value', async () => {
  const res = await getCourse(get('/api/courses/nope'), { params: Promise.resolve({ slug: 'nope' }) });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Course not found' });
});

// --- batches route: moved under [slug], same shape and codes, slug or id ---

test('GET /api/courses/[slug]/batches serves batches by slug', async () => {
  const res = await getBatches(get('/api/courses/python-machine-learning/batches'), { params: Promise.resolve({ slug: 'python-machine-learning' }) });
  assert.equal(res.status, 200);
  const body = await res.json() as { batches: { id: string; batchNumber: number; enrolledCount: number }[] };
  assert.equal(body.batches.length, 1);
  assert.equal(body.batches[0].id, 'batch-python-08');
  assert.equal(body.batches[0].batchNumber, 8);
  assert.equal(body.batches[0].enrolledCount, 0);
});

test('GET /api/courses/[slug]/batches also serves batches by id (old callers keep working)', async () => {
  const res = await getBatches(get('/api/courses/course-3/batches'), { params: Promise.resolve({ slug: 'course-3' }) });
  assert.equal(res.status, 200);
  const body = await res.json() as { batches: { id: string }[] };
  assert.equal(body.batches.length, 1);
  assert.equal(body.batches[0].id, 'batch-python-08');
});

test('GET /api/courses/[slug]/batches 404s with the same body for an unknown value', async () => {
  const res = await getBatches(get('/api/courses/nope/batches'), { params: Promise.resolve({ slug: 'nope' }) });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Course not found' });
});
