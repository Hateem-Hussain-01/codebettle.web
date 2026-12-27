/**
 * Instant navigation feedback (Hateem, 28 Dec 2026: navbar tab
 * click takes seconds with nothing happening). Public pages are
 * dynamic (session + database), so the server response takes
 * 1-3s; this skeleton renders immediately on click (and is what
 * Next.js prefetches for dynamic routes) while the page loads.
 * Theme tokens only, so it is correct in light and dark.
 */
export default function Loading() {
  return (
    <main className="min-h-screen bg-background pt-24 pb-24" aria-busy="true" aria-label="Loading page">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
        <div className="mx-auto h-4 w-32 rounded bg-dark-border" />
        <div className="mx-auto mt-4 h-10 w-2/3 max-w-xl rounded bg-dark-border" />
        <div className="mx-auto mt-4 h-4 w-1/2 max-w-md rounded bg-dark-border" />
        <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="rounded-2xl border border-dark-border bg-dark-card p-5">
              <div className="aspect-[4/3] rounded-xl bg-dark-border" />
              <div className="mt-4 h-5 w-3/4 rounded bg-dark-border" />
              <div className="mt-2 h-4 w-1/2 rounded bg-dark-border" />
              <div className="mt-3 h-4 w-full rounded bg-dark-border" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
