'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Bold, Italic, Underline, Heading2, Heading3, List, ListOrdered,
  Link2, ImagePlus, Code2, Quote, Table2, Eraser,
} from 'lucide-react';
import { sanitizeBlogHtml } from '@/lib/sanitize';

/**
 * Rich blog editor (Hateem, 28 Dec 2026): headings, bold, italic,
 * underline, hyperlinks, inline images anywhere in the article,
 * lists, code block, quote and table. Uncontrolled contentEditable
 * (same caret-safe pattern as the admin editor); HTML is sanitized
 * on save and again on render, pasted content goes in as plain text.
 * Inline images upload to storage via /api/blog/inline-image and are
 * inserted as hosted URLs, never base64 blobs in the article.
 */
export default function BlogRichEditor({
  initialHtml, onChange, disabled,
}: {
  initialHtml: string;
  onChange: (html: string) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const emit = () => {
    if (!ref.current) return;
    const clean = sanitizeBlogHtml(ref.current.innerHTML);
    lastEmittedRef.current = clean;
    onChange(clean);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = sanitizeBlogHtml(initialHtml);
    if (lastEmittedRef.current !== next) {
      el.innerHTML = next;
      lastEmittedRef.current = next;
    }
  }, [initialHtml]);

  const run = (command: string, value?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, value);
    emit();
  };
  const insert = (html: string) => {
    ref.current?.focus();
    document.execCommand('insertHTML', false, html);
    emit();
  };

  const addLink = () => {
    const url = window.prompt('Link URL (https://...)');
    if (!url) return;
    if (!/^(https?:\/\/|mailto:)/i.test(url.trim())) {
      setError('Link must start with https://, http:// or mailto:');
      return;
    }
    setError('');
    run('createLink', url.trim());
  };

  const addImage = async (file: File) => {
    setError('');
    setUploading(true);
    try {
      const data = new FormData();
      data.set('image', file);
      const res = await fetch('/api/blog/inline-image', { method: 'POST', body: data });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error || 'Image upload failed. Please try again.');
      const safeUrl = json.url.replace(/"/g, '%22');
      insert(`<p><img src="${safeUrl}" alt="" /></p><p><br /></p>`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Image upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const tools = [
    { label: 'H2', title: 'Heading 2', icon: Heading2, action: () => run('formatBlock', 'h2') },
    { label: 'H3', title: 'Heading 3', icon: Heading3, action: () => run('formatBlock', 'h3') },
    { label: 'B', title: 'Bold', icon: Bold, action: () => run('bold') },
    { label: 'I', title: 'Italic', icon: Italic, action: () => run('italic') },
    { label: 'U', title: 'Underline', icon: Underline, action: () => run('underline') },
    { label: 'Link', title: 'Insert hyperlink', icon: Link2, action: addLink },
    { label: uploading ? 'Uploading...' : 'Image', title: 'Insert image here', icon: ImagePlus, action: () => fileRef.current?.click() },
    { label: 'List', title: 'Bullet list', icon: List, action: () => run('insertUnorderedList') },
    { label: '1. List', title: 'Numbered list', icon: ListOrdered, action: () => run('insertOrderedList') },
    { label: 'Code', title: 'Code block', icon: Code2, action: () => insert('<pre><code>Write code here</code></pre><p><br /></p>') },
    { label: 'Quote', title: 'Quote', icon: Quote, action: () => run('formatBlock', 'blockquote') },
    {
      label: 'Table', title: 'Insert table', icon: Table2,
      action: () => insert('<table><thead><tr><th>Heading</th><th>Heading</th></tr></thead><tbody><tr><td>Cell</td><td>Cell</td></tr><tr><td>Cell</td><td>Cell</td></tr></tbody></table><p><br /></p>'),
    },
    { label: 'Clear', title: 'Clear formatting', icon: Eraser, action: () => run('removeFormat') },
  ];

  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-1 rounded-lg border border-dark-border bg-dark-border/30 p-1">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.title}
              type="button"
              title={tool.title}
              aria-label={tool.title}
              disabled={disabled || uploading}
              onMouseDown={(e) => e.preventDefault()}
              onClick={tool.action}
              className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs text-foreground/80 hover:bg-dark-border hover:text-foreground disabled:opacity-50"
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tool.label}</span>
            </button>
          );
        })}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        aria-label="Insert an image into the article"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void addImage(file);
          e.target.value = '';
        }}
      />
      <div
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={emit}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, text);
          emit();
        }}
        data-placeholder="Write your article here..."
        className="min-h-[320px] w-full rounded-lg border border-dark-border bg-background px-4 py-3 leading-relaxed text-foreground outline-none empty:before:text-muted empty:before:content-[attr(data-placeholder)] focus:border-primary/60 [&_a]:text-primary-text [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-primary/60 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h2]:mt-5 [&_h2]:text-2xl [&_h2]:font-black [&_h3]:mt-4 [&_h3]:text-xl [&_h3]:font-bold [&_img]:my-3 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [[&_pre]:bg-black_pre]:bg-ink [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-sm [&_pre]:text-green-300 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-dark-border [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-dark-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-6"
      />
      {error && <p className="mt-1.5 text-xs text-red-300">{error}</p>}
      <p className="mt-1.5 text-xs text-muted">
        Select text, then use the toolbar for headings, bold, italic or a link. Image button inserts a picture at the cursor, anywhere in the article.
      </p>
    </div>
  );
}
