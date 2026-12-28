/**
 * Course outline topics - extracted server-side from the course outline
 * PDF (course.outlineUrl) so the public course page can show the real
 * curriculum topics in the left column instead of leaving it empty
 * next to the tall enrolment card.
 *
 * The outline PDFs follow a simple structure:
 *   Phase 1: Foundations
 *   1 Getting Started
 *   • What programming is and why Python
 *   • Variables and basic data types
 *   Project step: ...
 * parseOutlineText turns that into structured modules. Anything that
 * does not parse (no outline, fetch failure, different PDF layout)
 * returns [] and the page falls back to the DB modules/lessons, so a
 * bad outline can never break the course page.
 */

export interface OutlineModule {
  number: number;
  title: string;
  phase: string | null;
  topics: string[];
}

const MODULE_LINE = /^(\d{1,2})\s+(.{3,80})$/;
const PHASE_LINE = /^Phase\s+\d+\s*:\s*(.+)$/i;
const BULLET_LINE = /^[•\-*]\s*(.+)$/;

export function parseOutlineText(text: string): OutlineModule[] {
  const modules: OutlineModule[] = [];
  let phase: string | null = null;
  let current: OutlineModule | null = null;
  let expected = 1;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    // Page footers / headers from the PDF generator.
    if (/^Page \d+$/i.test(line) || / Page \d+$/.test(line)) continue;

    const phaseMatch = line.match(PHASE_LINE);
    if (phaseMatch) {
      phase = line;
      continue;
    }

    const moduleMatch = line.match(MODULE_LINE);
    if (moduleMatch && Number(moduleMatch[1]) === expected && !/^modules?\b/i.test(moduleMatch[2]) && !moduleMatch[2].includes('|')) {
      current = { number: expected, title: moduleMatch[2].trim(), phase, topics: [] };
      modules.push(current);
      expected += 1;
      continue;
    }

    if (!current) continue;
    if (/^Project step:/i.test(line)) continue;

    const bulletMatch = line.match(BULLET_LINE);
    if (bulletMatch) {
      current.topics.push(bulletMatch[1].trim());
      continue;
    }

    // Wrapped bullet continuation (the PDF broke one topic over two
    // lines, e.g. "...suggests a task's" / "category.").
    const last = current.topics[current.topics.length - 1];
    if (last && (/^[a-z]/.test(line) || /[,;:]$/.test(last))) {
      current.topics[current.topics.length - 1] = `${last} ${line}`;
    }
  }

  return modules.filter((m) => m.topics.length > 0);
}

const cache = new Map<string, { at: number; modules: OutlineModule[] }>();
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_PDF_BYTES = 5 * 1024 * 1024;

/**
 * Fetch + parse the outline PDF. Cached in memory for an hour per URL.
 * Returns [] on any failure - the caller falls back to DB modules.
 */
export async function getOutlineModules(outlineUrl: string | null | undefined): Promise<OutlineModule[]> {
  if (!outlineUrl) return [];
  let url: URL;
  try {
    url = new URL(outlineUrl);
  } catch {
    return [];
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return [];

  const hit = cache.get(outlineUrl);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.modules;

  try {
    const res = await fetch(outlineUrl, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: 'application/pdf' },
    });
    if (!res.ok) return [];
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_PDF_BYTES) return [];
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: true });
    const modules = parseOutlineText(text);
    const result = modules.length >= 2 ? modules : [];
    cache.set(outlineUrl, { at: Date.now(), modules: result });
    return result;
  } catch {
    return [];
  }
}
