'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Pencil, Upload, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import ImageAdjustDialog from '@/components/admin/ImageAdjustDialog';
import type { TeamMember } from '@/lib/db/types';

/**
 * About-page team members, editable right here on Admin > Team
 * (Hateem, 29 Dec 2026: "is mn details change krny ka option kaha
 * hy"). The edit form used to live only inside Success Stories
 * Management, which is not where anyone looks for it. This section
 * lists every About team member with an Edit button opening a modal:
 * name, title (designation), bio, LinkedIn and photo upload with the
 * crop/adjust step. Saving PATCHes the existing team API, so the
 * About page shows the change on refresh. Other stored fields
 * (level, order, other socials) are untouched by this modal.
 */
export default function TeamMembersEditor({ members }: { members: TeamMember[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [form, setForm] = useState({ fullName: '', designation: '', bio: '', linkedinUrl: '', photoUrl: '' });
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);

  function openEdit(member: TeamMember) {
    setEditing(member);
    setForm({
      fullName: member.fullName,
      designation: member.designation,
      bio: member.bio ?? '',
      linkedinUrl: member.linkedinUrl ?? '',
      photoUrl: member.photoUrl ?? '',
    });
  }

  async function uploadPhoto(file: File) {
    setPhotoBusy(true);
    try {
      const data = new FormData();
      data.append('photo', file);
      const res = await fetch('/api/admin/success-stories-management/team/photo', { method: 'POST', body: data });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error ?? 'Photo upload failed');
      setForm((f) => ({ ...f, photoUrl: json.url! }));
      toast.success('Photo uploaded - Save karne par About page par lagegi');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Photo upload failed');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/success-stories-management/team/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          designation: form.designation.trim(),
          bio: form.bio.trim() || null,
          linkedinUrl: form.linkedinUrl.trim() || null,
          photoUrl: form.photoUrl || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? 'Could not save the team member');
      toast.success('Team member updated - About page par show ho raha hai');
      setEditing(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the team member');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-lg font-bold text-foreground">Team members (About page)</h2>
      <p className="text-sm text-muted mt-1">
        Ye wohi team hai jo About page par dikhti hai. Kisi ki details ya image change karni ho to us ke samne
        Edit dabao, change kar ke Save karo - About page par foran update ho jayega.
      </p>
      {members.length === 0 ? (
        <p className="text-sm text-muted mt-4">No team members yet.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 border border-dark-border rounded-lg px-3 py-2">
              {member.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={member.photoUrl} alt={member.fullName} className="w-10 h-10 rounded-full object-cover border border-dark-border shrink-0" />
              ) : (
                <span className="w-10 h-10 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center font-black text-primary-text shrink-0">
                  {member.fullName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{member.fullName}</p>
                <p className="text-xs text-muted truncate">
                  {member.designation}
                  {member.enabled ? '' : ' · Hidden from About page'}
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => openEdit(member)}>
                <Pencil className="w-3.5 h-3.5" /> Edit
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label={`Edit ${editing.fullName}`}>
          <form onSubmit={save} className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-dark-border bg-dark-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-foreground">Edit team member</h3>
              <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="p-1.5 text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            <Input label="Full name *" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            <Input label="Title / designation *" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} required placeholder="e.g. Director HR" />
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Short bio</label>
              <textarea
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                rows={3}
                maxLength={500}
                className="w-full rounded-lg border border-dark-border bg-background px-3 py-2 text-sm text-foreground"
                placeholder="One or two lines about this person (optional)"
              />
            </div>
            <Input label="LinkedIn URL" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} placeholder="https://linkedin.com/in/…" />
            <div className="flex flex-wrap items-center gap-3">
              {form.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.photoUrl} alt="Team photo preview" className="w-24 aspect-[4/3] object-cover object-[center_12%] rounded-lg border border-dark-border" />
              )}
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-dark-border text-foreground text-sm font-semibold cursor-pointer hover:opacity-90">
                <Upload className="w-4 h-4" />
                {photoBusy ? 'Uploading…' : form.photoUrl ? 'Change image' : 'Upload image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) setPendingPhoto(f);
                  }}
                />
              </label>
              {form.photoUrl && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setForm({ ...form, photoUrl: '' })}>
                  Remove image
                </Button>
              )}
            </div>
            <p className="text-xs text-muted">Image select karne par crop adjust khulega - drag aur zoom kar ke sahi frame banao, phir confirm karo.</p>
            <div className="flex gap-2 pt-1">
              <Button type="submit" loading={busy} disabled={photoBusy}>
                Save changes
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </form>
          {pendingPhoto && (
            <ImageAdjustDialog
              file={pendingPhoto}
              aspect={4 / 3}
              title="Adjust team photo"
              onCancel={() => setPendingPhoto(null)}
              onConfirm={(cropped) => {
                setPendingPhoto(null);
                void uploadPhoto(cropped);
              }}
            />
          )}
        </div>
      )}
    </Card>
  );
}
