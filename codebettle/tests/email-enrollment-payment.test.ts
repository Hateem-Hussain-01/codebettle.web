import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enrollmentReceivedEmail,
  paymentVerifiedEmail,
} from '../lib/email/templates';
import { whatsappGroupUrlSchema } from '../lib/api-schemas';

const EM_DASH = '—';
const EN_DASH = '–';

const ENROLLMENT = {
  studentName: 'Muhammad Hateem Hussain',
  studentEmail: 'mhateemjutt1412@gmail.com',
  studentPhone: '0300 1234567',
  courseTitle: 'Python Crash Course',
};

const PAYMENT = {
  studentName: 'Muhammad Hateem Hussain',
  courseTitle: 'Python Crash Course',
  studentPhone: '0300 1234567',
  whatsappGroupUrl: 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
};

test('enrollment received: badge, greeting spacing, summary card, next steps, note box', () => {
  const t = enrollmentReceivedEmail(ENROLLMENT);
  assert.equal(t.subject, 'Enrollment Received - CodeBettle');
  assert.ok(t.html.includes('ENROLLMENT RECEIVED'), 'green badge');
  // Greeting: no space before the comma (screenshot spacing fixed).
  assert.ok(t.html.includes('Hello Muhammad Hateem Hussain,'), 'greeting');
  assert.ok(!t.html.includes('Hussain ,'), 'no space before comma');
  assert.ok(t.html.includes('Enrollment Summary'), 'summary card title');
  assert.ok(t.html.includes('Full Name') && t.html.includes('Email Address'));
  assert.ok(t.html.includes('Phone Number') && t.html.includes('0300 1234567'));
  assert.ok(t.html.includes('Course Enrolled') && t.html.includes('Python Crash Course'));
  assert.ok(t.html.includes('What Happens Next?'));
  assert.ok(t.html.includes('confirmation email'));
  assert.ok(t.html.includes('Please Note') && t.html.includes('48 hours'));
  assert.ok(t.html.includes('Contact Us on WhatsApp'));
  assert.ok(t.html.includes('https://wa.me/923055261893'), 'verified support WhatsApp');
  assert.ok(t.html.includes('details mentioned above are incorrect'));
  assert.ok(t.html.includes('Kind regards,') && t.html.includes('Team CodeBettle'));
  assert.ok(t.html.includes('Stay Connected With CodeBettle'), 'navy footer');
  assert.ok(t.html.includes('www.codebettle.com'));
  assert.ok(t.html.includes('instagram.com/codebettle'), 'verified Instagram');
  assert.ok(t.text.includes('Hello Muhammad Hateem Hussain,'));
  assert.ok(t.text.includes('Course Enrolled: Python Crash Course'));
});

test('enrollment received: phone row omitted when no phone on record', () => {
  const t = enrollmentReceivedEmail({ ...ENROLLMENT, studentPhone: undefined });
  assert.ok(!t.html.includes('Phone Number'), 'no blank phone row');
  assert.ok(!t.text.includes('Phone Number'));
});

test('payment verified: badge, greeting spacing, confirmation card, group join, instructions', () => {
  const t = paymentVerifiedEmail(PAYMENT);
  assert.equal(t.subject, 'Payment Verified - CodeBettle');
  assert.ok(t.html.includes('PAYMENT VERIFIED'), 'green badge');
  // Greeting: space after the comma (screenshot spacing fixed).
  assert.ok(t.html.includes('Congratulations, Muhammad Hateem Hussain'), 'greeting');
  assert.ok(!t.html.includes('Congratulations,Muhammad'), 'space after comma');
  assert.ok(t.html.includes('successfully verified'));
  assert.ok(t.html.includes('Enrollment Confirmation'));
  assert.ok(t.html.includes('ENROLLED COURSE') && t.html.includes('Python Crash Course'));
  assert.ok(t.html.includes('Payment Status') && t.html.includes('Verified'));
  assert.ok(t.html.includes('Enrollment Status') && t.html.includes('Confirmed'));
  assert.ok(t.html.includes('Join Your Course WhatsApp Group'));
  assert.ok(t.html.includes('Join Course WhatsApp Group'));
  assert.ok(t.html.includes(PAYMENT.whatsappGroupUrl), 'group invite link');
  assert.ok(t.html.includes('Important Instructions'));
  assert.ok(t.html.includes('0300 1234567'), 'student phone in instructions');
  assert.ok(t.html.includes('A Quick Reminder') && t.html.includes('personal use only'));
  assert.ok(t.html.includes('Contact WhatsApp Support'));
  assert.ok(t.html.includes('Visit Our Website'));
  assert.ok(t.html.includes('Stay Connected With CodeBettle'));
  assert.ok(t.text.includes(`Join Course WhatsApp Group: ${PAYMENT.whatsappGroupUrl}`));
});

