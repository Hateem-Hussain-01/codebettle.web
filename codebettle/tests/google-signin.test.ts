/**
 * Continue with Google (25 Dec 2026).
 *
 * Custom auth stack (opaque sessions + bcryptjs, no next-auth), so
 * Google sign-in is a server-side OAuth authorization-code flow:
 * start route (state + PKCE, signed httpOnly cookie) -> Google ->
 * callback route (state check, code exchange, id_token verify) ->
 * existing session creation with smart-login landing by DB role.
 *
 * Covered here: env-missing hides the button, state tamper/mismatch
 * rejection, the authorization URL shape, canonical redirect URI,
 * id_token verification (signature/issuer/audience/expiry), linking
 * a verified Google email to the existing account (role from DB,
 * no duplicate), refusing unverified emails, new student creation
 * (verified, no usable password), and referral carry-through
 * (valid code attributes, invalid code never blocks signup).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { createFakeDb, type FakeDb } from './fake-db';
import {
  buildGoogleAuthUrl,
  createPkcePair,
  decodeGoogleOAuthState,
  encodeGoogleOAuthState,
  getGoogleAuthConfig,
  googleRedirectUri,
  publicOrigin,
  isGoogleAuthConfigured,
  statesMatch,
  verifyGoogleIdToken,
  type GoogleProfile,
} from '../lib/google-auth';
import { signInWithGoogleProfile } from '../lib/services/google-auth-service';
import { login } from '../lib/services/auth-service';
import { getUserByEmail } from '../lib/db/users';
import { getUserEmailVerifiedAt } from '../lib/db/email-verifications';
import { createAmbassador, getReferralStatsForAmbassadors } from '../lib/db/ambassadors';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const D = (s: string) => new Date(s);

let fake: FakeDb;
test.beforeEach(() => {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
});
test.afterEach(() => __resetDbClient());

const profile = (over: Partial<GoogleProfile> = {}): GoogleProfile => ({
  sub: 'google-sub-1',
  email: 'learner@example.com',
  emailVerified: true,
  name: 'Test Learner',
  ...over,
});

function seedUser(over: Record<string, unknown> = {}) {
  fake.seed('User', [
    {
      id: 'user-1',
      name: 'Existing User',
      email: 'learner@example.com',
      passwordHash: 'x',
      role: 'student',
      isAdmin: false,
      isTeacher: false,
      status: 'active',
      joinedAt: D('2026-01-01'),
      ...over,
    },
  ]);
}

// ---------------------------------------------------------------------------
// Env gating: missing vars hide the button and refuse the flow.
// ---------------------------------------------------------------------------

test('google config: both env vars required, blanks do not count', () => {
  assert.equal(getGoogleAuthConfig({}), null);
  assert.equal(getGoogleAuthConfig({ GOOGLE_CLIENT_ID: 'id' }), null);
  assert.equal(getGoogleAuthConfig({ GOOGLE_CLIENT_SECRET: 'secret' }), null);
  assert.equal(getGoogleAuthConfig({ GOOGLE_CLIENT_ID: ' ', GOOGLE_CLIENT_SECRET: 'secret' }), null);
  assert.deepEqual(
    getGoogleAuthConfig({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }),
    { clientId: 'id', clientSecret: 'secret' },
  );
  assert.equal(isGoogleAuthConfigured({}), false);
});

test('google button: hidden unless the server enables it, on both forms', () => {
  const loginForm = read('components/auth/LoginForm.tsx');
  const registerForm = read('components/auth/RegisterForm.tsx');
  assert.ok(loginForm.includes('googleEnabled && !adminOnly'), 'login form gates the button (never on admin sign-in)');
  assert.ok(registerForm.includes('googleEnabled'), 'register form gates the button');
  assert.ok(registerForm.includes('referralCode={form.referralCode}'), 'register form carries the typed referral code');
  for (const page of ['app/auth/login/page.tsx', 'app/auth/register/page.tsx']) {
    const src = read(page);
    assert.ok(src.includes('isGoogleAuthConfigured()'), `${page} checks env presence server-side`);
    assert.ok(src.includes('googleEnabled={googleEnabled}'), `${page} passes only the boolean down`);
  }
  const button = read('components/auth/GoogleSignInButton.tsx');
  assert.ok(button.includes('Continue with Google'));
  assert.ok(button.includes('/api/auth/google'));
  // Standing pin: the login form never offers a separate ambassador login.
  assert.ok(!loginForm.includes('Login as Ambassador'));
  assert.ok(!loginForm.includes('/ambassador/login'));
});

// ---------------------------------------------------------------------------
// State cookie + PKCE + authorization URL.
// ---------------------------------------------------------------------------

test('state cookie: signed round-trip, tamper and expiry rejected', () => {
  const payload = {
    state: 'state-abc',
    verifier: 'verifier-xyz',
    referralCode: 'U5W5GK',
    redirect: '/student/dashboard',
    issuedAt: 1_000_000,
  };
  const encoded = encodeGoogleOAuthState(payload, 'test-secret');
  assert.deepEqual(decodeGoogleOAuthState(encoded, 'test-secret', 1_000_500), payload);
  // Wrong secret / tampered body / garbage all fail closed.
  assert.equal(decodeGoogleOAuthState(encoded, 'other-secret', 1_000_500), null);
  assert.equal(decodeGoogleOAuthState(`x${encoded.slice(1)}`, 'test-secret', 1_000_500), null);
  assert.equal(decodeGoogleOAuthState('not-a-cookie', 'test-secret'), null);
  assert.equal(decodeGoogleOAuthState(undefined, 'test-secret'), null);
  // Older than the 10-minute cookie lifetime: expired.
  assert.equal(decodeGoogleOAuthState(encoded, 'test-secret', 1_000_000 + 11 * 60 * 1000), null);
});

test('state mismatch is rejected', () => {
  assert.equal(statesMatch('abc', 'abc'), true);
  assert.equal(statesMatch('abc', 'abd'), false);
  assert.equal(statesMatch('abc', null), false);
  assert.equal(statesMatch('abc', ''), false);
  const callback = read('app/api/auth/callback/google/route.ts');
  assert.ok(callback.includes('statesMatch(stored.state, presentedState)'), 'callback enforces the state check');
});

test('authorization URL: exact redirect URI, scopes, state and PKCE', () => {
  const { verifier, challenge } = createPkcePair();
  assert.ok(verifier.length >= 43);
  const url = new URL(
    buildGoogleAuthUrl({
      clientId: 'client-123',
      redirectUri: 'https://codebettle.com/api/auth/callback/google',
      state: 'state-abc',
      codeChallenge: challenge,
    }),
  );
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('client_id'), 'client-123');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://codebettle.com/api/auth/callback/google');
  assert.equal(url.searchParams.get('scope'), 'openid email profile');
  assert.equal(url.searchParams.get('state'), 'state-abc');
  assert.equal(url.searchParams.get('code_challenge'), challenge);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('response_type'), 'code');
});

test('redirect URI: www canonicalises to the registered apex URI', () => {
  assert.equal(
    googleRedirectUri('https://www.codebettle.com/api/auth/google'),
    'https://codebettle.com/api/auth/callback/google',
  );
  assert.equal(
    googleRedirectUri('https://codebettle.com/api/auth/google'),
    'https://codebettle.com/api/auth/callback/google',
  );
  assert.equal(
    googleRedirectUri('http://localhost:3000/api/auth/google'),
    'http://localhost:3000/api/auth/callback/google',
  );
});

test('redirect URI: behind the Oracle proxy the forwarded host wins over localhost', () => {
  // The app sees http://localhost:3002 behind the reverse proxy;
  // x-forwarded-host carries the real domain (live check 25 Dec).
  const headers = new Headers({ 'x-forwarded-host': 'www.codebettle.com', host: 'localhost:3002' });
  assert.equal(
    googleRedirectUri('http://localhost:3002/api/auth/google', headers),
    'https://codebettle.com/api/auth/callback/google',
  );
  assert.equal(publicOrigin('http://localhost:3002/api/auth/google', headers), 'https://codebettle.com');
  const apex = new Headers({ host: 'codebettle.com' });
  assert.equal(publicOrigin('http://localhost:3002/', apex), 'https://codebettle.com');
  // An unrelated forwarded host never hijacks the origin.
  const evil = new Headers({ 'x-forwarded-host': 'evil.example.com' });
  assert.equal(publicOrigin('http://localhost:3000/', evil), 'http://localhost:3000');
});

// ---------------------------------------------------------------------------
// id_token verification with a locally generated RSA key.
// ---------------------------------------------------------------------------

function makeIdToken(claims: Record<string, unknown>, kid = 'test-kid') {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }) as { n: string; e: string };
  const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const signingInput = `${b64({ alg: 'RS256', kid, typ: 'JWT' })}.${b64(claims)}`;
  const signature = cryptoSign('RSA-SHA256', Buffer.from(signingInput), privateKey).toString('base64url');
  return {
    token: `${signingInput}.${signature}`,
    fetchJwks: async () => ({ keys: [{ kid, kty: 'RSA', n: jwk.n, e: jwk.e }] }),
  };
}

const baseClaims = () => ({
  iss: 'https://accounts.google.com',
  aud: 'client-123',
  exp: Math.floor(Date.now() / 1000) + 3600,
  sub: 'google-sub-1',
  email: 'learner@example.com',
  email_verified: true,
  name: 'Test Learner',
});

test('id_token: valid token yields the profile', async () => {
  const { token, fetchJwks } = makeIdToken(baseClaims());
  const result = await verifyGoogleIdToken(token, 'client-123', { fetchJwks });
  assert.equal(result?.email, 'learner@example.com');
  assert.equal(result?.emailVerified, true);
  assert.equal(result?.name, 'Test Learner');
});

test('id_token: wrong audience, issuer, expiry and bad signature are rejected', async () => {
  const wrongAud = makeIdToken({ ...baseClaims(), aud: 'someone-else' });
  assert.equal(await verifyGoogleIdToken(wrongAud.token, 'client-123', { fetchJwks: wrongAud.fetchJwks }), null);

  const wrongIss = makeIdToken({ ...baseClaims(), iss: 'https://evil.example.com' });
  assert.equal(await verifyGoogleIdToken(wrongIss.token, 'client-123', { fetchJwks: wrongIss.fetchJwks }), null);

  const expired = makeIdToken({ ...baseClaims(), exp: Math.floor(Date.now() / 1000) - 60 });
  assert.equal(await verifyGoogleIdToken(expired.token, 'client-123', { fetchJwks: expired.fetchJwks }), null);

  const good = makeIdToken(baseClaims());
  const tampered = `${good.token.slice(0, -4)}AAAA`;
  assert.equal(await verifyGoogleIdToken(tampered, 'client-123', { fetchJwks: good.fetchJwks }), null);
});

// ---------------------------------------------------------------------------
// Account logic: link, refuse, create, referral.
// ---------------------------------------------------------------------------

test('verified Google email links to the existing account, role from DB, no duplicate', async () => {
  seedUser({ role: 'admin', isAdmin: true, name: 'Admin Person' });
  const result = await signInWithGoogleProfile(profile());
  assert.ok('user' in result, JSON.stringify(result));
  assert.equal(result.created, false);
  assert.equal(result.user.id, 'user-1');
  assert.equal(result.user.role, 'admin', 'admin role comes from the DB record only');
  assert.equal(result.user.isAdmin, true);
  // Still exactly one account for the email, now marked verified.
  assert.equal((await getUserByEmail('learner@example.com'))?.id, 'user-1');
  assert.ok(await getUserEmailVerifiedAt('user-1'));
});

test('unverified Google email never links and never creates', async () => {
  seedUser();
  const linked = await signInWithGoogleProfile(profile({ emailVerified: false }));
  assert.ok('error' in linked, 'existing account must not be linked on an unverified email');

  const created = await signInWithGoogleProfile(
    profile({ email: 'new@example.com', emailVerified: false }),
  );
  assert.ok('error' in created, 'no account is created for an unverified email');
  assert.equal(await getUserByEmail('new@example.com'), null);
});

test('suspended account is refused even with a verified Google email', async () => {
  seedUser({ status: 'suspended' });
  const result = await signInWithGoogleProfile(profile());
  assert.ok('error' in result);
});

test('new Google user becomes a verified student with no usable password', async () => {
  const result = await signInWithGoogleProfile(profile({ email: 'Fresh@Example.com' }));
  assert.ok('user' in result, JSON.stringify(result));
  assert.equal(result.created, true);
  assert.equal(result.user.role, 'student');
  assert.equal(result.user.isAdmin, false);
  assert.equal(result.user.email, 'fresh@example.com');
  assert.ok(await getUserEmailVerifiedAt(result.user.id), 'email counts as verified');
  const stored = await getUserByEmail('fresh@example.com');
  assert.match(stored!.passwordHash, /^\$2[aby]\$12\$/, 'NOT NULL hash filled with an unusable random password');
  // No password the user could type will ever match it.
  assert.equal(await login('fresh@example.com', 'TestPass123'), null);
  assert.equal(await login('fresh@example.com', 'password'), null);
});

test('referral code carries through Google signup and attributes the signup', async () => {
  fake.seed('User', [
    { id: 'amb-user', name: 'Ayesha', email: 'ayesha@example.com', passwordHash: 'x', role: 'student', status: 'active', joinedAt: D('2026-01-01') },
  ]);
  const ambassador = await createAmbassador({ email: 'ayesha@example.com', userId: 'amb-user' });
  const result = await signInWithGoogleProfile(profile({ email: 'referred@example.com' }), {
    referralCode: ambassador.referralCode.toLowerCase(),
  });
  assert.ok('user' in result, JSON.stringify(result));
  const stats = await getReferralStatsForAmbassadors([ambassador.id]);
  assert.equal(stats.get(ambassador.id)?.stats.signups, 1, 'the signup is attributed to the ambassador');
});

test('invalid referral code never blocks Google signup', async () => {
  const result = await signInWithGoogleProfile(profile({ email: 'noref@example.com' }), {
    referralCode: 'ZZZZZZ',
  });
  assert.ok('user' in result, JSON.stringify(result));
  assert.equal(result.created, true);
});
