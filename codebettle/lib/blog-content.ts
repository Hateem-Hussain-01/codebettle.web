/**
 * Rich blog content helpers (Hateem, 28 Dec 2026): plain-text
 * extraction for excerpt/read-time/word-count, and the "On this
 * page" table of contents built from article headings.
 */
export function blogPlainText(content: string): string {
  return content
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|h2|h3|h4|li|tr|blockquote|pre)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function headingId(text: string, index: number): string {
  const base = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return base ? `${base}-${index + 1}` : `section-${index + 1}`;
}

export interface TocItem { id: string; text: string; level: 2 | 3 }

/** Add ids to h2/h3 headings and return the TOC in document order. */
export function addHeadingIds(html: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const out = html.replace(/<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/gi, (_m, level, _attrs, inner) => {
    const text = blogPlainText(String(inner));
    if (!text) return _m;
    const id = headingId(text, toc.length);
    toc.push({ id, text, level: Number(level) as 2 | 3 });
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });
  return { html: out, toc };
}
