import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { createFakeDb } from './fake-db';
import {
  isSuccessStoryStoragePath,
  validateSuccessStoryStep,
  validateSuccessStorySubmit,
  type SuccessStorySubmitInput,
} from '../lib/success-story-validation';
import {
  __resetSuccessStoryStorageClient,
  __setSuccessStoryStorageClient,
  createSuccessStorySignedUpload,
} from '../lib/services/success-story-storage';
import {
  editSuccessStoryDetails,
  getPublicSuccessStory,
  listPublicSuccessStories,
  reviewSuccessStory,
  submitSuccessStory,
} from '../lib/services/success-story-service';
import { successStoryUploadRateLimitKey } from '../lib/rate-limit';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, '..', rel), 'utf8');

const PROFILE = 'profiles/11111111-1111-4111-8111-111111111111.jpg';
const EVIDENCE = 'evidence/22222222-2222-4222-8222-222222222222.pdf';

function validPayload(overrides: Partial<SuccessStorySubmitInput> = {}): SuccessStorySubmitInput {
  return {
    fullName: 'Test Student',
    email: 'test-student@example.com',
    profilePicturePath: PROFILE,
    country: 'Pakistan',
    city: 'Faisalabad',
    designation: 'Junior Developer',
    linkedinUrl: 'https://www.linkedin.com/in/test-student',
    courseTitle: 'Python Crash Course',
    batchNumber: 9,
    joinedAt: '2026-01-15',
    instructorName: 'Ahmad Hassan',
    skillsLearned: 'Python',
    experience: 'Great experience.',
    story: 'My story.',
    beforeJoining: 'Before.',
    challenges: 'Challenges.',
    howHelped: 'Helped a lot.',
    achievementsAfter: 'Got a job.',
    biggestAchievement: 'First job.',
    advice: 'Stay consistent.',
    githubUrl: 'https://github.com/test-student',
    videoUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
    consentPublication: true,
    consentMedia: true,
    consentAccuracy: true,
    consentContact: true,
    achievements: [
      {
        category: 'job',
        title: 'Junior Developer',
        organization: 'TechCorp',
        description: 'Full-time role.',
        achievedAt: '2026-09-01',
        evidence: [
          { kind: 'file', url: EVIDENCE, label: 'Offer letter', fileName: 'offer.pdf', mime: 'application/pdf', size: 5000 },
        ],
      },
    ],
    idempotencyKey: 'form-test-key-1',
    website: '',
    ...overrides,
  };
}

const STORED: Record<string, { name: string; size: number; mimetype: string }[]> = {
  profiles: [{ name: '11111111-1111-4111-8111-111111111111.jpg', size: 1200, mimetype: 'image/jpeg' }],
  evidence: [{ name: '22222222-2222-4222-8222-222222222222.pdf', size: 5000, mimetype: 'application/pdf' }],
  videos: [],
};

let signedUploadCalls: { path: string; options?: { upsert?: boolean } }[] = [];

function mockStorage(): SupabaseClient {
  const client = {
    storage: {
      from: (bucket: string) => ({
        list: async (dir?: string) => ({
          data: (STORED[dir ?? ''] ?? []).map((f) => ({
            name: f.name,
            metadata: { size: f.size, mimetype: f.mimetype },
          })),
          error: null,
        }),
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/${bucket}/${path}` },
        }),
        createSignedUploadUrl: async (path: string, options?: { upsert?: boolean }) => {
          signedUploadCalls.push({ path, options });
          return {
            data: { signedUrl: `https://example.supabase.co/upload/${bucket}/${path}?token=x`, token: 'x', path },
            error: null,
          };
        },
        createSignedUrl: async (path: string) => ({
          data: { signedUrl: `https://example.supabase.co/sign/${bucket}/${path}?token=x` },
          error: null,
        }),
        remove: async () => ({ data: [], error: null }),
      }),
    },
  };
  return client as unknown as SupabaseClient;
}

const JPEG_HEAD = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x66, 0x61, 0x6b, 0x65]);
const PDF_HEAD = new TextEncoder().encode('%PDF-1.4 fake pdf');
let originalFetch: typeof fetch;

test.beforeEach(() => {
  signedUploadCalls = [];
  __setDbClient(createFakeDb().asClient());
  __setSuccessStoryStorageClient(mockStorage());
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) =>
    new Response(new URL(url).pathname.endsWith('.pdf') ? PDF_HEAD : JPEG_HEAD)) as typeof fetch;
});

test.afterEach(() => {
  __resetDbClient();
  __resetSuccessStoryStorageClient();
  globalThis.fetch = originalFetch;
});

// ---------------------------------------------------------------------------
// Shareable route + form sections
// ---------------------------------------------------------------------------

