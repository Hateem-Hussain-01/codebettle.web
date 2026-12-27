'use client';

import { motion, useScroll, useSpring } from 'framer-motion';

/**
 * Reading progress bar pinned to the top of the article page
 * (Blog Option C Editorial Split, Hateem 28 Dec 2026). Gold bar
 * grows as the reader scrolls; spring-smoothed, theme-safe.
 */
export default function ReadingProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[60] h-1 origin-left bg-primary"
    />
  );
}
