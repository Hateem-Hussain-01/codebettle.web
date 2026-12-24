// Temporary Batch 08 certificate request/claim flow removed
// (Hateem, 25 Dec 2026): the public request page, the shared claim
// page, their API routes, the admin "Certificate Requests -
// Temporary" section and the request service are gone. Issued
// Certificate records, personal links (/certificates/<token>),
// verify (including revoked), the download route, QR and the admin
// certificate management (issue/list/revoke) stay untouched. The
// CertificateRequest table and its rows are preserved in the
// database; only the code that served the flow is deleted.
//
// These tests pin both halves: the removed surfaces stay removed,
// and the preserved surfaces stay wired.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const exists = (rel: string) => existsSync(join(root, rel));

test('removed: request/claim pages, API routes and service are deleted', () => {
  for (const rel of [
    'app/certificates/request/page.tsx',
    'app/certificates/claim/page.tsx',
    'app/api/certificates/requests/route.ts',
    'app/api/certificates/claim/route.ts',
    'app/api/admin/certificate-requests/route.ts',
    'app/api/admin/certificate-requests/[id]/approve/route.ts',
    'app/api/admin/certificate-requests/[id]/reject/route.ts',
    'lib/db/certificate-requests.ts',
  ]) {
    assert.equal(exists(rel), false, `${rel} must stay deleted`);
  }
});

test('removed: admin certificates page has no temporary requests section', () => {
  const src = read('app/admin/certificates/certificates-client.tsx');
  assert.ok(!src.includes('Certificate Requests - Temporary'), 'the temporary section heading is gone');
  assert.ok(!src.includes('certificate-requests'), 'no fetch to the removed admin API');
  assert.ok(!src.includes('CertificateRequest'), 'no request type import remains');
  assert.ok(!src.includes('/certificates/request'), 'no link to the removed request page');
  assert.ok(!src.includes('/certificates/claim'), 'no link to the removed claim page');
});

test('removed: old request/claim URLs answer 404, not the invalid-link card', () => {
  // Deleting the static pages makes /certificates/request and
  // /certificates/claim land on the [token] segment; the page must
  // notFound() those reserved words. Real tokens are 32 hex chars.
  const src = read('app/certificates/[token]/page.tsx');
  assert.ok(
    src.includes("if (token === 'request' || token === 'claim') notFound();"),
    'reserved segments must 404',
  );
});

test('preserved: personal link, verify, download and admin management stay wired', () => {
  assert.ok(exists('app/certificates/[token]/page.tsx'), 'personal link page stays');
  assert.ok(exists('app/api/certificates/verify/route.ts'), 'verify route stays');
  assert.ok(exists('app/api/certificates/[id]/download/route.ts'), 'download route stays');
  assert.ok(exists('app/api/admin/certificates/route.ts'), 'admin issue/list route stays');
  assert.ok(exists('app/api/admin/certificates/[id]/revoke/route.ts'), 'admin revoke route stays');

  const admin = read('app/admin/certificates/certificates-client.tsx');
  assert.ok(admin.includes('/api/admin/certificates'), 'admin list/issue fetch stays');
  assert.ok(admin.includes('copyPersonalLink'), 'Copy link stays in the admin list');
  assert.ok(admin.includes('revokeCertificate'), 'revoke stays in the admin list');

  const tokenPage = read('app/certificates/[token]/page.tsx');
  assert.ok(tokenPage.includes('getCertificateByToken'), 'token lookup stays');
  assert.ok(tokenPage.includes('revoked'), 'revoked state stays on the personal link page');
});
