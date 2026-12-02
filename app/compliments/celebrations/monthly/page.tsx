import { headers } from "next/headers";
import { getCelebrationMonth } from "@/lib/data/celebration-month";
import {
  currentBirthdays,
  getDraft,
  getLastCheck,
  getRuns,
  monthKeyOf,
  mountainNow,
  nextMonth,
  parseMonthKey,
  renderDraftEmail,
  rosterDrift
} from "@/lib/celebrations/monthly-email";
import { ensureCelebrationShareToken } from "@/lib/celebrations/share-link";
import { MonthlyEmailReview } from "@/components/celebrations/MonthlyEmailReview";

export const dynamic = "force-dynamic";
// "Make the draft" draws the animated banner (~10 seconds).
export const maxDuration = 60;

/**
 * Compliments → Celebrations → Monthly birthday email. Where HR reads the
 * month's draft, edits the subject and opening line, sends themselves a test,
 * and approves it. Approved = it sends itself on the 1st at 9am Mountain.
 * (Access: the Compliments layout's People-module gate; the buttons re-check
 * for ADMIN/RECRUITER in actions.ts.)
 */
export default async function MonthlyEmailPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: param } = await searchParams;
  const now = mountainNow();
  const nm = nextMonth(now.year, now.month);
  const thisKey = monthKeyOf(now.year, now.month);
  const nextKey = monthKeyOf(nm.year, nm.month);
  // Default: next month once its draft season starts (the 20th), else this month.
  const selected = param && parseMonthKey(param) ? param : now.day >= 20 ? nextKey : thisKey;
  const { year, month } = parseMonthKey(selected)!;

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = host ? `${proto}://${host}` : "";

  const [draft, live, health, runs, lastCheck, token] = await Promise.all([
    getDraft(selected),
    currentBirthdays(year, month),
    getCelebrationMonth(year, month),
    getRuns(),
    getLastCheck(),
    ensureCelebrationShareToken()
  ]);
  // The preview uses THIS site's address so the banner shows here even before a
  // deploy; the real email always points at the live site.
  const rendered = draft ? await renderDraftEmail(draft, origin) : null;
  const drift = draft ? rosterDrift(draft, live.people) : null;

  return (
    <MonthlyEmailReview
      monthKey={selected}
      monthName={live.monthName}
      year={year}
      months={[
        { key: thisKey, label: `${new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(now.year, now.month - 1, 1)))} ${now.year}` },
        { key: nextKey, label: `${new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(nm.year, nm.month - 1, 1)))} ${nm.year}` }
      ]}
      draft={draft}
      livePeople={live.people}
      drift={drift}
      emailHtml={rendered?.html ?? null}
      pageHref={`/celebrate/${selected}?t=${encodeURIComponent(token)}`}
      missingBirthdays={health.missingBirthday.length}
      roster={health.roster}
      runs={runs.slice(0, 8)}
      lastCheck={lastCheck}
    />
  );
}
