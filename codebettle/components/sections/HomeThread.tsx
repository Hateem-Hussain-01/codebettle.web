'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Gold thread (Hateem, 28 Dec 2026): a solid gold line that starts
 * after the hero, emerging from the "Our learners work with"
 * marquee, draws down the left side as the visitor scrolls, lights
 * a glowing dot at each section, and ties a knot at the Register
 * for Batch 10 button. No dashed guide line, no text on the line.
 * Purely decorative: aria-hidden, pointer-events-none, and it
 * respects prefers-reduced-motion by showing the full thread.
 */
interface Dot { x: number; y: number }
interface Geometry { width: number; height: number; path: string; dots: Dot[]; knot: Dot | null }

export default function HomeThread() {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const main = svgRef.current?.parentElement;
    if (!main) return;
    let raf = 0;

    const measure = () => {
      const mainRect = main.getBoundingClientRect();
      const start = document.getElementById('thread-start');
      const knotEl = document.getElementById('thread-knot');
      if (!start) return;
      const railX = window.innerWidth < 640 ? 14 : 30;
      const startRect = start.getBoundingClientRect();
      // Start BELOW the marquee (Hateem, 28 Dec 2026): the thread
      // must never cross or cut the "Our learners work with" label,
      // so it emerges from under the marquee's bottom edge instead
      // of sweeping across its vertical centre.
      const startY = startRect.bottom - mainRect.top + 4;
      const startX = railX + 64;
      const knotRect = knotEl?.getBoundingClientRect();
      const knot = knotRect
        ? { x: knotRect.left - mainRect.left + knotRect.width / 2, y: knotRect.top - mainRect.top }
        : null;
      const endY = knot ? knot.y : mainRect.height - 80;
      // Recapzo-style gentle weave (Hateem, 28 Dec 2026): not a
      // straight rail all the way down. The thread stays on the
      // left rail, curves slightly right into the middle sections
      // (courses / How It Works), then returns to the rail before
      // the knot. Slight curve only, never across body text, and
      // only a few dots instead of one per section.
      const curveX = window.innerWidth < 640 ? 42 : 88;
      const after = Array.from(main.querySelectorAll('section'))
        .map((s) => s.getBoundingClientRect())
        .filter((r) => r.top - mainRect.top > startY + 40 && r.top - mainRect.top < endY - 40);
      const courses = after[1];
      const howItWorks = after[2];
      const apexY = courses
        ? courses.top - mainRect.top + courses.height * 0.45
        : startY + (endY - startY) * 0.38;
      const returnY = howItWorks
        ? howItWorks.top - mainRect.top + Math.min(160, howItWorks.height * 0.3)
        : startY + (endY - startY) * 0.55;
      const points: Dot[] = [
        { x: startX, y: startY },
        { x: railX, y: startY + 110 },
        { x: railX, y: Math.max(startY + 160, apexY - 340) },
        { x: curveX, y: apexY },
        { x: railX, y: returnY },
        { x: railX, y: endY - 70 },
      ];
      if (knot) points.push(knot);
      else points.push({ x: railX, y: endY });
      // Smooth S-curves between waypoints: vertical control points
      // keep the line flowing left-right without sharp corners.
      let path = `M ${points[0].x} ${points[0].y}`;
      for (let i = 1; i < points.length; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        const dy = Math.max(30, (p1.y - p0.y) / 2);
        path += ` C ${p0.x} ${p0.y + dy}, ${p1.x} ${p1.y - dy}, ${p1.x} ${p1.y}`;
      }
      const dots: Dot[] = [
        { x: curveX, y: apexY },
        { x: railX, y: returnY },
        { x: railX, y: endY - 70 },
      ];
      setGeo({ width: mainRect.width, height: mainRect.height, path, dots, knot });
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = pathRef.current;
        if (!el || !geo) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          setProgress(1);
          return;
        }
        const rect = main.getBoundingClientRect();
        const start = document.getElementById('thread-start');
        const knotEl = document.getElementById('thread-knot');
        if (!start) return;
        const startY = start.getBoundingClientRect().top - rect.top;
        const endY = knotEl ? knotEl.getBoundingClientRect().top - rect.top : rect.height;
        const viewportLine = window.innerHeight * 0.62 - rect.top;
        const p = Math.min(1, Math.max(0, (viewportLine - startY) / Math.max(1, endY - startY)));
        setProgress(p);
      });
    };

    measure();
    const t = setTimeout(measure, 600);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll);
    };
    // geo is read for the path length guard only; re-measuring on
    // every geo change would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo?.height]);

  const length = 1000;
  const drawnY = geo ? geo.height * progress : 0;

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
          {geo.dots.map((d, i) => {
            const active = drawnY >= d.y - 200 || progress >= 1;
            return (
              <circle
                key={i}
                cx={d.x}
                cy={d.y}
                r={active ? 5 : 3.5}
                fill={active ? 'var(--color-primary, #f5c518)' : 'transparent'}
                stroke="var(--color-primary, #f5c518)"
                strokeWidth="1.5"
                opacity={active ? 1 : 0.35}
                style={active ? { filter: 'drop-shadow(0 0 8px rgba(245,197,24,0.8))' } : undefined}
              />
            );
          })}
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
