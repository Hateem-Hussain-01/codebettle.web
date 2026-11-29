'use client';
import { useState } from 'react';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import { Award } from 'lucide-react';
import toast from 'react-hot-toast';

/**
 * Temporary certificate request form (Eman, 28 Nov 2026): Batch 08
 * students submit their first name, last name and the email they
 * enrolled with. The request goes into the admin's approval queue
 * (Admin -> Certificates) — nothing is issued here. After approval,
 * Sir Hateem sends the student the download URL for their
 * certificate — this page shows NO download button or link (Eman,
 * 29 Nov 2026). One link for every student: /certificates/request.
 * The course + batch are fixed server-side (Python Crash Course,
 * BATCH-8).
 */
export default function CertificateRequestPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [submittedFirstName, setSubmittedFirstName] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!firstName.trim() || !lastName.trim() || !value) {
      toast.error('Enter your first name, last name and email address');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/certificates/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), email: value }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error((data as { error?: string } | null)?.error || 'Could not submit. Please try again.');
        return;
      }
      setSubmittedFirstName(firstName.trim());
      setAlreadySubmitted((data as { status?: string } | null)?.status === 'already_submitted');
      setSubmitted(true);
    } catch {
      toast.error('Could not submit. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-background pt-16">
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
          <FadeIn className="text-center mb-8">
            <Award className="w-12 h-12 text-primary-text mx-auto mb-3" />
            <h1 className="text-3xl font-black text-foreground">Request Your Certificate</h1>
            <p className="text-muted mt-2 text-sm">
              Python Crash Course — Batch 08. Enter your first name, last name and the email you enrolled with.
            </p>
          </FadeIn>
          <FadeIn delay={0.08}>
            <Card>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="First name"
                  placeholder="Ali"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                  disabled={submitting}
                />
                <Input
                  label="Last name"
                  placeholder="Raza"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  disabled={submitting}
                />
                <Input
                  label="Email address"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={submitting}
                />
                <Button fullWidth type="submit" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit Request'}
                </Button>
              </form>
            </Card>
          </FadeIn>

          {submitted && (
            <FadeIn delay={0.1} className="mt-6">
              <Card className="border-primary/30">
                <p className="text-foreground font-semibold">Thanks, {submittedFirstName}!</p>
                <p className="text-muted text-sm mt-1">
                  {alreadySubmitted
                    ? 'A request for this email is already submitted — it is waiting for approval. Sir Hateem will send you the download URL for your certificate.'
                    : 'Your request is submitted. Sir Hateem will send you the download URL for your certificate.'}
                </p>
              </Card>
            </FadeIn>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
