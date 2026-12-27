/**
 * Course-image storage (Phase 4, Module 2) - Supabase Storage, server-side only.
 *
 * Same pattern as lib/services/avatar-storage.ts (`avatars`) and
 * lib/services/blog-storage.ts (`blog-pdfs`): the service-role key
 * (server-only) builds the client; a missing key throws naming the env
 * var, and the upload route maps that to HTTP 503.
 *
 * One deliberate difference from blog-pdfs / quiz-pdfs: the
 * `course-images` bucket must be PUBLIC, like `avatars`. Course
 * thumbnails render in plain <img> tags on the public catalogue, course
 * pages and portals, which cannot mint signed URLs, so the stored URL
 * has to be directly loadable. A course thumbnail is public by nature;
 * nothing sensitive is stored here.
 *
 * NO live upload happens here or in tests: the key is not available on
 * this VM. Tests pass a mock client instead of calling the getter.
 * Live setup: run create-course-images-bucket.py at the repo root
 * (Storage -> New bucket, `course-images`, PUBLIC) and set
 * SUPABASE_SERVICE_ROLE_KEY in .env.local / Vercel env vars.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { ALLOWED_COURSE_IMAGE_TYPES, MAX_COURSE_IMAGE_BYTES } from '../thumbnail';
import {
  isValidStorageKeySegment,
  readUploadedBytes,
  validateUploadedBytes,
} from './file-validation';

/**
 * Shared image validation (UPLOAD-01): declared MIME allowlist + size
 * + magic bytes, so a renamed file can never be stored as an image.
 * Returns the verified bytes for the upload. Throws the endpoint's
 * own error wording on failure.
 */
async function validateAndReadImage(
  file: CourseImageFile,
  allowedTypes: readonly string[],
  maxBytes: number,
  typeError: string,
  sizeError: string,
): Promise<Buffer> {
  const body = await readUploadedBytes(file);
  const problem = validateUploadedBytes(
    file.type,
    file.size,
    body,
    allowedTypes,
    maxBytes,
    typeError,
    sizeError,
  );
  if (problem) throw new Error(problem);
  return body;
}

export const COURSE_IMAGE_BUCKET = 'course-images';
export { ALLOWED_COURSE_IMAGE_TYPES, MAX_COURSE_IMAGE_BYTES };

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface CourseImageFile {
  name: string;
  type: string;
  size: number;
  /** Raw bytes, or a function returning them (like File.arrayBuffer). */
  arrayBuffer: ArrayBuffer | Buffer | (() => Promise<ArrayBuffer>);
}

/** Build the service-role storage client. Throws naming the missing env var. */
export function getCourseImageStorageClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  if (!url) {
    throw new Error('Supabase URL is not set (expected NEXT_PUBLIC_SUPABASE_URL)');
  }
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set - course image uploads need the Supabase service-role key (server-only env var)',
    );
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Upload a course thumbnail to `course-images/courses/<courseId>/<uuid>.<ext>`.
 * `courseId` is 'pending' for the create-form flow (no course exists yet);
 * the public URL stays valid once the course is created.
 * Returns the public URL and the storage path. The URL is what gets saved
 * to Course.thumbnail; the path is what deleteCourseImage needs.
 * Validation runs before the client is built, so a bad file is a 400
 * even when the service-role key is missing.
 */