test('payment verified: no group link means no join section, support path instead', () => {
  const t = paymentVerifiedEmail({ ...PAYMENT, whatsappGroupUrl: undefined });
  assert.ok(!t.html.includes('Join Course WhatsApp Group'), 'no join button without a link');
  assert.ok(!t.html.includes('chat.whatsapp.com'), 'never a guessed invite link');
  assert.ok(!t.html.includes('A Quick Reminder'), 'no personal-use reminder without a link');
  assert.ok(t.html.includes('Contact WhatsApp Support'), 'support button stays');
  assert.ok(t.html.includes('Enrollment Confirmation'), 'confirmation card stays');
});

test('both templates: dark + gold, embedded images only, no em/en dash', () => {
  for (const t of [enrollmentReceivedEmail(ENROLLMENT), paymentVerifiedEmail(PAYMENT)]) {
    assert.ok(!t.html.includes(EM_DASH) && !t.text.includes(EM_DASH), 'no em dash');
    assert.ok(!t.html.includes(EN_DASH) && !t.text.includes(EN_DASH), 'no en dash');
    assert.ok(!/<img[^>]+src="https?:/.test(t.html), 'no external image URLs');
    assert.ok(t.html.includes('data:image/'), 'embedded header/icons');
    assert.ok(t.html.includes('#F5C518'), 'gold accent');
    assert.ok(t.html.includes('#0B1F3A'), 'navy footer');
  }
});

test('both templates: student-controlled values are HTML-escaped', () => {
  const evil = '<script>alert(1)</script>';
  const a = enrollmentReceivedEmail({ ...ENROLLMENT, studentName: evil });
  const b = paymentVerifiedEmail({ ...PAYMENT, courseTitle: evil });
  assert.ok(!a.html.includes('<script>alert'), 'name escaped');
  assert.ok(!b.html.includes('<script>alert'), 'course escaped');
});

test('whatsappGroupUrlSchema: invite links only, null clears', () => {
  assert.equal(
    whatsappGroupUrlSchema.parse('https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv'),
    'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
  );
  assert.equal(whatsappGroupUrlSchema.parse(null), null);
  assert.equal(whatsappGroupUrlSchema.parse(undefined), undefined);
  assert.throws(() => whatsappGroupUrlSchema.parse('https://evil.example/group'));
  assert.throws(() => whatsappGroupUrlSchema.parse('javascript:alert(1)'));
});

// ---------------------------------------------------------------------------
// Emailed-link base URL (25 Dec 2026 localhost bug): verification links
// reached students as https://localhost:3002/... because the request
// origin behind the proxy is the app server's internal address.
// ---------------------------------------------------------------------------
import { getAppBaseUrl, isInternalOrigin } from '../lib/email/resend';

function withEnv(value: string | undefined, fn: () => void) {
  const previous = process.env.NEXT_PUBLIC_APP_URL;
  if (value === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = value;
  try {
    fn();
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous;
  }
}

test('getAppBaseUrl: internal origin + env set uses the env URL', () => {
  withEnv('https://codebettle.com', () => {
    assert.equal(getAppBaseUrl('https://localhost:3002'), 'https://codebettle.com');
    assert.equal(getAppBaseUrl('http://127.0.0.1:3002'), 'https://codebettle.com');
  });
});

test('getAppBaseUrl: internal origin + no env falls back to the canonical domain', () => {
  withEnv(undefined, () => {
    assert.equal(getAppBaseUrl('https://localhost:3002'), 'https://codebettle.com');
    assert.equal(getAppBaseUrl('http://192.168.1.10:3002'), 'https://codebettle.com');
    assert.equal(getAppBaseUrl(), 'https://codebettle.com');
  });
});

test('getAppBaseUrl: public origin respected, env still wins', () => {
  withEnv(undefined, () => {
    assert.equal(
      getAppBaseUrl('https://codebettle-web.vercel.app'),
      'https://codebettle-web.vercel.app',
    );
  });
  withEnv('https://codebettle.com/', () => {
    assert.equal(getAppBaseUrl('https://codebettle-web.vercel.app'), 'https://codebettle.com');
  });
});

test('isInternalOrigin: loopback, private IPs and bare hosts are internal', () => {
  for (const origin of [
    'https://localhost:3002',
    'http://127.0.0.1:3002',
    'http://10.0.0.5',
    'http://172.16.0.9:3002',
    'http://192.168.0.2',
    'http://codebettle-zass-vcn:3002',
    'not a url',
  ]) {
    assert.equal(isInternalOrigin(origin), true, origin);
  }
  for (const origin of ['https://codebettle.com', 'https://www.codebettle.com']) {
    assert.equal(isInternalOrigin(origin), false, origin);
  }
});
