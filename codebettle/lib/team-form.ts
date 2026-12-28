/**
 * Team member form - the small shareable form at /team-form.
 *
 * It is a normal Forms Builder definition (slug `team-form`) rendered
 * at a clean permanent URL, exactly like /success-story-form renders
 * its dedicated form. Submissions land in Admin > Forms > Team Member
 * Form > Submissions, where the admin can export CSV, delete single
 * submissions, move the form to drafts to close it, or delete the
 * whole form (with its submissions) once the data is collected.
 *
 * This module is the canonical schema: the live FormDefinition row is
 * seeded from it once, and tests pin the field list so the public
 * form always asks for everything Hateem listed. Email and phone are
 * admin-only and never published. Marking a submission reviewed is
 * the approval step (29 Dec 2026): name, title, bio, links and photo
 * publish to the About page team section, and a Trainer also gets an
 * instructor account - see lib/services/team-form-publish.ts. The
 * photo uploads to the private bucket through the generic form
 * upload path (picture variant: JPG/PNG/WebP/GIF, max 5 MB, server
 * re-checked) and is copied to the public team bucket on publish.
 */
import type { FormSchema } from './forms';

export const TEAM_FORM_SLUG = 'team-form';
export const TEAM_FORM_NAME = 'Team Member Form';
export const TEAM_FORM_TYPE = 'team';
export const TEAM_FORM_DESCRIPTION =
  'Tell us about yourself so we can add you to the CodeBettle team page. Your email and phone stay private with the admin team.';

export const TEAM_FORM_SCHEMA: FormSchema = {
  submitButtonText: 'Submit',
  successMessage:
    'Thank you! Your details have been submitted. The CodeBettle team will review them soon.',
  fields: [
    { id: 'fullName', type: 'text', label: 'Full Name', placeholder: 'Your full name', required: true, validation: { maxLength: 120 } },
    { id: 'roleType', type: 'select', label: 'I am joining as', required: true, options: ['Team Member', 'Trainer'] },
    { id: 'roleTitle', type: 'text', label: 'Role / Title', placeholder: 'e.g. Python Instructor, Marketing Director', required: true, validation: { maxLength: 120 } },
    { id: 'courseToTeach', type: 'text', label: 'Course You Will Teach', placeholder: 'e.g. Python Crash Course', required: true, validation: { maxLength: 200 }, showWhen: { fieldId: 'roleType', equals: 'Trainer' } },
    { id: 'teachingExperience', type: 'textarea', label: 'Teaching Experience', placeholder: 'Where and how long have you taught? Students, institutes, online or in person.', required: true, validation: { maxLength: 1500 }, showWhen: { fieldId: 'roleType', equals: 'Trainer' } },
    { id: 'email', type: 'email', label: 'Email', placeholder: 'you@example.com', required: true, validation: { maxLength: 200 } },
    { id: 'phone', type: 'tel', label: 'Phone / WhatsApp', placeholder: '+92 3xx xxxxxxx', required: true, validation: { maxLength: 40 } },
    { id: 'linkedinUrl', type: 'text', label: 'LinkedIn Link', placeholder: 'https://www.linkedin.com/in/your-name', required: false, validation: { maxLength: 300 } },
    { id: 'city', type: 'text', label: 'City', placeholder: 'Your city', required: false, validation: { maxLength: 120 } },
    { id: 'education', type: 'text', label: 'Education', placeholder: 'e.g. BS Computer Science, UAF', required: false, validation: { maxLength: 300 } },
    { id: 'shortBio', type: 'textarea', label: 'Short Bio (2-3 lines)', placeholder: 'A short introduction about yourself for the team page.', required: true, validation: { maxLength: 600 } },
    { id: 'skills', type: 'textarea', label: 'Skills', placeholder: 'Your main skills, separated by commas', required: false, validation: { maxLength: 600 } },
    { id: 'experience', type: 'textarea', label: 'Experience / Achievements', placeholder: 'Your experience and notable achievements', required: false, validation: { maxLength: 1500 } },
    { id: 'otherProfileLinks', type: 'textarea', label: 'Other Profile Links', placeholder: 'GitHub, portfolio, Instagram or any other profile links, one per line', required: false, validation: { maxLength: 1000 } },
    { id: 'photo', type: 'file', label: 'Photo', required: false, uploadVariant: 'picture' },
  ],
};
