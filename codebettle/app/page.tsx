import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import MacWindow from '@/components/ui/MacWindow';
import HeroSection from '@/components/sections/HeroSection';
import StatsSection from '@/components/sections/StatsSection';
import FeaturedCourses from '@/components/sections/FeaturedCourses';
import ReviewsCarousel from '@/components/sections/ReviewsCarousel';
import HowItWorks from '@/components/sections/HowItWorks';
import TestimonialsSection from '@/components/sections/TestimonialsSection';
import BlogPreview from '@/components/sections/BlogPreview';
import SkillsMarquee from '@/components/sections/SkillsMarquee';
import HomeFaq from '@/components/sections/HomeFaq';
import CommunitySection from '@/components/sections/CommunitySection';
import CTABanner from '@/components/sections/CTABanner';
import HomeThread from '@/components/sections/HomeThread';
import { getSession } from '@/lib/auth';
import { listPublicSuccessStories } from '@/lib/services/success-story-service';
import { listEnabledStudentReviews } from '@/lib/db/student-reviews';

export default async function Home() {
  const [session, approvedStories, reviews] = await Promise.all([
    getSession(),
    listPublicSuccessStories(),
    listEnabledStudentReviews(),
  ]);
  // Home testimonials (Hateem, 28 Dec 2026): REAL approved success
  // stories only - featured first. The old dummy Testimonial table
  // (seed names like Sana Javed) is no longer shown on home, and
  // seed stories are excluded too.
  const realStories = approvedStories.filter((s) => !s.id.startsWith('seed-'));
  const featuredStories = realStories.filter((s) => s.featured);
  const testimonialStories = (featuredStories.length > 0 ? featuredStories : realStories).slice(0, 6);
  // Home reviews carousel (PR #32): enabled admin-managed reviews
  // only. Empty (or the migration not run yet) = the section hides
  // itself; no fake reviews are ever seeded.

  return (
    <>
      <Navbar session={session} />
      <main className="relative">
        <HomeThread />
        {/*
          Mac-window design (Eman, 17 Nov 2026): the hero + stats +
          featured courses sit inside ONE browser-window frame -
          top bar with the codebettle.com address bar and NO dots.
          The StatsSection stays between hero and courses (existing
          order, no reordering); everything below the window
          (reviews, How It Works, testimonials, blog, CTA) is
          untouched. The global navbar stays outside/above the
          window - it is not duplicated inside it.
        */}
        <MacWindow>
          <HeroSection />
          {/* Skills marquee (Hateem, 28 Dec 2026): right after hero, above stats. */}
          <SkillsMarquee />
          <StatsSection />
          <FeaturedCourses />
        </MacWindow>
        <ReviewsCarousel reviews={reviews} />
        <HowItWorks />
        <TestimonialsSection stories={testimonialStories} />
        <BlogPreview />
        <HomeFaq />
        <CTABanner />
        {/* Community (Hateem, 28 Dec 2026): just above the footer. */}
        <CommunitySection />
      </main>
      <Footer />
    </>
  );
}
