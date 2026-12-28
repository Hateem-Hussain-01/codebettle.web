import test from 'node:test';
import assert from 'node:assert/strict';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { createFakeDb, type FakeDb } from './fake-db';
import {
  TEAM_FORM_NAME,
  TEAM_FORM_SCHEMA,
  TEAM_FORM_SLUG,
  TEAM_FORM_TYPE,
} from '../lib/team-form';
import { validateFormSchema } from '../lib/services/form-schema';
import {
  createFormService,
  deleteFormSubmissionService,
  markFormSubmissionReviewedService,
  submitFormService,
} from '../lib/services/form-service';
import { listEnabledTeamMembers } from '../lib/db/team-members';
import { getInstructors } from '../lib/db/users';
import { getFormSubmissionById, listFormSubmissions } from '../lib/db/forms';
import type { SessionUser } from '../lib/services/auth-service';

/**
 * Team member form (/team-form): canonical schema fields, public
 * submit through the generic forms pipeline, honeypot drop, and
 * admin per-submission delete.
 */

const D = (s: string) => new Date(s);
const ADMIN: SessionUser = { id: 'admin-1', name: 'Admin', email: 'admin@codebettle.com', role: 'admin' };
const STUDENT: SessionUser = { id: 'stu-1', name: 'Ali', email: 'ali@example.com', role: 'student' };

const VALID_DATA = {
  fullName: 'Test Member',
  roleType: 'Trainer',
  roleTitle: 'Python Instructor',
  courseToTeach: 'Python Crash Course',
  teachingExperience: '2 years teaching Python online',
  email: 'member@example.com',
  phone: '+92 300 1234567',
  linkedinUrl: 'https://www.linkedin.com/in/test-member',
  city: 'Faisalabad',
  education: 'BS Computer Science',
  shortBio: 'I teach Python at CodeBettle.',
  skills: 'Python, Django',
  experience: '3 years teaching',
  otherProfileLinks: 'https://github.com/test-member',
};

let fake: FakeDb;

test.beforeEach(() => {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
  fake.seed('User', [
    { id: 'admin-1', name: 'Admin', email: 'admin@codebettle.com', passwordHash: '$2b$12$hash', role: 'admin', isAdmin: true, status: 'active', joinedAt: D('2024-01-01') },
    { id: 'stu-1', name: 'Ali', email: 'ali@example.com', passwordHash: '$2b$12$hash', role: 'student', status: 'active', joinedAt: D('2024-01-02') },
  ]);
});

test.afterEach(() => {
  __resetDbClient();
});

async function createTeamForm() {
  const result = await createFormService(ADMIN, {
    name: TEAM_FORM_NAME,
    slug: TEAM_FORM_SLUG,
    type: TEAM_FORM_TYPE,
    schema: TEAM_FORM_SCHEMA,
    status: 'published',
  });
  assert.ok(!('error' in result), JSON.stringify(result));
  return result.form;
}

test('team form schema asks for every field Hateem listed and validates', () => {
  assert.deepEqual(validateFormSchema(TEAM_FORM_SCHEMA, { requireFields: true }), { ok: true });
  const ids = TEAM_FORM_SCHEMA.fields.map((f) => f.id);
  assert.deepEqual(ids, [
    'fullName',
    'roleType',
    'roleTitle',
    'courseToTeach',
    'teachingExperience',
    'email',
    'phone',
    'linkedinUrl',
    'city',
    'education',
    'shortBio',
    'skills',
    'experience',
    'otherProfileLinks',
    'photo',
  ]);
  const photo = TEAM_FORM_SCHEMA.fields.find((f) => f.id === 'photo');
  assert.equal(photo?.type, 'file');
  assert.equal(photo?.uploadVariant, 'picture');
});

