'use client';
import { useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import { Award } from 'lucide-react';
import toast from 'react-hot-toast';

/**
 * Temporary certificate claim (Eman, 28 Nov 2026): ONE shared link for
 * every Batch 08 student — /certificates/claim. They type the same
 * first name, last name and email they used in the request form. The
 * name + email must match an APPROVED request: a match redirects to
 * their personal link (/certificates/<token>) with the Download button;
 * a wrong name or email shows the same generic message as no request
 * at all. A still-pending request says so, so the student knows to
 * wait for approval. Students whose certificate was already issued the
 * old way (admin Issue form, no request) can claim it here too.
 */
export default function CertificateClaimPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<'pending' | 'not_found' | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!firstName.trim() || !lastName.trim() || !value) {
      toast.error('Enter your first name, last name and email address');
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch('/api/certificates/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), email: value }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error((data as { error?: string } | null)?.error || 'Could not submit. Please try again.');
        return;
      }
      const status = (data as { status?: string } | null)?.status;
      if (status === 'found') {
        window.location.href = `/certificates/${(data as { verificationToken: string }).verificationToken}`;
        return;
      }
      setResult(status === 'pending' ? 'pending' : 'not_found');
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
            <h1 className="text-3xl font-black text-foreground">Download Your Certificate</h1>
            <p className="text-muted mt-2 text-sm">
              Enter the same first name, last name and email you used in the request form.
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
                  {submitting ? 'Checking…' : 'Download Your Certificate'}
                </Button>
              </form>
            </Card>
          </FadeIn>

          {result === 'pending' && (
            <FadeIn delay={0.1} className="mt-6">
              <Card>
                <p className="text-foreground font-semibold">Your request is still waiting for approval.</p>
                <p className="text-muted text-sm mt-1">
                  The admin has not approved it yet. Please check back later — no need to submit again.
                </p>
              </Card>
            </FadeIn>
          )}

          {result === 'not_found' && (
            <FadeIn delay={0.1} className="mt-6">
              <Card>
                <p className="text-foreground font-semibold">No approved certificate found for this name and email.</p>
                <p className="text-muted text-sm mt-1">
                  Check the spelling and use the same name and email you used in the request form. If you
                  haven&apos;t submitted a request yet, start there.
                </p>
                <div className="mt-5">
                  <Link href="/certificates/request">
                    <Button>Request Your Certificate</Button>
                  </Link>
                </div>
              </Card>
            </FadeIn>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
