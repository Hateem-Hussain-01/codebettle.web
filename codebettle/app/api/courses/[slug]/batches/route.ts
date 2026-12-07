import { NextRequest, NextResponse } from 'next/server';
import { getBatchesByCourse } from '@/lib/db/batches';
import { getCourseBySlugOrId } from '@/lib/db/courses';

/**
 * GET /api/courses/[slug]/batches — public batch list for a course page.
 * The open batch (latest upcoming/ongoing) is what students enrol in;
 * completed batches are shown as history. No student data — only the
 * batch's own fields plus the enrolled count.
 * The value resolves as a slug first, then as a course id (the public
 * API has one dynamic segment since the [id]/[slug] merge), so both
 * /api/courses/<slug>/batches and the older /api/courses/<id>/batches
 * keep working. The batch lookup always uses the resolved course id.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = await getCourseBySlugOrId(slug);
  if (!course) return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  const batches = await getBatchesByCourse(course.id);
  return NextResponse.json({ batches });
}