test('form: /success-story-form renders the shared form; old submit route still works', () => {
  const page = read('app/success-story-form/page.tsx');
  assert.ok(page.includes("from '../success-stories/submit/success-story-form'"));
  assert.ok(page.includes('<SuccessStoryForm />'));
  assert.ok(read('app/success-stories/submit/page.tsx').includes('<SuccessStoryForm />'));
  // Public CTAs point at the permanent shareable URL.
  assert.ok(read('app/success-stories/page.tsx').includes('href="/success-story-form"'));
  assert.ok(!read('app/success-stories/page.tsx').includes('/success-stories/submit'));
});

test('form: all seven steps and spec fields are present, with no em dash in copy', () => {
  const form = read('app/success-stories/submit/success-story-form.tsx');
  for (const needle of [
    'Personal Information',
    'Learning Experience',
    'Success Story',
    'Achievements',
    'Profiles',
    'Video Testimonial',
    'Permissions & Review',
    'Full Name',
    'Email Address',
    'Profile Picture',
    'Country',
    'City',
    'Current Designation',
    'LinkedIn Profile URL',
    'Course',
    'Batch Number',
    'When Did You Join?',
    'Instructor',
    'Skills Learned',
    'Learning Experience',
    'Before Joining CodeBettle',
    'Challenges You Faced',
    'How CodeBettle Helped',
    'Achievements After Joining',
    'Biggest Achievement',
    'Advice for Other Learners',
    'Achievement Type',
    'Organization',
    'Supporting Evidence',
    'GitHub',
    'Instagram',
    'YouTube',
    'Personal Portfolio',
    'LabLab.ai',
    'LeetCode',
    'HackerRank',
    'Other Profile',
    'Add your video testimonial *',
    'YouTube Video Link',
    'Video Description',
    'Publication Permission',
    'Media Usage Permission',
    'Information Accuracy',
    'Contact Permission',
    'Your Success Story Has Been Submitted!',
    'Pending Review',
  ]) {
    assert.ok(form.includes(needle), `form is missing: ${needle}`);
  }
  assert.ok(!form.includes('\u2014'), 'no em dash in form copy');
  assert.ok(!read('app/success-story-form/page.tsx').includes('\u2014'), 'no em dash in page copy');
});

test('form: honeypot field is hidden, untabbable and sent with submit + uploads', () => {
  const form = read('app/success-stories/submit/success-story-form.tsx');
  assert.ok(form.includes('name="website"'));
  assert.ok(form.includes('tabIndex={-1}'));
  assert.ok(form.includes('aria-hidden="true"'));
  assert.ok(form.includes('website: honeypot'));
  const submitRoute = read('app/api/success-stories/route.ts');
  assert.ok(submitRoute.includes('honeypot'), 'submit route drops honeypot submissions');
  const uploadRoute = read('app/api/success-stories/upload-url/route.ts');
  assert.ok(uploadRoute.includes('v.website'), 'upload route checks the honeypot');
});

test('admin: Forms section links to the public form and the submissions queue', () => {
  const forms = read('app/admin/forms/forms-client.tsx');
  assert.ok(forms.includes('/success-story-form'));
  assert.ok(forms.includes("adminUrl('/success-stories')"));
});

// ---------------------------------------------------------------------------
// Validation: honeypot + strict storage paths (audit M3)
// ---------------------------------------------------------------------------

test('validation: a filled honeypot is rejected; an empty one passes', () => {
  assert.deepEqual(validateSuccessStorySubmit(validPayload()), []);
  const errors = validateSuccessStorySubmit(validPayload({ website: 'https://spam.example' }));
  assert.ok(errors.length > 0);
});

test('validation: video testimonial is compulsory (upload or YouTube link)', () => {
  const missing = validateSuccessStorySubmit(validPayload({ videoPath: null, videoUrl: null }));
  assert.ok(missing.some((e) => /Video testimonial is required/.test(e)));
  assert.ok(validateSuccessStoryStep(6, validPayload({ videoPath: null, videoUrl: null })).some((e) => /Video testimonial is required/.test(e)));
  assert.deepEqual(validateSuccessStorySubmit(validPayload({ videoPath: null, videoUrl: 'https://youtu.be/abcdefghijk' })), []);
  assert.deepEqual(validateSuccessStorySubmit(validPayload({ videoPath: 'videos/33333333-3333-4333-8333-333333333333.mp4', videoUrl: null })), []);
  const form = read('app/success-stories/submit/success-story-form.tsx');
  assert.ok(!form.includes('Would you like to add a video testimonial?'));
  assert.ok(!form.includes('Show your story on camera (optional)'));
});

