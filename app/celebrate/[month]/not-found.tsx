// Shown when a celebration link has no valid token (rotated, cut short, or the
// bare URL) or names a month with no birthday email. Status is 200, not 404 — see
// app/welcome/not-found.tsx for why; the page's robots tag carries the noindex.
export default function CelebrateLinkNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-gold">SkyShare birthdays</p>
      <h1 className="mt-2 text-2xl font-semibold text-brand-lea dark:text-slate-100">This link isn’t valid</h1>
      <p className="mt-3 text-sm leading-relaxed text-brand-grey dark:text-slate-400">
        The celebration link may have expired, or the address was cut short. Open it again from this month’s birthday
        email.
      </p>
    </main>
  );
}
