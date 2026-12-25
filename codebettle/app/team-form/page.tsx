import type { Metadata } from 'next';
import { connection } from 'next/server';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import Card from '@/components/ui/Card';
import { getSession } from '@/lib/auth';
import { getPublishedFormBySlugService } from '@/lib/services/form-service';
import { TEAM_FORM_SLUG } from '@/lib/team-form';
import PublicFormClient from '../forms/[slug]/form-client';

export const metadata: Metadata = {
  title: 'Team Member Form | CodeBettle',
  description:
    'Share your details so we can add you to the CodeBettle team page.',
};

/**
 * Permanent shareable URL for the team member form:
 * https://codebettle.com/team-form
 *
 * The form itself is a Forms Builder definition (slug `team-form`)
 * managed in Admin > Forms: submissions, CSV export, per-submission
 * delete, move-to-drafts to close it, and full delete all live there.
 * When the form is closed (draft) or deleted, this page shows a
 * friendly closed message instead of a 404, so an old shared link
 * never dead-ends.
 */
export default async function TeamFormPage() {
  await connection();
  const session = await getSession();
  const result = await getPublishedFormBySlugService(TEAM_FORM_SLUG).catch(
    () => null,
  );
  const form = result && !('error' in result) ? result.form : null;

  return (
    <>
      <Navbar session={session} />
      <main className="min-h-screen bg-background pt-16">
        <div className="py-16 bg-dark-card border-b border-dark-border text-center">
          <FadeIn className="max-w-xl mx-auto px-4">
            <span className="text-primary-text text-sm font-semibold uppercase tracking-wider">
              CodeBettle Team
            </span>
            <h1 className="text-4xl font-black text-foreground mt-2 mb-3">
              Team Member Form
            </h1>
            <p className="text-muted">
              Tell us about yourself so we can add you to the CodeBettle
              team page. Your email and phone stay private with the
              admin team.
            </p>
          </FadeIn>
        </div>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          {form ? (
            <PublicFormClient form={form} slug={TEAM_FORM_SLUG} />
          ) : (
            <Card className="text-center py-12">
              <h2 className="text-xl font-bold text-foreground mb-2">
                This form is closed
              </h2>
              <p className="text-muted text-sm leading-relaxed">
                We are not collecting team member details right now.
                Please contact the CodeBettle team if you were asked to
                fill this form.
              </p>
            </Card>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
