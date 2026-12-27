import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import { getSession } from '@/lib/auth';
import SubmitBlogClient from './submit-blog-client';

export const metadata = {
  title: 'Submit Your Blog | CodeBettle',
  description: 'Write for the CodeBettle blog for free. Submit your article for admin review and get published under your name.',
};

export default async function SubmitBlogPage() {
  const session = await getSession();
  return (
    <>
      <Navbar session={session} />
      <main className="min-h-screen bg-background pt-16">
        <div className="relative bg-dark-card border-b border-dark-border py-14 text-center">
          <FadeIn className="relative max-w-2xl mx-auto px-4">
            <span className="text-primary-text text-sm font-semibold uppercase tracking-wider">Community Blog</span>
            <h1 className="text-4xl sm:text-5xl font-black text-foreground mt-3 mb-3">
              Submit Your <span className="gradient-text">Blog</span>
            </h1>
            <p className="text-muted text-lg leading-relaxed">
              Blog writing on CodeBettle is free. Share what you have learned, and after a quick
              admin review your article goes live under your name.
            </p>
          </FadeIn>
        </div>
        <div className="px-4 py-12 sm:px-6">
          <FadeIn>
            <SubmitBlogClient />
          </FadeIn>
        </div>
      </main>
      <Footer />
    </>
  );
}
