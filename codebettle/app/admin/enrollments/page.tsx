import { connection } from 'next/server';
import { getStudents } from '@/lib/db/users';
import { getAllCourses } from '@/lib/db/courses';
import { getAllBatches } from '@/lib/db/batches';
import EnrollmentsClient from './enrollments-client';

/**
 * Admin enrollments - server wrapper (Phase 3).
 * The enrolment list itself is fetched client-side from
 * GET /api/admin/enrollments with real pagination. The wrapper only
 * passes the student/course pickers (small tables) for name lookups
 * and the create-enrolment form, plus every batch for the
 * batch-wise grouping/filter (Hateem, 28 Dec 2026).
 */
export default async function AdminEnrollmentsPage() {
  await connection();
  const [students, courses, batches] = await Promise.all([
    getStudents(),
    getAllCourses(),
    getAllBatches(),
  ]);
  return <EnrollmentsClient students={students} courses={courses} batches={batches} />;
}
