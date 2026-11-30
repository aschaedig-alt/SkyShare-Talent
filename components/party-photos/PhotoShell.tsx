// The guest-facing frame for party photo uploads: the exec-hunt shell's shape
// (stripe, snowflakes, one centred card column) in the brand's navy and gold
// rather than the hunt's Christmas green. The same deep-navy ground in light and
// dark mode; the cards carry their own dark pair (FESTIVE.card).

export const PHOTO_BUTTON = {
  big: "flex w-full items-center justify-center gap-2 rounded bg-brand-gold px-5 py-4 text-lg font-bold text-brand-lea shadow-lg transition hover:bg-brand-sweet hover:shadow-glow disabled:opacity-60",
  second:
    "flex w-full items-center justify-center gap-2 rounded border-2 border-brand-lea/20 bg-white px-5 py-3 text-base font-semibold text-brand-lea transition hover:shadow-glow disabled:opacity-60 dark:border-white/20 dark:bg-slate-800 dark:text-slate-100"
} as const;

export function PhotoShell({
  logoDataUrl,
  title,
  subtitle,
  children
}: {
  logoDataUrl?: string | null;
  title: string;
  subtitle?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-b from-[#0a2234] via-brand-lea to-[#0a2234] text-white">
      {/* Gold-and-white ribbon across the top */}
      <div
        aria-hidden
        className="h-2 w-full"
        style={{ backgroundImage: "repeating-linear-gradient(135deg, #eaaa00 0 14px, #ffffff 14px 28px)" }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-2 select-none text-center text-2xl opacity-25">
        ❄ ✦ ❄ ✦ ❄ ✦ ❄ ✦ ❄
      </div>
      <main className="relative mx-auto w-full max-w-md px-4 pb-16 pt-8">
        <header className="text-center">
          {logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- workspace logo is a data: URL
            <img src={logoDataUrl} alt="SkyShare" className="mx-auto mb-3 h-8 w-auto brightness-0 invert" />
          ) : (
            <p className="text-sm font-bold text-brand-gold">SkyShare</p>
          )}
          <h1 className="text-3xl font-extrabold tracking-tight">
            <span aria-hidden>📸 </span>
            {title}
          </h1>
          {subtitle ? <p className="mt-1 text-sm font-medium text-brand-gold">{subtitle}</p> : null}
        </header>
        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}
