import { NextRequest, NextResponse } from 'next/server';
import { getRequestSession, invalidBody, readJson } from '@/lib/api-helpers';
import { checkRateLimitAsync, getClientIp, successStoryUploadRateLimitKey } from '@/lib/rate-limit';
import { createSuccessStorySignedUpload } from '@/lib/services/success-story-storage';

/**
 * POST /api/success-stories/upload-url - mint a signed upload URL.
 *
 * The browser uploads the file DIRECTLY to Supabase Storage (PUT to
 * the returned signedUrl) - files never travel through the API route,
 * which is what makes the 100 MB video limit honest (Vercel serverless
 * functions cap request payloads at ~4.5 MB).
 *
 * Body: { kind: 'profile' | 'evidence' | 'video', mime: string,
 * size: number, website?: string } (`website` is the form honeypot -
 * it must stay empty).
 * Returns { signedUrl, path, bucket, expiresInSeconds }.
 *
 * Audit M3 hardening: this endpoint is public because the form
 * accepts guest submissions, so every minted URL is tightly scoped -
 * one fresh UUID path under the kind's prefix, create-only (no
 * overwrite), MIME + size validated before minting, per-kind rate
 * limits (profile 6, video 4, evidence 20 per 15 minutes per IP),
 * and the submit endpoint re-validates every referenced file
 * server-side (strict path shape, existence, MIME, size and magic
 * bytes), so a minted URL alone never gets a file into a submission
 * or onto the public page.
 */
const UPLOAD_LIMITS: Record<string, number> = { profile: 6, video: 4, evidence: 20 };
export async function POST(request: NextRequest) {
  const body = await readJson(request);
  if (body === null) return invalidBody();
  const v = body as Record<string, unknown>;
  if (v.kind !== 'profile' && v.kind !== 'evidence' && v.kind !== 'video') {
    return NextResponse.json({ error: 'Upload kind is not valid' }, { status: 400 });
  }
  // Honeypot: humans never see (or fill) the hidden `website` field.
  if (typeof v.website === 'string' && v.website.trim() !== '') {
    return NextResponse.json({ error: 'Upload could not be accepted' }, { status: 400 });
  }
  if (typeof v.mime !== 'string' || typeof v.size !== 'number' || !Number.isInteger(v.size)) {
    return NextResponse.json({ error: 'File type and size are required' }, { status: 400 });
  }
  const limit = await checkRateLimitAsync(
    successStoryUploadRateLimitKey(getClientIp(request), v.kind),
    UPLOAD_LIMITS[v.kind],
    15 * 60 * 1000,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many upload requests. Please try again later.' },
      { status: 429 },
    );
  }
  // The session is read (and recorded in the audit trail of the
  // submission itself) but uploads are open to guests - the form
  // accepts guest submissions.
  await getRequestSession();
  try {
    const signed = await createSuccessStorySignedUpload(v.kind, v.mime, v.size);
    return NextResponse.json(signed);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not prepare the upload';
    if (/SUPABASE_SERVICE_ROLE_KEY is not set|Supabase URL is not set/.test(message)) {
      return NextResponse.json({ error: 'File uploads are not configured yet' }, { status: 503 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
