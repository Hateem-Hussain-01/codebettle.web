'use client';

/**
 * Home hero marquee strip (Hateem, 28 Dec 2026, video reference):
 * a continuous horizontal loop of same-height, same-size pills,
 * pause on hover. No employer logos or claims are invented - the
 * pills are the skills CodeBettle actually teaches. Company names
 * can replace these once Hateem confirms real learner employers.
 */
const SKILLS = [
  'Python',
  'React',
  'Next.js',
  'JavaScript',
  'TypeScript',
  'Node.js',
  'Flutter',
  'Figma',
  'Docker',
  'SQL',
  'Machine Learning',
  'Git & GitHub',
];

export default function SkillsMarquee() {
  const row = [...SKILLS, ...SKILLS];
  return (
    <section aria-label="Skills our learners build" className="border-y border-dark-border bg-dark-card py-6 overflow-hidden">
      <p className="mb-4 text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted">
        Skills our learners build
      </p>
      <div className="group relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-dark-card to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-dark-card to-transparent" />
        <div className="flex w-max animate-[cb-marquee_32s_linear_infinite] gap-3 pr-3 group-hover:[animation-play-state:paused] motion-reduce:animate-none">
          {row.map((skill, i) => (
            <span
              key={`${skill}-${i}`}
              aria-hidden={i >= SKILLS.length}
              className="flex h-12 w-44 shrink-0 items-center justify-center gap-2 rounded-full border border-dark-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary-text"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
              {skill}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
