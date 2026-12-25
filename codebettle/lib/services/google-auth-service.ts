/**
 * Google sign-in account logic: given a VERIFIED Google profile
 * (lib/google-auth.ts checked the id_token signature and claims),
 * link it to an existing account or create a new student account.
 *
 * Rules (25 Dec 2026):
 * - Linking happens ONLY when Google says email_verified is true.
 *   An unverified Google email never links to (or creates) an
 *   account - that would let anyone who can register an unverified
 *   address at Google take over the matching CodeBettle account.
 * - An existing account keeps its role and capabilities exactly as
 *   stored in the DB: signing in with Google using an admin email
 *   gets the admin role only because the DB says so, never because
 *   Google said anything. No duplicate account is created.
 * - A new Google user becomes a student with a verified email and
 *   NO usable password: User.passwordHash is NOT NULL in the schema,
 *   so it is filled with a bcrypt hash of 48 random bytes that
 *   nobody knows. Password login is impossible until the user sets
 *   a password through the normal reset flow. (No schema migration
 *   needed, and no live-DB change.)
 * - A referral code carried through the flow is resolved with the
 *   same server-side rules as the register form (ambassador first,
 *   then team; self-referral refused). An invalid code never blocks
 *   Google signup - it is simply not applied, because by callback
 *   time there is no form left to send the user back to.
 */
import { randomBytes } from 'node:crypto';
import { hashPassword, normalizeEmail } from '../security';
import { createUser, getUserByEmail } from '../db/users';
import { markUserEmailVerified } from '../db/email-verifications';
import { linkUnlinkedApplicationsToUser } from '../db/applications';
import {
  attributeSignupToAmbassador,
  linkAmbassadorToUserByEmail,
  resolveReferralForSignup,
} from '../db/ambassadors';
import { linkTeamAccessToUserByEmail } from '../db/team';
import { attributeSignupToTeamMember, resolveTeamReferralForSignup } from '../db/team-credits';
import { logAudit } from '../db/audit';
import { normalizeReferralCode } from '../referral';
import type { GoogleProfile } from '../google-auth';
import { toSessionUser, type SessionUser } from './auth-service';

export type GoogleSignInResult =
  | { user: SessionUser; created: boolean; referralApplied: boolean }
  | { error: string };

export async function signInWithGoogleProfile(
  profile: GoogleProfile,
  options: { referralCode?: string } = {},
): Promise<GoogleSignInResult> {
  const email = normalizeEmail(profile.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Google did not share a valid email address.' };
  }
  // The one hard gate: no verified email, no link, no new account.
  if (!profile.emailVerified) {
    return {
      error:
        'Your Google email address is not verified, so we cannot sign you in with Google. Please sign in with your email and password instead.',
    };
  }

  const existing = await getUserByEmail(email);
  if (existing) {
    if (existing.status === 'suspended') {
      return { error: 'This account has been suspended. Please contact CodeBettle support.' };
    }
    // Google proved ownership of the address, so the account email
    // counts as verified from now on. Best-effort.
    try {
      await markUserEmailVerified(existing.id);
    } catch (e) {
      console.error('Failed to mark email verified on Google sign-in', e);
    }
    // Same ambassador linking as password login: an ambassador
    // approved before their account existed gets their dashboard.
    try {
      await linkAmbassadorToUserByEmail(existing.email, existing.id);
    } catch (e) {
      console.error('Failed to link ambassador account on Google sign-in', e);
    }
    await logAudit({
      actorId: existing.id,
      action: 'user.login.google',
      entity: 'user',
      entityId: existing.id,
    });
    // Role/capabilities come from the DB record only.
    return { user: toSessionUser(existing), created: false, referralApplied: false };
  }

  // New account: a plain student, email already verified by Google.
  const name = profile.name?.trim() || email.split('@')[0];
  const unusablePasswordHash = await hashPassword(randomBytes(48).toString('base64'));
  const user = await createUser({
    name,
    email,
    passwordHash: unusablePasswordHash,
    role: 'student',
    avatar: profile.picture,
  });
  try {
    await markUserEmailVerified(user.id);
  } catch (e) {
    console.error('Failed to mark email verified on Google signup', e);
  }

  // Referral carry-through: same resolution order as the register
  // route (ambassador code first, then team code), same guards.
  // Invalid or self-referral codes resolve to null and are ignored -
  // they must never block the signup.
  const rawCode = options.referralCode?.trim() ? normalizeReferralCode(options.referralCode) : '';
  let referralApplied = false;
  if (rawCode) {
    try {
      const ambassadorId = await resolveReferralForSignup(rawCode, email);
      if (ambassadorId) {
        referralApplied = await attributeSignupToAmbassador(ambassadorId, user.id);
      } else {
        const teamAccessId = await resolveTeamReferralForSignup(rawCode, email);
        if (teamAccessId) {
          referralApplied = await attributeSignupToTeamMember(teamAccessId, user.id);
        }
      }
    } catch (e) {
      console.error('Failed to apply referral code on Google signup', e);
    }
  }

  // Same best-effort linking as registerUser: pre-signup instructor
  // applications, ambassador row, pre-granted team access.
  try {
    await linkUnlinkedApplicationsToUser(email, user.id);
  } catch (e) {
    console.error('Failed to link pre-signup instructor applications', e);
  }
  try {
    await linkAmbassadorToUserByEmail(email, user.id);
  } catch (e) {
    console.error('Failed to link ambassador account on Google signup', e);
  }
  try {
    await linkTeamAccessToUserByEmail(email, user.id);
  } catch (e) {
    console.error('Failed to link team access on Google signup', e);
  }

  await logAudit({
    actorId: user.id,
    action: 'user.register.google',
    entity: 'user',
    entityId: user.id,
  });
  const created = await getUserByEmail(email);
  return { user: toSessionUser(created ?? user), created: true, referralApplied };
}
