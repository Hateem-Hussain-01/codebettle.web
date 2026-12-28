/**
 * Publish a reviewed Team Member Form submission (Hateem, 29 Dec 2026).
 *
 * Marking a team-form submission "reviewed" in Admin > Forms is the
 * approval step: the person appears on the public About page team
 * section with their submitted photo, bio and links, and a Trainer
 * also gets an instructor account (same email, unusable random
 * password - they sign in with Google or a password reset).
 *
 * Idempotent: re-reviewing updates the existing card instead of
 * duplicating it. An existing card keeps its admin-set designation
 * and level (Hateem's corrected titles win over the form text);
 * photo/bio/links from the submission fill in or refresh, and the
 * card is enabled. Email and phone are never published.
 */
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  createTeamMember,
  listTeamMembers,
  updateTeamMember,
} from '../db/team-members';
import { createUser, getUserByEmail, updateUser } from '../db/users';
import { isFileReference } from '../form-uploads';
import {
  APPLICATION_FILES_BUCKET,
  getApplicationStorageClient,
} from './application-storage';
import { uploadTeamMemberPhotoImage } from './course-image-storage';
import type { TeamMember } from '../db/types';

export interface PublishedTeamSubmission {
  teamMemberId: string;
  fullName: string;
  /** Instructor user id when the submission is a Trainer, else null. */
  instructorId: string | null;
}

function text(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === 'string' ? value.trim() : '';
}

function firstUrlMatching(value: string, pattern: RegExp): string | undefined {
  const urls = value.match(/https?:\/\/[^\s,)]+/gi) ?? [];
  return urls.find((u) => pattern.test(u));
}

/** Pure mapping from submission data to the public card fields. */
export function teamCardFieldsFromSubmission(data: Record<string, unknown>) {
  const otherLinks = text(data, 'otherProfileLinks');
  const githubUrl = firstUrlMatching(otherLinks, /github\.com/i);
  const websiteUrl = (otherLinks.match(/https?:\/\/[^\s,)]+/gi) ?? []).find(
    (u) => !/github\.com|linkedin\.com|drive\.google\.com/i.test(u),
  );
  const linkedinRaw = text(data, 'linkedinUrl');
  return {
    fullName: text(data, 'fullName'),
    roleType: text(data, 'roleType'),
    designation: text(data, 'roleTitle'),
    bio: text(data, 'shortBio') || undefined,
    linkedinUrl: /^https?:\/\//i.test(linkedinRaw) ? linkedinRaw : undefined,
    githubUrl,
    websiteUrl,
    email: text(data, 'email').toLowerCase(),
    phone: text(data, 'phone') || undefined,
    skills: text(data, 'skills')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20),
  };
}

/**
 * Copy the submitted photo from the private form bucket to the
 * public team bucket. Returns the public URL, or undefined when the
 * submission has no usable photo (the card falls back to initials).
 */
async function publishPhoto(
  data: Record<string, unknown>,
): Promise<string | undefined> {
  const photo = data.photo;
  if (!isFileReference(photo)) return undefined;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.mime)) {
    return undefined;
  }
  const storage = getApplicationStorageClient();
  const { data: blob, error } = await storage.storage
    .from(APPLICATION_FILES_BUCKET)
    .download(photo.url);
  if (error || !blob) {
    throw new Error(
      `Could not read the submitted photo: ${error?.message ?? 'unknown error'}`,
    );
  }
  const bytes = Buffer.from(await blob.arrayBuffer());
  const uploaded = await uploadTeamMemberPhotoImage({
    name: photo.name,
    type: photo.mime,
    size: bytes.byteLength,
    arrayBuffer: bytes,
  });
  return uploaded.url;
}

function samePerson(member: TeamMember, fullName: string, linkedinUrl?: string) {
  if (member.fullName.trim().toLowerCase() === fullName.toLowerCase()) return true;
  if (linkedinUrl && member.linkedinUrl) {
    const clean = (u: string) => u.split('?')[0].replace(/\/$/, '').toLowerCase();
    return clean(member.linkedinUrl) === clean(linkedinUrl);
  }
  return false;
}