export async function uploadCourseImage(
  courseId: string,
  file: CourseImageFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  // NEW-9: the course id becomes a storage-key segment - reject
  // anything but letters/digits/`_`/`-` so a caller cannot scatter
  // objects under unexpected prefixes.
  if (!isValidStorageKeySegment(courseId)) {
    throw new Error('Course id contains characters that are not allowed');
  }
  const body = await validateAndReadImage(
    file,
    ALLOWED_COURSE_IMAGE_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG, WebP or GIF images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `courses/${courseId}/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Course image upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

/** Delete a previously uploaded course image by its storage path (e.g. `courses/<id>/<uuid>.jpg`). */
export async function deleteCourseImage(path: string, client?: SupabaseClient): Promise<void> {
  const storage = client ?? getCourseImageStorageClient();
  const { error } = await storage.storage.from(COURSE_IMAGE_BUCKET).remove([path]);
  if (error) {
    throw new Error(`Course image delete failed: ${error.message}`);
  }
}

/**
 * Storage path for a thumbnail URL that lives in the `course-images`
 * bucket (e.g. `courses/<id>/<uuid>.jpg`), or null for anything else
 * (Unsplash / external / relative URLs are never storage paths, so they
 * are never deleted). The path must live under `courses/` - anything
 * else in the bucket is not a course thumbnail.
 */
export function courseImagePathFromUrl(url: string): string | null {
  const marker = `/${COURSE_IMAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = decodeURIComponent(url.slice(idx + marker.length).split(/[?#]/)[0]);
  if (!path.startsWith('courses/') || path === 'courses/') return null;
  return path;
}

// ---------------------------------------------------------------------------
// Form cover images (Forms Builder GHL upgrade, Worker B).
// ---------------------------------------------------------------------------
//
// Same bucket, same rules as course thumbnails - NO new bucket: a form
// cover is public by nature (it renders in an <img> on the public form
// page), the `course-images` bucket already exists and is public, and
// the file-type / 5 MB limits are identical. Covers live under a
// separate `forms/<formId>/` prefix so they can never be mistaken for
// (or deleted as) a course thumbnail, and vice versa.

export type FormCoverFile = CourseImageFile;

/**
 * Upload a form cover image to `course-images/forms/<formId>/<uuid>.<ext>`.
 * Returns the public URL and the storage path. The URL is what gets
 * saved to `schema.coverImageUrl`; the path is what
 * deleteFormCoverImage needs. Validation runs before the client is
 * built, so a bad file is a 400 even when the service-role key is
 * missing. No database write happens here - the caller saves the URL
 * into the form schema (the builder saves it with the rest of the
 * form; an upload that is never saved leaves an orphaned file, which
 * is harmless - it is unreferenced and publicly unreachable without
 * its UUID URL).
 */
export async function uploadFormCoverImage(
  formId: string,
  file: FormCoverFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  // NEW-9: the form id becomes a storage-key segment - see uploadCourseImage.
  if (!isValidStorageKeySegment(formId)) {
    throw new Error('Form id contains characters that are not allowed');
  }
  const body = await validateAndReadImage(
    file,
    ALLOWED_COURSE_IMAGE_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG, WebP or GIF images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `forms/${formId}/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Form cover upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

/** Delete a previously uploaded form cover by its storage path (e.g. `forms/<id>/<uuid>.jpg`). */
export async function deleteFormCoverImage(path: string, client?: SupabaseClient): Promise<void> {
  const storage = client ?? getCourseImageStorageClient();
  const { error } = await storage.storage.from(COURSE_IMAGE_BUCKET).remove([path]);
  if (error) {
    throw new Error(`Form cover delete failed: ${error.message}`);
  }
}

/**
 * Storage path for a cover URL that lives in the `course-images`
 * bucket (e.g. `forms/<id>/<uuid>.jpg`), or null for anything else.
 * The path must live under `forms/` - a course thumbnail or an
 * external URL is never a form cover.
 */
export function formCoverImagePathFromUrl(url: string): string | null {
  const marker = `/${COURSE_IMAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = decodeURIComponent(url.slice(idx + marker.length).split(/[?#]/)[0]);
  if (!path.startsWith('forms/') || path === 'forms/') return null;
  return path;
}

// ---------------------------------------------------------------------------
// CEO photo (Success Stories page, admin Settings > Success Stories).
// ---------------------------------------------------------------------------
//
// Same bucket, same rules as course thumbnails and form covers - NO new
// bucket: the CEO photo is public by nature (it renders in an <img> on
// the public Success Stories page), the `course-images` bucket already
// exists and is public, and the 5 MB limit is identical. Two deliberate
// differences from thumbnails: GIF is NOT allowed here (JPG/PNG/WebP
// only, per the brief), and photos live under a separate `team/ceo/`
// prefix so they can never be mistaken for a course thumbnail or a form
// cover, and vice versa.
//
// The photo is uploaded first (POST /api/admin/settings/ceo-photo)
// and the returned public URL is then saved as the `ceoPhotoUrl`
// setting - the public page reads it from settings, so changing the
// photo needs no code deploy. An upload that is never saved leaves an
// orphaned file, which is harmless (unreferenced, publicly unreachable
// without its UUID URL).

export const CEO_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type CeoPhotoFile = CourseImageFile;

/**
 * Upload a CEO photo to `course-images/team/ceo/<uuid>.<ext>`.
 * Returns the public URL and the storage path. The URL is what gets
 * saved to the `ceoPhotoUrl` setting; the path is what
 * deleteCeoPhotoImage needs. Validation (JPG/PNG/WebP only, 5 MB max)
 * runs before the client is built, so a bad file is a 400 even when
 * the service-role key is missing. No database write happens here.
 */
export async function uploadCeoPhotoImage(
  file: CeoPhotoFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  const body = await validateAndReadImage(
    file,
    CEO_PHOTO_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG or WebP images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `team/ceo/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`CEO photo upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

/** Delete a previously uploaded CEO photo by its storage path (e.g. `team/ceo/<uuid>.jpg`). */
export async function deleteCeoPhotoImage(path: string, client?: SupabaseClient): Promise<void> {
  const storage = client ?? getCourseImageStorageClient();
  const { error } = await storage.storage.from(COURSE_IMAGE_BUCKET).remove([path]);
  if (error) {
    throw new Error(`CEO photo delete failed: ${error.message}`);
  }
}

/**
 * Storage path for a CEO photo URL that lives in the `course-images`
 * bucket (e.g. `team/ceo/<uuid>.jpg`), or null for anything else.
 * The path must live under `team/ceo/` - a course thumbnail, a form
 * cover, or an external URL is never a CEO photo.
 */
export function ceoPhotoImagePathFromUrl(url: string): string | null {
  const marker = `/${COURSE_IMAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = decodeURIComponent(url.slice(idx + marker.length).split(/[?#]/)[0]);
  if (!path.startsWith('team/ceo/') || path === 'team/ceo/') return null;
  return path;
}

// ---------------------------------------------------------------------------
// Team member photos + student review photos + navbar logo (PR #32).
// ---------------------------------------------------------------------------
//
// Same bucket, same rules as the CEO photo - NO new bucket: all three
// are public by nature (they render in plain <img> tags on public
// pages), the `course-images` bucket already exists and is public, and
// the 5 MB limit is identical (the navbar logo is 2 MB - a logo is
// small by nature). Each lives under its own prefix so a photo can
// never be mistaken for another kind, and vice versa:
// - team member photos: `team/members/<uuid>.<ext>`
// - review photos: `reviews/<uuid>.<ext>`
// - navbar logos: `brand/<uuid>.<ext>`

export const TEAM_MEMBER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TeamMemberPhotoFile = CourseImageFile;

export async function uploadTeamMemberPhotoImage(
  file: TeamMemberPhotoFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  const body = await validateAndReadImage(
    file,
    TEAM_MEMBER_PHOTO_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG or WebP images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `team/members/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Team member photo upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

export function teamMemberPhotoPathFromUrl(url: string): string | null {
  const marker = `/${COURSE_IMAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = decodeURIComponent(url.slice(idx + marker.length).split(/[?#]/)[0]);
  if (!path.startsWith('team/members/') || path === 'team/members/') return null;
  return path;
}

/** Delete a previously uploaded team member photo by its storage path (e.g. `team/members/<uuid>.jpg`). */
export async function deleteTeamMemberPhotoImage(path: string, client?: SupabaseClient): Promise<void> {
  const storage = client ?? getCourseImageStorageClient();
  const { error } = await storage.storage.from(COURSE_IMAGE_BUCKET).remove([path]);
  if (error) {
    throw new Error(`Team member photo delete failed: ${error.message}`);
  }
}

export const STUDENT_REVIEW_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type StudentReviewPhotoFile = CourseImageFile;

export async function uploadStudentReviewPhotoImage(
  file: StudentReviewPhotoFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  const body = await validateAndReadImage(
    file,
    STUDENT_REVIEW_PHOTO_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG or WebP images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `reviews/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Student review photo upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

export function studentReviewPhotoPathFromUrl(url: string): string | null {
  const marker = `/${COURSE_IMAGE_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = decodeURIComponent(url.slice(idx + marker.length).split(/[?#]/)[0]);
  if (!path.startsWith('reviews/') || path === 'reviews/') return null;
  return path;
}

/** Delete a previously uploaded student review photo by its storage path (e.g. `reviews/<uuid>.jpg`). */
export async function deleteStudentReviewPhotoImage(path: string, client?: SupabaseClient): Promise<void> {
  const storage = client ?? getCourseImageStorageClient();
  const { error } = await storage.storage.from(COURSE_IMAGE_BUCKET).remove([path]);
  if (error) {
    throw new Error(`Student review photo delete failed: ${error.message}`);
  }
}

/** Navbar logo: JPG/PNG/WebP only, 2 MB max (a logo is small by nature). */
export const MAX_NAVBAR_LOGO_BYTES = 2 * 1024 * 1024;
export const NAVBAR_LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type NavbarLogoFile = CourseImageFile;

export async function uploadNavbarLogoImage(
  file: NavbarLogoFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  const body = await validateAndReadImage(
    file,
    NAVBAR_LOGO_TYPES,
    MAX_NAVBAR_LOGO_BYTES,
    'Only JPG, PNG or WebP images are allowed',
    'Logo must be 2 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `brand/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Navbar logo upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

// ---------------------------------------------------------------------------
// Page Builder images (PR #34).
// ---------------------------------------------------------------------------
//
// Same bucket, same rules as course thumbnails and form covers - NO new
// bucket: a page image is public by nature (it renders in an <img> on
// the public page), the `course-images` bucket already exists and is
// public, and the file-type / 5 MB limits are identical. Page images
// live under a separate `pages/<pageId>/` prefix so they can never be
// mistaken for (or deleted as) a course thumbnail, and vice versa.

export type PageImageFile = CourseImageFile;

/**
 * Upload a Page Builder block image to
 * `course-images/pages/<pageId>/<uuid>.<ext>`. Returns the public URL
 * and the storage path. The URL is what gets saved into the block
 * content; the path is what deletePageImage needs. Validation runs
 * before the client is built, so a bad file is a 400 even when the
 * service-role key is missing. No database write happens here - the
 * caller saves the URL into the block (the builder saves it with the
 * rest of the page; an upload that is never saved leaves an orphaned
 * file, which is harmless - it is unreferenced and publicly
 * unreachable without its UUID URL).
 */
export async function uploadPageImage(
  pageId: string,
  file: PageImageFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  // NEW-9: the page id comes from the editor form - it becomes a
  // storage-key segment, so reject anything but letters/digits/`_`/`-`.
  if (!isValidStorageKeySegment(pageId)) {
    throw new Error('Page id contains characters that are not allowed');
  }
  const body = await validateAndReadImage(
    file,
    ALLOWED_COURSE_IMAGE_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG, WebP or GIF images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `pages/${pageId}/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Page image upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}

/** Delete a previously uploaded page image by its storage path (e.g. `pages/<id>/<uuid>.jpg`). */
export async function deletePageImage(path: string, client?: SupabaseClient): Promise<void> {
  const storage = client ?? getCourseImageStorageClient();
  const { error } = await storage.storage.from(COURSE_IMAGE_BUCKET).remove([path]);
  if (error) {
    throw new Error(`Page image delete failed: ${error.message}`);
  }
}

/**
 * Upload a community blog submission image to
 * `course-images/blog-submissions/<uuid>.<ext>` (Hateem, 28 Dec 2026:
 * free blog submissions with an article image). Same validation as
 * every other public image upload.
 */
export async function uploadBlogSubmissionImage(
  file: CourseImageFile,
  client?: SupabaseClient,
): Promise<{ url: string; path: string }> {
  const body = await validateAndReadImage(
    file,
    ALLOWED_COURSE_IMAGE_TYPES,
    MAX_COURSE_IMAGE_BYTES,
    'Only JPG, PNG, WebP or GIF images are allowed',
    'Image must be 5 MB or smaller',
  );
  const storage = client ?? getCourseImageStorageClient();
  const path = `blog-submissions/${randomUUID()}.${EXTENSIONS[file.type]}`;
  const { data, error } = await storage.storage
    .from(COURSE_IMAGE_BUCKET)
    .upload(path, body, { contentType: file.type, upsert: false });
  if (error || !data) {
    throw new Error(`Blog image upload failed: ${error?.message ?? 'unknown error'}`);
  }
  const { data: publicUrl } = storage.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(data.path);
  return { url: publicUrl.publicUrl, path: data.path };
}
