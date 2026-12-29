'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Gold thread (Hateem, 28 Dec 2026): a solid gold line that starts
 * below the "Our learners work with" marquee (never cutting its
 * words), waves gently left-right for the whole page top to
 * bottom, and ties a knot at the Register for Batch 10 button.
 * The wave is very slight: about 20% of the earlier curve, a
 * total swing of roughly 12px on desktop. The glowing head of
 * the thread stays at the centre of the viewport while
 * scrolling, so the line visibly draws as you scroll down and
 * undraws as you scroll back up. At the testimonials carousel
 * the thread passes under the cards (that wrapper is z-40, this
 * svg z-30) and emerges below them, never crossing over a card
 * (Hateem, 29 Dec 2026). No dashed guide line, no text
 * on the line. Purely decorative: aria-hidden,
 * pointer-events-none, and prefers-reduced-motion shows the
 * full thread with no moving head.
 */
interface Dot { x: number; y: number }
interface Geometry {
  width: number;
  height: number;
  path: string;
  startY: number;
  endY: number;
  knot: Dot | null;
}

export default function HomeThread() {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const geoRef = useRef<Geometry | null>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [progress, setProgress] = useState(0);
  const [head, setHead] = useState<Dot | null>(null);

  useEffect(() => {
    const main = svgRef.current?.parentElement;
    if (!main) return;
    let raf = 0;

    // The head stays pinned to the vertical centre of the
    // viewport: find the point on the path whose y matches the
    // centre line, draw up to it, and put the glowing tip there.
    const update = () => {
      const el = pathRef.current;
      const g = geoRef.current;
      if (!el || !g) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setProgress(1);
        setHead(null);
        return;
      }
      const rect = main.getBoundingClientRect();
      const centreY = window.innerHeight / 2 - rect.top;
      if (centreY <= g.startY) {
        setProgress(0);
        setHead(null);
        return;
      }
      const total = el.getTotalLength();
      if (centreY >= g.endY) {
        setProgress(1);
        setHead(g.knot);
        return;
      }
      let lo = 0;
      let hi = total;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (el.getPointAtLength(mid).y < centreY) lo = mid;
        else hi = mid;
      }
      const len = (lo + hi) / 2;
      const point = el.getPointAtLength(len);
      setProgress(total > 0 ? len / total : 0);
      setHead({ x: point.x, y: point.y });
    };

    const measure = () => {
      const mainRect = main.getBoundingClientRect();
      const start = document.getElementById('thread-start');
      const knotEl = document.getElementById('thread-knot');
      if (!start) return;
      const railX = window.innerWidth < 640 ? 14 : 30;
      const startRect = start.getBoundingClientRect();
      // Start BELOW the marquee so the thread never crosses or
      // cuts the "Our learners work with" label.
      const startY = startRect.bottom - mainRect.top + 4;
      const knotRect = knotEl?.getBoundingClientRect();
      const knot = knotRect
        ? { x: knotRect.left - mainRect.left + knotRect.width / 2, y: knotRect.top - mainRect.top }
        : null;
      const endY = knot ? knot.y : mainRect.height - 80;
      // Whole-page gentle wave: alternate a few pixels either
      // side of the rail every ~360px from top to bottom. The
      // amplitude is about 20% of the earlier single curve
      // (58px), so the total left-right swing is ~12px desktop
      // and ~8px mobile: visible, never crossing body text.
      const amplitude = window.innerWidth < 640 ? 4 : 6;
      const points: Dot[] = [{ x: railX, y: startY }];
      let side = 1;
      for (let y = startY + 180; y < endY - 140; y += 360) {
        points.push({ x: railX + side * amplitude, y });
        side = -side;
      }
      // Start the final bend well above the button so it sweeps
      // in as one wide curve, never an L-shaped corner
      // (Hateem, 28 Dec 2026).
      points.push({ x: railX, y: endY - 170 });
      if (knot) points.push(knot);
      else points.push({ x: railX, y: endY });
      // Smooth S-curves between waypoints keep the wave flowing
      // without sharp corners.
      let path = `M ${points[0].x} ${points[0].y}`;
      for (let i = 1; i < points.length; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        if (knot && i === points.length - 1) {
          // Wide rounded sweep into the knot: leave the rail
          // gradually and arrive almost level with the button.
          const c1x = p0.x;
          const c1y = p1.y - 45;
          const c2x = p0.x + (p1.x - p0.x) * 0.45;
          const c2y = p1.y - 8;
          path += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p1.x} ${p1.y}`;
        } else {
          const dy = Math.max(30, (p1.y - p0.y) / 2);
          path += ` C ${p0.x} ${p0.y + dy}, ${p1.x} ${p1.y - dy}, ${p1.x} ${p1.y}`;
        }
      }
      const next: Geometry = { width: mainRect.width, height: mainRect.height, path, startY, endY, knot };
      geoRef.current = next;
      setGeo(next);
      requestAnimationFrame(update);
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    measure();
    const t = setTimeout(measure, 600);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const length = 1000;

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      viewBox={geo ? `0 0 ${geo.width} ${geo.height}` : undefined}
      preserveAspectRatio="none"
    >
      {geo && (
        <>
          <path
            ref={pathRef}
            d={geo.path}
            fill="none"
            stroke="var(--color-primary, #f5c518)"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength={length}
            strokeDasharray={length}
            strokeDashoffset={length * (1 - progress)}
            style={{ filter: 'drop-shadow(0 0 6px rgba(245,197,24,0.55))' }}
          />
          {head && progress > 0 && (
            <g className="thread-head" transform={`translate(${head.x} ${head.y})`}>
              <circle r="13" fill="rgba(245,197,24,0.22)" />
              <circle
                r="5.5"
                fill="var(--color-primary, #f5c518)"
                style={{ filter: 'drop-shadow(0 0 10px rgba(245,197,24,0.95))' }}
              />
              <circle r="2" fill="#fff7d6" />
            </g>
          )}
          {geo.knot && progress > 0.97 && (
            <g transform={`translate(${geo.knot.x} ${geo.knot.y})`}>
              <circle r="7" fill="none" stroke="var(--color-primary, #f5c518)" strokeWidth="2.5" style={{ filter: 'drop-shadow(0 0 8px rgba(245,197,24,0.8))' }} />
              <circle r="2.5" fill="var(--color-primary, #f5c518)" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
