/**
 * Pure crop math for the admin image adjust dialog (Hateem,
 * 26 Dec 2026). The dialog shows the image inside a fixed-aspect
 * frame (the same aspect the photo is displayed at, e.g. the 4/3
 * team card), lets the admin drag to reposition and zoom, then
 * crops on a canvas so the uploaded file matches the display
 * exactly - no more heads cut off by object-fit cover.
 *
 * Model: the image is drawn at `scale` (frame px per image px) with
 * its top-left corner at `offset` relative to the frame. Scale is
 * at least the cover scale, so the frame is always fully covered
 * and the offset clamps to [frame - displayed, 0] on each axis.
 */

export interface CropFrame {
  width: number;
  height: number;
}

export interface CropOffset {
  x: number;
  y: number;
}

export interface SourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** Smallest scale at which the image still covers the whole frame. */
export function coverScale(naturalWidth: number, naturalHeight: number, frame: CropFrame): number {
  return Math.max(frame.width / naturalWidth, frame.height / naturalHeight);
}

/** Keep the image covering the frame: offset never leaves a gap. */
export function clampOffset(
  offset: CropOffset,
  naturalWidth: number,
  naturalHeight: number,
  frame: CropFrame,
  scale: number,
): CropOffset {
  const minX = frame.width - naturalWidth * scale;
  const minY = frame.height - naturalHeight * scale;
  return {
    x: Math.min(0, Math.max(minX, offset.x)),
    y: Math.min(0, Math.max(minY, offset.y)),
  };
}

/**
 * Starting position: horizontally centred, vertically biased to the
 * top (12 percent focal point, same as the team card object-position)
 * so a portrait photo starts with the head in frame, not cut off.
 */
export function initialOffset(
  naturalWidth: number,
  naturalHeight: number,
  frame: CropFrame,
  scale: number,
): CropOffset {
  return clampOffset(
    {
      x: (frame.width - naturalWidth * scale) / 2,
      y: (frame.height - naturalHeight * scale) * 0.12,
    },
    naturalWidth,
    naturalHeight,
    frame,
    scale,
  );
}

/**
 * Zoom while keeping the frame centre pointing at the same spot of
 * the image, then clamp so no gap appears at the edges.
 */
export function zoomOffset(
  offset: CropOffset,
  naturalWidth: number,
  naturalHeight: number,
  frame: CropFrame,
  oldScale: number,
  newScale: number,
): CropOffset {
  const centreImageX = (frame.width / 2 - offset.x) / oldScale;
  const centreImageY = (frame.height / 2 - offset.y) / oldScale;
  return clampOffset(
    {
      x: frame.width / 2 - centreImageX * newScale,
      y: frame.height / 2 - centreImageY * newScale,
    },
    naturalWidth,
    naturalHeight,
    frame,
    newScale,
  );
}

/** The rectangle of the original image visible inside the frame. */
export function sourceRect(frame: CropFrame, offset: CropOffset, scale: number): SourceRect {
  return {
    sx: -offset.x / scale,
    sy: -offset.y / scale,
    sw: frame.width / scale,
    sh: frame.height / scale,
  };
}
