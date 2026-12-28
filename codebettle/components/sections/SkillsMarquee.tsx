'use client';

/**
 * Home marquee strip (Hateem, 28 Dec 2026): fixed labels on both
 * sides, skill pills slide right to left in the middle. Pills
 * emerge from under the right "and more" panel and disappear
 * under the left "Our learners work with" panel. The overlay
 * panels use the section background with a gradient fade edge,
 * so the masking works in light and dark theme. No employer
 * logos or claims are invented - the pills are skills CodeBettle
 * actually teaches.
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
    <section
      id="thread-start"
      aria-label="Our learners work with Python, React, Next.js and more"
      className="overflow-hidden border-y border-dark-border bg-dark-card py-6"
    >
      <div className="group relative">
        {/* Sliding pills, right to left, pause on hover. */}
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

        {/* Left fixed label: pills disappear under this panel. */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-20 flex items-center bg-dark-card pl-4 pr-3 sm:pl-8 sm:pr-5">
          <p className="text-[11px] font-bold leading-tight text-foreground sm:text-base sm:leading-normal">
            <span className="block sm:inline">Our learners</span>{' '}
            <span className="block text-primary-text sm:inline">work with</span>
          </p>
          <div className="absolute inset-y-0 left-full w-10 bg-gradient-to-r from-dark-card to-transparent sm:w-20" />
        </div>

        {/* Right fixed label: pills emerge from under this panel. */}
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 flex items-center bg-dark-card pl-3 pr-4 sm:pl-5 sm:pr-8">
          <div className="absolute inset-y-0 right-full w-10 bg-gradient-to-l from-dark-card to-transparent sm:w-20" />
          <p className="text-[11px] font-bold leading-tight text-primary-text sm:text-base sm:leading-normal">
            and more
          </p>
        </div>
      </div>
    </section>
  );
}
