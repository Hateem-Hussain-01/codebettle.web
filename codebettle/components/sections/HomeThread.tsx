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
      const path = knot
        ? `M ${startX} ${startY} C ${railX + 28} ${startY + 8}, ${railX} ${startY + 36}, ${railX} ${startY + 90} L ${railX} ${endY - 70} C ${railX} ${endY - 20}, ${knot.x - 90} ${endY - 6}, ${knot.x} ${knot.y}`
        : `M ${startX} ${startY} C ${railX + 28} ${startY + 8}, ${railX} ${startY + 36}, ${railX} ${startY + 90} L ${railX} ${endY}`;
      const sections = Array.from(main.querySelectorAll('section'));
      const dots = sections
        .map((s) => s.getBoundingClientRect())
        .filter((r) => r.top - mainRect.top > startY + 60 && r.top - mainRect.top < endY - 40)
        .map((r) => ({ x: railX, y: r.top - mainRect.top + 44 }));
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