/** Trainer submissions also become instructor accounts. */
async function ensureInstructor(
  fields: ReturnType<typeof teamCardFieldsFromSubmission>,
  photoUrl: string | undefined,
): Promise<string | null> {
  if (fields.roleType !== 'Trainer' || !fields.email) return null;
  const existing = await getUserByEmail(fields.email);
  if (existing) {
    const updated = await updateUser(existing.id, {
      isTeacher: true,
      // Never demote an admin; a student account becomes instructor.
      role: existing.role === 'admin' ? undefined : 'instructor',
      phone: existing.phone ?? fields.phone,
      bio: existing.bio ?? fields.bio,
      avatar: photoUrl ?? existing.avatar,
      expertise: fields.skills.length ? fields.skills : existing.expertise,
      socialLinks: {
        ...existing.socialLinks,
        ...(fields.linkedinUrl ? { linkedin: fields.linkedinUrl } : {}),
        ...(fields.githubUrl ? { github: fields.githubUrl } : {}),
        ...(fields.websiteUrl ? { website: fields.websiteUrl } : {}),
      },
    });
    return updated?.id ?? existing.id;
  }
  const created = await createUser({
    name: fields.fullName,
    email: fields.email,
    // Unusable password nobody knows (same pattern as user import);
    // the instructor signs in with Google or a password reset.
    passwordHash: bcrypt.hashSync(randomBytes(32).toString('hex'), 12),
    role: 'instructor',
    isTeacher: true,
    phone: fields.phone,
    avatar: photoUrl,
  });
  await updateUser(created.id, {
    bio: fields.bio,
    expertise: fields.skills,
    socialLinks: {
      ...(fields.linkedinUrl ? { linkedin: fields.linkedinUrl } : {}),
      ...(fields.githubUrl ? { github: fields.githubUrl } : {}),
      ...(fields.websiteUrl ? { website: fields.websiteUrl } : {}),
    },
  });
  return created.id;
}

export async function publishTeamFormSubmission(
  data: Record<string, unknown>,
): Promise<PublishedTeamSubmission> {
  const fields = teamCardFieldsFromSubmission(data);
  if (!fields.fullName) throw new Error('Submission has no full name');
  const members = await listTeamMembers();
  const existing = members.find((m) =>
    samePerson(m, fields.fullName, fields.linkedinUrl),
  );
  // The submitted photo wins over whatever the card already shows
  // (Hateem, 29 Dec 2026: Zohad's form photo must replace the suit
  // image on About). No submitted photo keeps the existing one.
  const photoUrl = (await publishPhoto(data)) ?? existing?.photoUrl;
  let member: TeamMember;
  if (existing) {
    const updated = await updateTeamMember(existing.id, {
      photoUrl: photoUrl ?? existing.photoUrl ?? null,
      bio: fields.bio ?? existing.bio ?? null,
      linkedinUrl: fields.linkedinUrl ?? existing.linkedinUrl ?? null,
      githubUrl: fields.githubUrl ?? existing.githubUrl ?? null,
      websiteUrl: fields.websiteUrl ?? existing.websiteUrl ?? null,
      enabled: true,
    });
    if (!updated) throw new Error('Could not update the team member card');
    member = updated;
  } else {
    member = await createTeamMember({
      fullName: fields.fullName,
      designation: fields.designation || 'Team Member',
      bio: fields.bio ?? null,
      photoUrl: photoUrl ?? null,
      linkedinUrl: fields.linkedinUrl ?? null,
      githubUrl: fields.githubUrl ?? null,
      websiteUrl: fields.websiteUrl ?? null,
      level: fields.roleType === 'Trainer' ? 'trainer' : 'department',
      enabled: true,
    });
  }
  const instructorId = await ensureInstructor(fields, photoUrl);
  return { teamMemberId: member.id, fullName: member.fullName, instructorId };
}