test('public submit stores the submission; honeypot submissions are silently dropped', async () => {
  const form = await createTeamForm();

  const ok = await submitFormService(TEAM_FORM_SLUG, { ...VALID_DATA, website: '' });
  assert.equal(ok.ok, true);
  const stored = await listFormSubmissions(form.id, {});
  assert.equal(stored.total, 1);
  assert.equal(stored.items[0].data.fullName, 'Test Member');
  assert.equal('website' in stored.items[0].data, false);

  // A team member (not trainer) submits without the trainer fields.
  const { courseToTeach: _c, teachingExperience: _t, ...memberData } = VALID_DATA;
  const member = await submitFormService(TEAM_FORM_SLUG, {
    ...memberData,
    roleType: 'Team Member',
    website: '',
  });
  assert.equal(member.ok, true, JSON.stringify(member));
  const afterMember = await listFormSubmissions(form.id, {});
  assert.equal(afterMember.total, 2);

  const bot = await submitFormService(TEAM_FORM_SLUG, {
    ...VALID_DATA,
    website: 'https://spam.example',
  });
  assert.equal(bot.ok, true);
  const after = await listFormSubmissions(form.id, {});
  assert.equal(after.total, 2);
});

test('admin can delete one submission; students cannot; wrong form 404s', async () => {
  const form = await createTeamForm();
  const ok = await submitFormService(TEAM_FORM_SLUG, VALID_DATA);
  assert.equal(ok.ok, true);
  if (!ok.ok) return;

  const denied = await deleteFormSubmissionService(STUDENT, form.id, ok.submissionId);
  assert.ok('error' in denied && denied.status === 403);

  const wrongForm = await deleteFormSubmissionService(ADMIN, 'no-such-form', ok.submissionId);
  assert.ok('error' in wrongForm && wrongForm.status === 404);
  assert.ok(await getFormSubmissionById(ok.submissionId));

  const deleted = await deleteFormSubmissionService(ADMIN, form.id, ok.submissionId);
  assert.deepEqual(deleted, { deleted: true });
  assert.equal(await getFormSubmissionById(ok.submissionId), null);

  const again = await deleteFormSubmissionService(ADMIN, form.id, ok.submissionId);
  assert.ok('error' in again && again.status === 404);
});

test('marking a team submission reviewed publishes the About card and instructor', async () => {
  const form = await createTeamForm();
  const ok = await submitFormService(TEAM_FORM_SLUG, VALID_DATA);
  assert.equal(ok.ok, true);
  if (!ok.ok) return;

  // Nothing public before review.
  assert.equal((await listEnabledTeamMembers()).length, 0);

  const reviewed = await markFormSubmissionReviewedService(
    ADMIN,
    form.id,
    ok.submissionId,
    true,
  );
  assert.ok(!('error' in reviewed), JSON.stringify(reviewed));
  if ('error' in reviewed) return;
  assert.equal(reviewed.submission.reviewed, true);
  assert.equal(reviewed.published?.fullName, 'Test Member');
  assert.ok(reviewed.published?.instructorId);

  const cards = await listEnabledTeamMembers();
  assert.equal(cards.length, 1);
  assert.equal(cards[0].fullName, 'Test Member');
  assert.equal(cards[0].designation, 'Python Instructor');
  assert.equal(cards[0].level, 'trainer');
  assert.equal(cards[0].bio, 'I teach Python at CodeBettle.');
  assert.equal(cards[0].linkedinUrl, 'https://www.linkedin.com/in/test-member');
  assert.equal(cards[0].githubUrl, 'https://github.com/test-member');

  const instructors = await getInstructors();
  const instructor = instructors.find((u) => u.email === 'member@example.com');
  assert.ok(instructor);
  assert.equal(instructor.id, reviewed.published?.instructorId);

  // Re-reviewing is idempotent: no duplicate card or account.
  const again = await markFormSubmissionReviewedService(
    ADMIN,
    form.id,
    ok.submissionId,
    true,
  );
  assert.ok(!('error' in again), JSON.stringify(again));
  assert.equal((await listEnabledTeamMembers()).length, 1);
  assert.equal(
    (await getInstructors()).filter((u) => u.email === 'member@example.com').length,
    1,
  );
});
