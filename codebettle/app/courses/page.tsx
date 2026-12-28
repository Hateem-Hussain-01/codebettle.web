import { connection } from 'next/server';
import { getPublishedCourses } from '@/lib/db/courses';
import { toPublicCourse } from '@/lib/db/mappers';
import { getUserById } from '@/lib/db/users';
import CoursesClient from './courses-client';
import { getOpenBatchesForCourses } from '@/lib/db/batches';

/**
 * Courses catalogue - server wrapper (Phase 2).
 * Fetches the published courses + instructor names on the server and
 * passes them to the client component, which keeps the interactive
 * search / filter / sort state. `await connection()` opts out of
 * build-time prerendering (this public page has no session to read).
 */
export default async function CoursesPage() {
  await connection();
  const allCourses = await getPublishedCourses();
  const instructorIds = [...new Set(allCourses.map((c) => c.instructorId))];
  // Parallel instructor lookups (28 Dec 2026 speed fix): the old
  // sequential loop paid one database round trip per instructor.
  const instructors = await Promise.all(instructorIds.map((id) => getUserById(id)));
  const instructorNames: Record<string, string> = {};
  instructorIds.forEach((id, i) => {
    instructorNames[id] = instructors[i]?.name ?? 'Instructor';
  });
  const openBatches = await getOpenBatchesForCourses(allCourses.map((c) => c.id));
  return <CoursesClient courses={allCourses.map(toPublicCourse)} instructorNames={instructorNames} openBatches={openBatches} />;
}
