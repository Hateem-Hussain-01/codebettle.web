import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeBlogHtml } from '../lib/sanitize';
import { addHeadingIds, blogPlainText } from '../lib/blog-content';
import { blogExcerpt, blogReadTime, validateBlogSubmission } from '../lib/blog-submission';

const RICH =
  '<h2>Start Here</h2><p><strong>bold</strong> <em>italic</em> <u>under</u> ' +
  '<a href="https://codebettle.com">link</a></p>' +
  '<p><img src="https://example.com/a.png" alt="demo" onerror="alert(1)" /></p>' +
  '<ul><li>one</li></ul><ol><li>two</li></ol>' +
  '<pre><code>print(1)</code></pre><blockquote>quoted</blockquote>' +
  '<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>' +
  '<h3>Next Step</h3><script>alert(1)</script><a href="javascript:alert(1)">bad</a>';

test('rich editor markup survives, XSS does not', () => {
  const out = sanitizeBlogHtml(RICH);
  for (const kept of ['<h2>Start Here</h2>', '<strong>bold</strong>', '<em>italic</em>', '<u>under</u>',
    'href="https://codebettle.com"', '<img src="https://example.com/a.png" alt="demo" />',
    '<li>one</li>', '<pre><code>print(1)</code></pre>', '<blockquote>quoted</blockquote>',
    '<table>', '<th>A</th>', '<td>1</td>']) {
    assert.equal(out.includes(kept), true, `${kept} missing in ${out}`);
  }
  assert.equal(out.includes('<script'), false, out);
  assert.equal(out.includes('onerror'), false, out);
  assert.equal(out.includes('javascript:'), false, out);
  assert.equal(out.includes('alert(1)'), false, out);
});

test('non-https inline images are dropped', () => {
  const out = sanitizeBlogHtml('<p>x</p><img src="http://example.com/a.png" /><img src="data:image/png;base64,AAAA" />');
  assert.equal(out.includes('<img'), false, out);
});

test('TOC is built from headings with matching ids', () => {
  const { html, toc } = addHeadingIds(sanitizeBlogHtml(RICH));
  assert.deepEqual(toc.map((t) => t.text), ['Start Here', 'Next Step']);
  assert.deepEqual(toc.map((t) => t.level), [2, 3]);
  for (const item of toc) assert.equal(html.includes(`id="${item.id}"`), true, html);
});

test('excerpt, read time and validation use plain text, not tags', () => {
  assert.equal(blogPlainText('<h2>Hi</h2><p>there &amp; you</p>'), 'Hi there & you');
  assert.equal(blogExcerpt(RICH).includes('<'), false);
  assert.match(blogReadTime(RICH), /min read/);
  assert.equal(
    validateBlogSubmission({ name: 'A', email: 'a@b.com', title: 'T', content: '<p><br /></p>' }),
    'Article text is required',
  );
  assert.equal(
    validateBlogSubmission({ name: 'A', email: 'a@b.com', title: 'T', content: RICH }),
    null,
  );
});

test('writer new/edit and blog submit all use the rich editor', () => {
  const form = readFileSync('components/blog/WriterArticleForm.tsx', 'utf8');
  const submit = readFileSync('app/blog/submit/submit-blog-client.tsx', 'utf8');
  const editor = readFileSync('components/blog/BlogRichEditor.tsx', 'utf8');
  assert.equal(form.includes('BlogRichEditor'), true);
  assert.equal(submit.includes('BlogRichEditor'), true);
  for (const tool of ['Heading 2', 'Heading 3', 'Bold', 'Italic', 'Underline', 'Insert hyperlink',
    'Insert image here', 'Bullet list', 'Numbered list', 'Code block', 'Quote', 'Insert table']) {
    assert.equal(editor.includes(tool), true, tool);
  }
  const article = readFileSync('app/blog/[slug]/page.tsx', 'utf8');
  assert.equal(article.includes('On this page'), true);
  assert.equal(article.includes('addHeadingIds'), true);
});
