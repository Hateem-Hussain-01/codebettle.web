import type { Batch, PublicCourse } from './db/types';

/** A course is a live batch when registration is open: published, not
 * Coming Soon, and it has an upcoming or ongoing batch. */
export function isLiveBatchCourse(course: Pick<PublicCourse,'status'|'isComingSoon'>, batch?: Batch | null): boolean {
  return course.status === 'published' && !course.isComingSoon && !!batch && (batch.status === 'upcoming' || batch.status === 'ongoing');
}
export function partitionLiveBatches<T extends Pick<PublicCourse,'id'|'status'|'isComingSoon'>>(courses: T[], openBatches: Record<string, Batch | null>) {
  const live: T[] = []; const other: T[] = [];
  for (const c of courses) (isLiveBatchCourse(c, openBatches[c.id]) ? live : other).push(c);
  return { live, other };
}
