'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Move, X, ZoomIn, ZoomOut } from 'lucide-react';
import Button from '@/components/ui/Button';
import {
  clampOffset,
  coverScale,
  initialOffset,
  sourceRect,
  zoomOffset,
  type CropOffset,
} from '@/lib/image-crop';

/**
 * Admin image adjust step (Hateem, 26 Dec 2026), like a profile
 * picture uploader: drag to reposition, zoom slider, crop frame in
 * the exact aspect ratio the photo is displayed at. Confirming
 * crops on a canvas and hands back a cropped File, so the existing
 * upload flow is unchanged and the display can never cut the head
 * off again. Reusable for any admin image field: pass the display
 * aspect (width / height) and an output width cap.
 *
 * Keyboard: arrow keys move the photo, + and - zoom, Escape cancels.
 */

const FRAME_WIDTH = 400;

export default function ImageAdjustDialog({
  file,
  aspect,
  title = 'Adjust photo',
  outputWidth = 1200,
  onCancel,
  onConfirm,
}: {
  file: File;
  /** Display aspect ratio, width / height (team card = 4 / 3). */
  aspect: number;
  title?: string;
  /** Cropped output width cap in px (never upscales past the source). */
  outputWidth?: number;
  onCancel: () => void;
  onConfirm: (cropped: File) => void;
}) {
  const frame = { width: FRAME_WIDTH, height: Math.round(FRAME_WIDTH / aspect) };
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<CropOffset>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; startOffset: CropOffset } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    const img = new Image();
    img.onload = () => {
      setNatural({ width: img.naturalWidth, height: img.naturalHeight });
      const scale = coverScale(img.naturalWidth, img.naturalHeight, frame);
      setOffset(initialOffset(img.naturalWidth, img.naturalHeight, frame, scale));
    };
    img.onerror = () => setLoadError('This image could not be opened. Please choose another file.');
    img.src = url;
    return () => URL.revokeObjectURL(url);
    // frame is derived from the aspect prop and fixed for the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  useEffect(() => {
    frameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const baseScale = natural ? coverScale(natural.width, natural.height, frame) : 1;
  const scale = baseScale * zoom;

  const applyZoom = useCallback(
    (nextZoom: number) => {
      if (!natural) return;
      const clamped = Math.min(3, Math.max(1, nextZoom));
      setOffset((prev) =>
        zoomOffset(prev, natural.width, natural.height, frame, baseScale * zoom, baseScale * clamped),
      );
      setZoom(clamped);
    },
    // frame is fixed for the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [natural, baseScale, zoom],
  );

  const nudge = (dx: number, dy: number) => {
    if (!natural) return;
    setOffset((prev) =>
      clampOffset({ x: prev.x + dx, y: prev.y + dy }, natural.width, natural.height, frame, scale),
    );
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startOffset: offset };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !natural) return;
    // The frame may render narrower than FRAME_WIDTH on mobile.
    const rendered = frameRef.current?.clientWidth ?? FRAME_WIDTH;
    const ratio = FRAME_WIDTH / rendered;
    setOffset(
      clampOffset(
        {
          x: drag.startOffset.x + (e.clientX - drag.startX) * ratio,
          y: drag.startOffset.y + (e.clientY - drag.startY) * ratio,
        },
        natural.width,
        natural.height,
        frame,
        scale,
      ),
    );
  };
  const endDrag = () => {
    dragRef.current = null;
  };

  const confirm = async () => {
    if (!natural || !imageUrl) return;
    setBusy(true);
    try {
      const rect = sourceRect(frame, offset, scale);
      const outW = Math.min(outputWidth, Math.round(rect.sw));
      const outH = Math.round(outW / aspect);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available');
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image failed to load'));
        img.src = imageUrl;
      });
      ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, outW, outH);
      const keepPng = file.type === 'image/png';
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, keepPng ? 'image/png' : 'image/jpeg', 0.9),
      );
      if (!blob) throw new Error('Crop failed');
      const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
      onConfirm(
        new File([blob], `${base}-adjusted.${keepPng ? 'png' : 'jpg'}`, {
          type: keepPng ? 'image/png' : 'image/jpeg',
        }),
      );
    } catch {
      setLoadError('The photo could not be cropped. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Theme audit: dark scrim behind the dialog - stays dark in both themes. */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full max-w-md bg-dark-card border border-dark-border rounded-2xl elev-3 p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">{title}</h3>
          <button
            onClick={onCancel}
            aria-label="Cancel photo adjust"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-dark-border text-foreground transition-colors hover:bg-dark-border cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-muted mt-1 flex items-center gap-1.5">
          <Move className="w-4 h-4 shrink-0" />
          Drag the photo to position it, use the slider to zoom. What you see in the frame is exactly what shows on the card.
        </p>

        {loadError ? (
          <p className="text-sm text-red-400 mt-4">{loadError}</p>
        ) : (
          <>
            <div
              ref={frameRef}
              tabIndex={0}
              role="application"
              aria-label="Photo position. Arrow keys move the photo, plus and minus zoom."
              onKeyDown={(e) => {
                const step = e.shiftKey ? 20 : 5;
                if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(step, 0); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); nudge(-step, 0); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); nudge(0, step); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); nudge(0, -step); }
                else if (e.key === '+' || e.key === '=') { e.preventDefault(); applyZoom(zoom + 0.1); }
                else if (e.key === '-') { e.preventDefault(); applyZoom(zoom - 0.1); }
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative mt-4 w-full overflow-hidden rounded-xl border-2 border-primary/60 bg-background cursor-grab active:cursor-grabbing touch-none select-none focus:outline-none focus:border-primary"
              style={{ aspectRatio: `${aspect}` }}
            >
              {imageUrl && natural && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt=""
                  draggable={false}
                  className="absolute max-w-none pointer-events-none"
                  style={{
                    width: `${(natural.width * scale * 100) / FRAME_WIDTH}%`,
                    left: `${(offset.x * 100) / FRAME_WIDTH}%`,
                    top: `${(offset.y * 100) / frame.height}%`,
                  }}
                />
              )}
            </div>

            <div className="mt-4 flex items-center gap-3">
              <ZoomOut className="w-5 h-5 text-muted shrink-0" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                onChange={(e) => applyZoom(Number(e.target.value))}
                aria-label="Zoom photo"
                className="w-full accent-primary"
              />
              <ZoomIn className="w-5 h-5 text-muted shrink-0" />
            </div>
          </>
        )}

        <div className="mt-5 flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void confirm()} loading={busy} disabled={!natural || !!loadError}>
            Use this photo
          </Button>
        </div>
      </div>
    </div>
  );
}
