'use client';
import { useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import StarRating from '@/components/ui/StarRating';
import CourseThumbnail from '@/components/ui/CourseThumbnail';
import Input from '@/components/ui/Input';
import type { Batch, PublicCourse, PublicReview, SafeUser } from '@/lib/db/types';
import type { OutlineModule } from '@/lib/course-outline-topics';
import { formatPrice, getLevelColor, getCategoryColor, formatDate, getTotalLessonsCount, getCourseDuration } from '@/lib/utils';
import { summarizeCourseProgress } from '@/lib/services/progress-service';
import { ChevronDown, ChevronUp, BookOpen, Clock, Users, Award, CheckCircle, Tag, Play, Heart, Download, CalendarDays } from 'lucide-react';
import FadeIn from '@/components/ui/FadeIn';
import ProgressBar from '@/components/ui/ProgressBar';
import { useWishlist } from '@/hooks/use-wishlist';
import toast from 'react-hot-toast';
import FullStackRoadmap from '@/components/courses/FullStackRoadmap';
import { FULL_STACK_PYTHON_SLUG } from '@/lib/full-stack-python-course';

interface CourseDetailClientProps {
  course: PublicCourse;
  instructor: SafeUser | null;
  /** Approved reviews in their public shape (STU-05): display name only, no studentId. */
  reviews: PublicReview[];
  slug: string;
  /** True when the signed-in student is already enrolled (false for visitors / other roles). */
  enrolled: boolean;
  /** Lessons the enrolled student has marked complete (LessonProgress). Empty for visitors / non-enrolled students. */
  completedLessonIds: string[];
  /** The open batch (latest upcoming/ongoing) - what new students enrol in. Null when no batches exist yet. */
  openBatch: Batch | null;
  /** All batches, newest first (open batch + history). */
  batches: Batch[];
  /** Curriculum topics parsed from the outline PDF. Empty = show DB modules. */
  outlineModules: OutlineModule[];
}

export default function CourseDetailClient({ course, instructor, reviews, slug, enrolled, completedLessonIds, openBatch, batches, outlineModules }: CourseDetailClientProps) {
  const isFullStackPython = course.slug === FULL_STACK_PYTHON_SLUG;
  const totalLessons = getTotalLessonsCount(course.modules);
  const duration = getCourseDuration(course.modules);
  // Student Progress Tracking: % complete + next lesson for an enrolled
  // student (computed from this course's modules + their completed ids).
  const progress = enrolled ? summarizeCourseProgress(course.modules, completedLessonIds) : null;

  const [openModules, setOpenModules] = useState<Record<string, boolean>>({ [course.modules[0]?.id]: true });
  // Wishlist heart (Phase 0d): only rendered for signed-in students.
  const { wishlistedIds, signedIn, loaded, toggle } = useWishlist();
  const isWishlisted = wishlistedIds.has(course.id);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ type: string; value: number } | null>(null);
  const [enrolling, setEnrolling] = useState(false);

  const toggleModule = (id: string) => setOpenModules(prev => ({ ...prev, [id]: !prev[id] }));

  const handleApplyCoupon = async () => {
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponCode }),
      });
      const data = await res.json();
      const coupon = data.valid ? data.coupon : null;
      if (coupon) {
        setAppliedCoupon({ type: coupon.type, value: coupon.value });
        toast.success(`Coupon applied! ${coupon.type === 'percentage' ? coupon.value + '% off' : 'PKR ' + coupon.value + ' off'}`);
      } else {
        toast.error('Invalid or expired coupon code');
      }
    } catch {
      toast.error('Invalid or expired coupon code');
    }
  };

  const discountedPrice = appliedCoupon
    ? appliedCoupon.type === 'percentage'
      ? course.price - Math.round(course.price * appliedCoupon.value / 100)
      : Math.max(0, course.price - appliedCoupon.value)
    : course.price;

  /**
   * Real enrolment (Phase 7). POSTs to /api/student/enrollments: free
   * courses enrol immediately, paid courses enrol as payment-pending
   * (no payment gateway - an admin confirms the payment). Not signed
   * in → login with a redirect back here. Already enrolled (409) →
   * straight to the student course page.
   */
  const handleEnroll = async () => {
    if (enrolled) {
      window.location.href = `/student/courses/${course.id}`;
      return;
    }
    setEnrolling(true);
    try {
      const res = await fetch('/api/student/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: course.id,
          batchId: openBatch?.id,
          couponCode: appliedCoupon ? couponCode : undefined,
        }),
      });
      if (res.status === 401) {
        toast.success('Please sign in to enrol');
        setTimeout(() => window.location.href = '/auth/login?redirect=/courses/' + slug, 800);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        toast.success('You are already enrolled');
        setTimeout(() => window.location.href = `/student/courses/${course.id}`, 800);
        return;
      }
      if (!res.ok) {
        toast.error(data.error || 'Enrolment failed - please try again');
        return;
      }
      toast.success(
        data.enrollment?.paymentStatus === 'pending'
          ? 'Enrolled! Your payment is pending - an admin will confirm it.'
          : 'Enrolled! Welcome to the course.',
      );
      setTimeout(() => window.location.href = `/student/courses/${course.id}`, 800);
    } catch {
      toast.error('Enrolment failed - please try again');
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-background pt-16">
        {/* Hero */}
        <div className="bg-dark-card border-b border-dark-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="grid lg:grid-cols-3 gap-10">
              <FadeIn className="lg:col-span-2">
                <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${getCategoryColor(course.category)}`}>{course.category}</span>
                <h1 className="text-3xl sm:text-4xl font-black text-foreground mt-3 mb-4">{course.title}</h1>
                <p className="text-muted text-lg mb-6">{course.description}</p>
                <div className="flex flex-wrap items-center gap-4 text-sm mb-6">
                  <div className="flex items-center gap-1.5">
                    <StarRating rating={course.rating} size="sm" />
                    <span className="text-primary-text font-bold">{course.rating}</span>
                    <span className="text-muted">({course.reviewCount} reviews)</span>
                  </div>
                  <span className="flex items-center gap-1.5 text-muted"><Users className="w-4 h-4" />{course.enrolledCount.toLocaleString()} students</span>
                  <span className="flex items-center gap-1.5 text-muted"><BookOpen className="w-4 h-4" />{totalLessons} lessons</span>
                  <span className="flex items-center gap-1.5 text-muted"><Clock className="w-4 h-4" />{duration}</span>
                </div>
                <div className="flex items-center gap-3">
                  {instructor && (
                    <div className="flex items-center gap-2">
                      <img src={instructor.avatar} alt={instructor.name} className="w-8 h-8 rounded-full border border-primary/30" />
                      <span className="text-sm text-muted">by <span className="text-primary-text font-medium">{instructor.name}</span></span>
                    </div>
                  )}
                  <Badge variant={course.level === 'beginner' ? 'success' : course.level === 'intermediate' ? 'info' : 'danger'}>
                    {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
                  </Badge>
                </div>

                {/* Course Curriculum topics - in the left column under the
                    title so it balances the tall enrolment card instead of
                    leaving a huge empty space. Topics come from the real
                    course outline PDF when one is attached; otherwise the
                    DB modules/lessons are shown. */}
                <section className="mt-10">
                  <h2 className="text-xl font-bold text-foreground mb-1">Course Curriculum</h2>
                  <p className="text-sm text-muted mb-4">
                    {outlineModules.length > 0
                      ? `${outlineModules.length} modules, topic by topic, from the course outline.`
                      : `${course.modules.length} modules, ${totalLessons} lessons.`}
                  </p>
                  {outlineModules.length > 0 ? (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {outlineModules.map(mod => (
                        <div key={mod.number} className="bg-surface border border-dark-border rounded-xl p-4">
                          <div className="flex items-start gap-2.5 mb-2.5">
                            <span className="w-6 h-6 rounded-full bg-primary/10 text-primary-text flex items-center justify-center text-xs font-bold flex-shrink-0">{mod.number}</span>
                            <div>
                              <h3 className="font-semibold text-foreground text-sm leading-snug">{mod.title}</h3>
                              {mod.phase && <p className="text-[11px] text-muted mt-0.5">{mod.phase}</p>}
                            </div>
                          </div>
                          <ul className="space-y-1.5">
                            {mod.topics.map(topic => (
                              <li key={topic} className="flex items-start gap-2 text-[13px] text-muted leading-snug">
                                <CheckCircle className="w-3.5 h-3.5 text-primary-text flex-shrink-0 mt-0.5" />{topic}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {course.modules.map(mod => (
                        <div key={mod.id} className="bg-surface border border-dark-border rounded-xl overflow-hidden">
                          <button
                            onClick={() => toggleModule(mod.id)}
                            className="flex items-center justify-between w-full px-5 py-4 hover:bg-dark-border/30 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-3">
                              <BookOpen className="w-4 h-4 text-primary-text" />
                              <span className="font-semibold text-foreground text-sm">{mod.title}</span>
                              <span className="text-xs text-muted">({mod.lessons.length} lessons)</span>
                            </div>
                            {openModules[mod.id] ? <ChevronUp className="w-4 h-4 text-muted" /> : <ChevronDown className="w-4 h-4 text-muted" />}
                          </button>
                          {openModules[mod.id] && (
                            <div className="border-t border-dark-border">
                              {mod.lessons.map((lesson, li) => (
                                <div key={lesson.id} className="flex items-center gap-3 px-5 py-3 text-sm border-b border-dark-border/50 last:border-0">
                                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary-text flex items-center justify-center text-xs flex-shrink-0">{li + 1}</span>
                                  <div className="flex-1">
                                    <p className="text-foreground">{lesson.title}</p>
                                    <p className="text-xs text-muted">{lesson.description}</p>
                                  </div>
                                  <span className="text-xs text-muted">{lesson.duration}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </FadeIn>

              {/* Enrollment card */}
              <div className="lg:col-span-1 self-start">
                <div className="bg-surface border border-dark-border rounded-xl overflow-hidden sticky top-20">
                  <CourseThumbnail src={course.thumbnail} alt={course.title} className="w-full h-44 object-cover" />
                  <div className="p-5">
                    <div className="flex items-center gap-3 mb-4">
                      <span className={`text-3xl font-black ${course.isFree ? 'text-green-400' : 'text-primary-text'}`}>
                        {formatPrice(discountedPrice)}{isFullStackPython && <span className="text-sm font-semibold text-muted"> / month</span>}
                      </span>
                      {appliedCoupon && !course.isFree && (
                        <span className="text-lg text-muted line-through">{formatPrice(course.price)}</span>
                      )}
                    </div>
                    {course.isComingSoon && !enrolled ? (
                      <>
                        <span className="mb-3 flex w-full items-center justify-center rounded-lg bg-amber-400/10 px-4 py-3 text-sm font-bold text-amber-400">
                          Coming Soon
                        </span>
                        <p className="mb-3 text-center text-xs text-muted">
                          This course is not open for enrollment yet. It will be announced soon.
                        </p>
                      </>
                    ) : (
                      <>
                        {!course.isFree && (
                          <div className="flex gap-2 mb-4">
                            <Input placeholder="Coupon code" value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())} icon={<Tag className="w-4 h-4" />} />
                            <Button variant="outline" size="sm" onClick={handleApplyCoupon} className="flex-shrink-0">Apply</Button>
                          </div>
                        )}
                        <Button fullWidth size="lg" neon onClick={handleEnroll} disabled={enrolling} className="mb-3">
                          {enrolled ? 'Continue Learning' : enrolling ? 'Enrolling…' : isFullStackPython && openBatch ? `Register for Batch ${openBatch.batchNumber}` : course.isFree ? 'Enroll for Free' : 'Enroll Now'}
                        </Button>
                      </>
                    )}
                    {/* Your progress - Student Progress Tracking. Only for an
                        enrolled student: bar + % + next lesson (or complete). */}
                    {enrolled && progress && (
                      <div className="mb-3">
                        <ProgressBar
                          percent={progress.percent}
                          label={progress.totalLessons === 0
                            ? 'No lessons yet'
                            : `${progress.percent}% complete · ${progress.completedCount} of ${progress.totalLessons} lessons`}
                        />
                        {progress.isComplete ? (
                          <p className="text-green-400 text-xs mt-1.5 text-center">Course complete 🎉</p>
                        ) : progress.nextLesson ? (
                          <p className="text-primary-text text-xs mt-1.5 text-center">Up next: {progress.nextLesson.lessonTitle}</p>
                        ) : null}
                      </div>
                    )}
                    {/* Open batch - the batch the Enroll button enrols into. */}
                    {openBatch && (
                      <p className="flex items-center justify-center gap-1.5 text-xs text-muted mb-3">
                        <CalendarDays className="w-3.5 h-3.5 text-primary-text" />
                        Batch {openBatch.batchNumber}
                        {openBatch.status === 'ongoing' ? ' - in progress' : openBatch.startDate ? ` - starts ${formatDate(openBatch.startDate)}` : ' - enrolment open'}
                      </p>
                    )}
                    {isFullStackPython && (
                      <div className="mb-3 space-y-2 rounded-xl border border-primary/30 bg-primary/10 p-3 text-left">
                        <p className="text-sm font-black text-foreground">{openBatch ? `Batch ${openBatch.batchNumber} registration is open` : 'Registration opening soon'}</p>
                        <p className="text-xs leading-relaxed text-muted">Join the current live batch from this page. Fee is PKR 2,800 per month.</p>
                        <p className="text-xs font-semibold text-primary-text">Next batch: Coming Soon. Pay and book your seat when registration opens.</p>
                      </div>
                    )}
                    {signedIn && loaded && (
                      <Button fullWidth variant="outline" onClick={() => toggle(course.id)} className="mb-3">
                        <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-primary-text text-primary-text' : ''}`} />
                        {isWishlisted ? 'Saved to Wishlist' : 'Add to Wishlist'}
                      </Button>
                    )}
                    <p className="text-muted text-xs text-center">Join {course.enrolledCount.toLocaleString()} students learning with CodeBettle</p>
                    <div className="mt-4 pt-4 border-t border-dark-border space-y-2 text-xs text-muted">
                      <p className="flex items-center gap-2"><CheckCircle className="w-3.5 h-3.5 text-primary-text" />Lifetime access to recordings</p>
                      <p className="flex items-center gap-2"><CheckCircle className="w-3.5 h-3.5 text-primary-text" />Downloadable materials</p>
                      <p className="flex items-center gap-2"><Award className="w-3.5 h-3.5 text-primary-text" />Certificate of completion</p>
                    </div>
                    {/* Course outline PDF - visible to everyone (prospective
                        students need it to decide), not gated to enrolled
                        students. Shown only when the course has one. */}
                    {course.outlineUrl && (
                      <a
                        href={course.outlineUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 flex items-center justify-center gap-2 w-full px-4 py-2.5 text-sm font-medium border border-primary/40 text-primary-text rounded-lg hover:bg-primary/10 transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        Download Course Outline (PDF)
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid lg:grid-cols-3 gap-10">
            <div className="lg:col-span-2 space-y-10">
              {isFullStackPython && <FadeIn><FullStackRoadmap /></FadeIn>}
              {/* What you'll learn */}
              <FadeIn>
              <section>
                <h2 className="text-xl font-bold text-foreground mb-4">What You'll Learn</h2>
                <div className="bg-dark-card border border-dark-border rounded-xl p-5 grid sm:grid-cols-2 gap-3">
                  {course.whatYouLearn.map(item => (
                    <p key={item} className="flex items-start gap-2 text-sm text-muted">
                      <CheckCircle className="w-4 h-4 text-primary-text flex-shrink-0 mt-0.5" />{item}
                    </p>
                  ))}
                </div>
              </section>
              </FadeIn>

              {/* Batches - the open batch plus past batches as history. */}
              {batches.length > 0 && (
                <FadeIn delay={0.05}>
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">Batches</h2>
                  <div className="space-y-3">
                    {batches.map(batch => (
                      <div key={batch.id} className="bg-dark-card border border-dark-border rounded-xl px-5 py-4 flex flex-wrap items-center gap-3">
                        <span className="font-semibold text-foreground text-sm">Batch {batch.batchNumber}</span>
                        <Badge variant={batch.status === 'ongoing' ? 'success' : batch.status === 'upcoming' ? 'info' : 'danger'}>
                          {batch.status === 'ongoing' ? 'Ongoing' : batch.status === 'upcoming' ? 'Upcoming' : 'Completed'}
                        </Badge>
                        {batch.startDate && <span className="text-xs text-muted">Starts {formatDate(batch.startDate)}</span>}
                        {batch.endDate && <span className="text-xs text-muted">Ends {formatDate(batch.endDate)}</span>}
                        {batch.enrolledCount !== undefined && <span className="text-xs text-muted">{batch.enrolledCount} enrolled</span>}
                        {openBatch?.id === batch.id && !enrolled && (
                          <span className="text-xs text-primary-text ml-auto">Enrol in this batch - use the Enroll button above</span>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
                </FadeIn>
              )}

              {/* Reviews - approved student reviews only (pending/rejected never reach this page) */}
              {(reviews.length > 0 || enrolled) && (
                <FadeIn delay={0.05}>
                <section>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                    <h2 className="text-xl font-bold text-foreground">Student Reviews</h2>
                    {enrolled && (
                      <Link href="/student/reviews" className="text-sm font-medium text-primary-text hover:underline">
                        Write a review
                      </Link>
                    )}
                  </div>
                  {reviews.length > 0 ? (
                    <>
                      {/* Rating summary: average + per-star breakdown */}
                      <div className="bg-dark-card border border-dark-border rounded-xl p-4 mb-4 flex flex-wrap items-center gap-6">
                        <div className="text-center">
                          <p className="text-3xl font-black text-foreground">
                            {(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)}
                          </p>
                          <StarRating rating={Math.round(reviews.reduce((a, r) => a + r.rating, 0) / reviews.length)} size="sm" />
                          <p className="text-xs text-muted mt-1">{reviews.length} review{reviews.length !== 1 ? 's' : ''}</p>
                        </div>
                        <div className="flex-1 min-w-52 space-y-1.5">
                          {[5, 4, 3, 2, 1].map((stars) => {
                            const count = reviews.filter((r) => r.rating === stars).length;
                            const pct = reviews.length === 0 ? 0 : Math.round((count / reviews.length) * 100);
                            return (
                              <div key={stars} className="flex items-center gap-2 text-xs">
                                <span className="w-6 text-muted">{stars}★</span>
                                <div className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden">
                                  <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="w-8 text-right text-muted">{count}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="space-y-4">
                        {reviews.map(review => (
                          <div key={review.id} className="bg-dark-card border border-dark-border rounded-xl p-4">
                            <div className="flex items-center gap-3 mb-2">
                              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary-text text-xs font-bold">{review.studentName.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'S'}</div>
                              <div>
                                <p className="text-sm font-semibold text-foreground">{review.studentName}</p>
                                <StarRating rating={review.rating} size="sm" />
                                <p className="text-xs text-muted">{formatDate(review.createdAt)}</p>
                              </div>
                            </div>
                            {review.title && <p className="font-semibold text-foreground text-sm mb-1">{review.title}</p>}
                            <p className="text-sm text-muted">{review.comment}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted bg-dark-card border border-dark-border rounded-xl p-4">
                      No reviews yet - be the first to share your experience with this course.
                    </p>
                  )}
                </section>
                </FadeIn>
              )}
            </div>

            {/* Instructor sidebar */}
            {instructor && (
              <div className="lg:col-span-1">
                <div className="bg-dark-card border border-dark-border rounded-xl p-5 sticky top-20">
                  <h3 className="font-bold text-foreground mb-4">About the Instructor</h3>
                  <div className="flex items-center gap-3 mb-4">
                    <img src={instructor.avatar} alt={instructor.name} className="w-14 h-14 rounded-full border-2 border-primary/30" />
                    <div>
                      <p className="font-semibold text-foreground">{instructor.name}</p>
                      <p className="text-xs text-muted">{instructor.expertise?.slice(0, 2).join(' & ')}</p>
                    </div>
                  </div>
                  {instructor.bio && <p className="text-sm text-muted leading-relaxed">{instructor.bio}</p>}
                  {instructor.expertise && (
                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {instructor.expertise.map(e => (
                        <span key={e} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary-text border border-primary/20">{e}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
