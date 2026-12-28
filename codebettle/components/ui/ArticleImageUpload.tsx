'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react';

/**
 * Styled article image picker (Hateem, 28 Dec 2026).
 * Replaces the plain browser file text with a gold
 * Upload Article Image button, a live preview with the file
 * name, and Change / Remove actions.
 */
export default function ArticleImageUpload({
  file,
  onChange,
  required = false,
  hint = 'JPG, PNG, WebP or GIF, max 5 MB',
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  required?: boolean;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(next: File | null) {
    onChange(next);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
      {file && preview ? (
        <div className="overflow-hidden rounded-xl border border-dark-border bg-background">
          {/* Local object-URL preview of the chosen file. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Article image preview" className="h-44 w-full object-cover" />
          <div className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-sm text-foreground" title={file.name}>
              {file.name}
            </span>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dark-border px-3 py-2 text-sm font-semibold text-foreground hover:border-primary/60"
            >
              <RefreshCw className="h-4 w-4" /> Change image
            </button>
            <button
              type="button"
              onClick={() => pick(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-2 text-sm font-semibold text-foreground hover:border-red-500/70"
            >
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-dark-border bg-background px-4 py-5 text-center">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-ink transition-colors hover:bg-primary-dark"
          >
            <ImagePlus className="h-5 w-5" /> Upload Article Image{required ? ' *' : ''}
          </button>
          <p className="mt-2 text-xs text-muted">{hint}</p>
        </div>
      )}
    </div>
  );
}