test('validation: only minted UUID storage paths are accepted per kind', () => {
  assert.equal(isSuccessStoryStoragePath('profile', PROFILE), true);
  assert.equal(isSuccessStoryStoragePath('evidence', EVIDENCE), true);
  assert.equal(isSuccessStoryStoragePath('video', 'videos/33333333-3333-4333-8333-333333333333.mp4'), true);
  // Guessed names, traversal, nesting, wrong prefix and script types fail.
  assert.equal(isSuccessStoryStoragePath('profile', 'profiles/test-photo.jpg'), false);
  assert.equal(isSuccessStoryStoragePath('profile', 'profiles/../evidence/x.pdf'), false);
  assert.equal(isSuccessStoryStoragePath('profile', 'profiles/a/b.jpg'), false);
  assert.equal(isSuccessStoryStoragePath('profile', EVIDENCE), false);
  assert.equal(isSuccessStoryStoragePath('evidence', 'evidence/22222222-2222-4222-8222-222222222222.html'), false);
  assert.equal(isSuccessStoryStoragePath('video', 'videos/33333333-3333-4333-8333-333333333333.exe'), false);
  assert.equal(isSuccessStoryStoragePath('profile', null), false);

  const bad = validateSuccessStorySubmit(validPayload({ profilePicturePath: 'profiles/guessed.jpg' }));
  assert.ok(bad.some((e) => /Profile picture/.test(e)));
});

// ---------------------------------------------------------------------------
// Upload minting restrictions (audit M3)
// ---------------------------------------------------------------------------

test('storage: signed upload is create-only (upsert false) on a fresh UUID path', async () => {
  const signed = await createSuccessStorySignedUpload('profile', 'image/jpeg', 1200, mockStorage());
  assert.match(signed.path, /^profiles\/[0-9a-f-]{36}\.jpg$/);
  assert.equal(signedUploadCalls.length, 1);
  assert.deepEqual(signedUploadCalls[0].options, { upsert: false });
});

test('storage: wrong MIME, oversize and non-integer sizes are rejected before minting', async () => {
  await assert.rejects(() => createSuccessStorySignedUpload('profile', 'text/html', 100, mockStorage()));
  await assert.rejects(() => createSuccessStorySignedUpload('profile', 'image/jpeg', 6 * 1024 * 1024, mockStorage()));
  await assert.rejects(() => createSuccessStorySignedUpload('video', 'video/mp4', 101 * 1024 * 1024, mockStorage()));
  await assert.rejects(() => createSuccessStorySignedUpload('evidence', 'application/pdf', 1.5, mockStorage()));
  await assert.rejects(() => createSuccessStorySignedUpload('evidence', 'application/pdf', 0, mockStorage()));
  assert.equal(signedUploadCalls.length, 0, 'nothing was minted');
});

test('upload route: per-kind rate limits are keyed by kind and IP', () => {
  assert.notEqual(successStoryUploadRateLimitKey('1.2.3.4', 'profile'), successStoryUploadRateLimitKey('1.2.3.4', 'video'));
  const route = read('app/api/success-stories/upload-url/route.ts');
  assert.ok(route.includes('UPLOAD_LIMITS'));
  assert.ok(route.includes('profile: 6'));
  assert.ok(route.includes('video: 4'));
  assert.ok(route.includes('evidence: 20'));
});

// ---------------------------------------------------------------------------
// Full flow: pending -> edit -> approve -> publish; email never public
// ---------------------------------------------------------------------------

test('flow: submission lands pending, admin edits, approves and it publishes without email', async () => {
  const created = await submitSuccessStory(validPayload(), null);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.submission.status, 'pending');
  // Pending stories are not public.
  assert.equal(await getPublicSuccessStory(created.submission.id), null);
  assert.equal((await listPublicSuccessStories()).length, 0);

  const edited = await editSuccessStoryDetails(created.submission.id, { story: 'Edited by admin.' });
  assert.equal(edited?.story, 'Edited by admin.');

  const reviewed = await reviewSuccessStory(created.submission.id, {
    status: 'approved',
    featured: true,
    reviewedBy: 'admin-1',
  });
  assert.equal(reviewed?.status, 'approved');
  assert.equal(reviewed?.featured, true);

  const pub = await getPublicSuccessStory(created.submission.id);
  assert.ok(pub);
  assert.equal(pub?.story, 'Edited by admin.');
  assert.ok(!('email' in (pub as object)), 'email must never be in the public serializer');
  assert.ok(!JSON.stringify(pub).includes('test-student@example.com'), 'email value must not leak');
  assert.ok(!JSON.stringify(pub).includes(EVIDENCE), 'private evidence path must not leak');
});

test('flow: a rejected submission never publishes', async () => {
  const created = await submitSuccessStory(validPayload(), null);
  assert.equal(created.ok, true);
  if (!created.ok) return;
  await reviewSuccessStory(created.submission.id, { status: 'rejected', reviewedBy: 'admin-1' });
  assert.equal(await getPublicSuccessStory(created.submission.id), null);
  assert.equal((await listPublicSuccessStories()).length, 0);
});
