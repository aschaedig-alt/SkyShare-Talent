import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BirthdayCarousel } from "@/components/celebrations/BirthdayCarousel";
import { THEMES } from "@/lib/celebrations/birthday-design";
import { getDraft, mountainNow, parseMonthKey } from "@/lib/celebrations/monthly-email";
import { isValidCelebrationToken } from "@/lib/celebrations/share-link";

// PUBLIC page: the "See the celebration" button in the monthly birthday email
// lands here. Everyone at company@ gets that email, most with no login to this
// app, so the gate is the link token (lib/celebrations/share-link.ts), not a
// session. Bare-rendered by AppShell (no sidebar).
//
// It shows the month's DRAFT SNAPSHOT — the exact list HR approved for the
// email — never a fresh query, so the page and the email always agree.
// Without a valid token, or with no draft for that month, nothing is read and
// the not-found page renders.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SkyShare birthdays",
  robots: { index: false, follow: false }
};

export default async function CelebratePage({
  params,
  searchParams
}: {
  params: Promise<{ month: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ month: monthKey }, { t }] = await Promise.all([params, searchParams]);
  if (!(await isValidCelebrationToken(t))) notFound();
  const parsed = parseMonthKey(monthKey);
  if (!parsed) notFound();
  const draft = await getDraft(monthKey);
  if (!draft) notFound();

  const now = mountainNow();
  const todayDay = now.year === draft.year && now.month === draft.month ? now.day : null;
  const theme = THEMES[draft.month];
  // The page takes the theme's first colour, solid: a June-style gradient with a
  // hard sky/sand stop stretched over a tall window looked like a broken layout.
  const solid = theme.bg.match(/#[0-9a-f]{6}|#[0-9a-f]{3}/i)?.[0] ?? "#0d2c43";

  return (
    <main className="flex min-h-screen items-center" style={{ background: solid, color: theme.ink }}>
      <div className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
        <p className="mb-3 text-center text-xs font-bold uppercase tracking-[0.22em] opacity-80">SkyShare · {draft.monthName} {draft.year}</p>
        <BirthdayCarousel
          month={draft.month}
          monthName={draft.monthName}
          people={draft.people.map((p) => ({ key: p.key, name: p.name, department: p.department, day: p.day }))}
          todayDay={todayDay}
        />
        <p className="mt-6 text-center text-sm font-semibold opacity-90">Happy birthday from all of us at SkyShare!</p>
      </div>
    </main>
  );
}
