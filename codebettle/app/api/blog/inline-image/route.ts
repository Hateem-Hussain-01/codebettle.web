import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimitAsync, getClientIp, blogSubmitRateLimitKey } from '@/lib/rate-limit';
import { uploadBlogSubmissionImage } from '@/lib/services/course-image-storage';
import { isUploadValidationError } from '@/lib/services/file-validation';

/**
 * POST /api/blog/inline-image - image inserted inside an article
 * (Hateem, 28 Dec 2026). Used by the writer editor and the public
 * Submit Your Blog editor, so it cannot require sign-in; it is rate
 * limited per IP and only accepts validated JPG/PNG/WebP/GIF up to
 * 5 MB (magic-byte checked in the storage service). Returns the
 * hosted URL the editor inserts at the cursor.
 */
export async function POST(request: NextRequest) {
  const limit = await checkRateLimitAsync(`${blogSubmitRateLimitKey(getClientIp(request))}:inline-image`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many image uploads. Please try again later.' }, { status: 429 });
  }
  const form = await request.formData().catch(() => null);
  const image = form?.get('image');
  if (!image || !(image instanceof File) || image.size === 0) {
    return NextResponse.json({ error: 'Choose an image to insert' }, { status: 400 });
  }
  try {
    const { url } = await uploadBlogSubmissionImage({
      name: image.name, type: image.type, size: image.size, arrayBuffer: await image.arrayBuffer(),
    });
    return NextResponse.json({ ok: true, url }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    if (isUploadValidationError(message) || message.includes('images are allowed') || message.includes('5 MB')) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Image upload failed. Please try again.' }, { status: 500 });
  }
}
