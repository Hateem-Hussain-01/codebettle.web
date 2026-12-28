import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('admin team member edit (Hateem, 29 Dec 2026)', () => {
  it('Admin > Team lists About members with an Edit button', () => {
    const page = read('app/admin/team/page.tsx');
    assert.match(page, /listTeamMembers\(\)/);
    assert.match(page, /<TeamMembersEditor members=\{teamMembers\} \/>/);
  });

  it('edit modal covers name, title, bio, LinkedIn and cropped image upload', () => {
    const editor = read('app/admin/team/team-members-editor.tsx');
    assert.match(editor, /Edit team member/);
    assert.match(editor, /Full name/);
    assert.match(editor, /Title \/ designation/);
    assert.match(editor, /Short bio/);
    assert.match(editor, /LinkedIn URL/);
    assert.match(editor, /ImageAdjustDialog/);
    assert.match(editor, /success-stories-management\/team\/photo/);
    assert.match(editor, /method: 'PATCH'/);
    assert.match(editor, /Save changes/);
  });
});

describe('team form photo replaces existing card photo', () => {
  it('submitted photo wins over the existing About photo', () => {
    const src = read('lib/services/team-form-publish.ts');
    assert.match(src, /const photoUrl = \(await publishPhoto\(data\)\) \?\? existing\?\.photoUrl;/);
  });
});
