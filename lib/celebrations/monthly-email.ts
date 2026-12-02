import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCelebrationMonth } from "@/lib/data/celebration-month";
import { getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { getChannelId } from "@/lib/front/config";
import { sendEmail } from "@/lib/front/messages";
import { guardDecision, isProductionEmailEnv } from "@/lib/front/send-guard";
import { THEMES } from "@/lib/celebrations/birthday-design";
import { renderBirthdayBanner } from "@/lib/celebrations/banner-gif";
import { buildBirthdayEmailHtml, buildBirthdayEmailText } from "@/lib/celebrations/birthday-email";
import { celebrationBannerUrl, celebrationPageUrl, celebrationTicketUrl, ensureCelebrationShareToken } from "@/lib/celebrations/share-link";

// THE MONTHLY BIRTHDAY EMAIL: draft -> HR approves -> it sends itself.
//
// Replaces the email Hannah built by hand on the 1st of every month (decided
// Dec 1 2026). His rules for it, all chosen that day:
//   - From hr@skyshare.com, to company@skyshare.com.
//   - Birthdays ONLY for now. Anniversaries come back when their design is built.
//   - A draft is made on the 25th for the next month. A person in HR reviews it
//     and approves it. It sends itself on the 1st at 9am Mountain.
//   - NOTHING SENDS UNAPPROVED. An unapproved draft just sits there.
//   - "Option C: hybrid": an animated banner (GIF) on top, everyone as a still
//     ticket in the email itself, and a button to the live animated page.
//
// One WorkspaceSetting row per month (scope "celebrations", key
// "birthday-email-YYYY-MM") holds the draft, including the exact list of people
// HR approved. The send uses THAT list, never a fresh query: what goes out is
// what a person looked at.

export const CELEBRATION_FROM = "hr@skyshare.com";
export const CELEBRATION_TO = "company@skyshare.com";
const SCOPE = "celebrations";
const RUNS_KEY = "birthday-email-runs";
const ZONE = "America/Denver";

export type DraftPerson = { key: string; name: string; department: string | null; day: number };

export type DraftStatus = "draft" | "approved" | "sent" | "failed";

export type MonthlyDraft = {
  monthKey: string; // YYYY-MM
  year: number;
  month: number;
  monthName: string;
  status: DraftStatus;
  subject: string;
  intro: string;
  people: DraftPerson[];
  bannerKey: string | null;
  bannerVersion: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  sentAt?: string;
  sentBy?: string;
  frontMessageId?: string;
  frontConversationId?: string;
  error?: string;
  testSends?: { at: string; by: string; to: string; mode: string }[];
};

export type RunRecord = { at: string; dayKey: string; action: string; monthKey?: string; outcome: "ok" | "skipped" | "failed"; detail?: string };

// ---- month keys and Mountain time -------------------------------------------------

export const monthKeyOf = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

export function parseMonthKey(key: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || year < 2020 || year > 2100) return null;
  return { year, month };
}

export function mountainNow(d = new Date()): { year: number; month: number; day: number; hour: number; dayKey: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: ZONE, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  return { year, month, day, hour: Number(parts.hour), dayKey: `${monthKeyOf(year, month)}-${String(day).padStart(2, "0")}` };
}

export function nextMonth(year: number, month: number) {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

// ---- storage ------------------------------------------------------------------------

const draftKey = (monthKey: string) => `birthday-email-${monthKey}`;

export async function getDraft(monthKey: string): Promise<MonthlyDraft | null> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: draftKey(monthKey) }, select: { valueJson: true } });
  if (!row?.valueJson) return null;
  try {
    return JSON.parse(row.valueJson) as MonthlyDraft;
  } catch {
    return null;
  }
}

async function saveDraft(d: MonthlyDraft): Promise<MonthlyDraft> {
  const next = { ...d, updatedAt: new Date().toISOString() };
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: SCOPE, key: draftKey(d.monthKey) } },
    create: { scope: SCOPE, key: draftKey(d.monthKey), valueJson: JSON.stringify(next) },
    update: { valueJson: JSON.stringify(next) }
  });
  return next;
}

export async function recordRun(r: RunRecord): Promise<void> {
  try {
    const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: RUNS_KEY }, select: { valueJson: true } });
    const list: RunRecord[] = row?.valueJson ? (JSON.parse(row.valueJson) as RunRecord[]) : [];
    const next = [r, ...list].slice(0, 60);
    await prisma.workspaceSetting.upsert({
      where: { scope_key: { scope: SCOPE, key: RUNS_KEY } },
      create: { scope: SCOPE, key: RUNS_KEY, valueJson: JSON.stringify(next) },
      update: { valueJson: JSON.stringify(next) }
    });
  } catch (error) {
    console.error("Could not record celebrations run:", error);
  }
}

export async function getLastCheck(): Promise<string | null> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: "birthday-email-last-check" }, select: { valueJson: true } });
  return row?.valueJson ?? null;
}

export async function getRuns(): Promise<RunRecord[]> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: RUNS_KEY }, select: { valueJson: true } });
  try {
    return row?.valueJson ? (JSON.parse(row.valueJson) as RunRecord[]) : [];
  } catch {
    return [];
  }
}

// ---- the people, today ---------------------------------------------------------------

/** Who has a birthday that month right now (current employees; day only, never a year). */
export async function currentBirthdays(year: number, month: number): Promise<{ monthName: string; people: DraftPerson[] }> {
  const m = await getCelebrationMonth(year, month);
  return {
    monthName: m.monthName,
    people: m.birthdays.map((b) => ({ key: b.personId, name: b.name, department: b.department, day: b.day }))
  };
}

/** Who was added or dropped since the draft was made, so HR can decide whether to rebuild. */
export function rosterDrift(draft: MonthlyDraft, now: DraftPerson[]) {
  const had = new Set(draft.people.map((p) => p.key));
  const has = new Set(now.map((p) => p.key));
  return {
    added: now.filter((p) => !had.has(p.key)),
    removed: draft.people.filter((p) => !has.has(p.key)),
    changed: now.filter((p) => {
      const old = draft.people.find((o) => o.key === p.key);
      return old && (old.day !== p.day || old.name !== p.name || old.department !== p.department);
    })
  };
}

const defaultSubject = (monthName: string, month: number) => `🎂 Happy Birthday, ${monthName}! ${THEMES[month].title}`;
const defaultIntro = (monthName: string) => `Join us in wishing a very happy birthday to everyone celebrating in ${monthName}!`;

// ---- building, approving, sending ----------------------------------------------------

/**
 * Make (or remake) the draft for a month: the current birthday list and a freshly
 * drawn banner. Remaking an APPROVED draft puts it back to "draft" — the list may
 * have changed, so a person has to look again. A SENT month is never rebuilt.
 */
export async function buildDraft(year: number, month: number, by: string): Promise<MonthlyDraft> {
  const monthKey = monthKeyOf(year, month);
  const existing = await getDraft(monthKey);
  if (existing?.status === "sent") throw new Error(`${existing.monthName}'s email has already been sent.`);

  const { monthName, people } = await currentBirthdays(year, month);
  const bannerVersion = randomBytes(4).toString("hex");
  const bannerKey = `celebrations/banners/birthday-${monthKey}-${bannerVersion}.gif`;
  const gif = await renderBirthdayBanner({ month, monthName, count: people.length });
  await getFileStorageAdapter().write({ storageKey: bannerKey, bytes: gif, contentType: "image/gif" });

  const now = new Date().toISOString();
  return saveDraft({
    monthKey,
    year,
    month,
    monthName,
    status: "draft",
    subject: existing?.subject ?? defaultSubject(monthName, month),
    intro: existing?.intro ?? defaultIntro(monthName),
    people,
    bannerKey,
    bannerVersion,
    createdAt: existing?.createdAt ?? now,
    createdBy: existing?.createdBy ?? by,
    updatedAt: now,
    testSends: existing?.testSends ?? []
  });
}

/** Edit the subject or the opening line. Any edit takes an approval back. */
export async function editDraftText(monthKey: string, input: { subject: string; intro: string }): Promise<MonthlyDraft> {
  const d = await getDraft(monthKey);
  if (!d) throw new Error("No draft for that month.");
  if (d.status === "sent") throw new Error("Already sent.");
  const subject = input.subject.trim().slice(0, 200);
  const intro = input.intro.trim().slice(0, 1000);
  if (!subject) throw new Error("The subject cannot be empty.");
  const changed = subject !== d.subject || intro !== d.intro;
  return saveDraft({ ...d, subject, intro, ...(changed && d.status === "approved" ? { status: "draft" as const, approvedAt: undefined, approvedBy: undefined } : {}) });
}

export async function approveDraft(monthKey: string, by: string): Promise<MonthlyDraft> {
  const d = await getDraft(monthKey);
  if (!d) throw new Error("No draft for that month.");
  if (d.status === "sent") throw new Error("Already sent.");
  if (!d.people.length) throw new Error("There is nobody on this month's list.");
  return saveDraft({ ...d, status: "approved", approvedAt: new Date().toISOString(), approvedBy: by, error: undefined });
}

export async function unapproveDraft(monthKey: string): Promise<MonthlyDraft> {
  const d = await getDraft(monthKey);
  if (!d) throw new Error("No draft for that month.");
  if (d.status === "sent") throw new Error("Already sent.");
  return saveDraft({ ...d, status: "draft", approvedAt: undefined, approvedBy: undefined });
}

/** The public site address the email's links and banner must point at. Never localhost. */
export function publicOrigin(): string {
  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = process.env.NEXTAUTH_URL ?? (productionHost ? `https://${productionHost}` : "https://skyshare-journey.vercel.app");
  if (/localhost|127\.0\.0\.1|\[::1\]/i.test(base)) {
    // A laptop's links would only work on the laptop. The REAL send refuses below;
    // a test send from here points at the live site instead, which serves the same
    // banner from the same database and bucket.
    return productionHost ? `https://${productionHost}` : "https://skyshare-journey.vercel.app";
  }
  return base.replace(/\/+$/, "");
}

/** Where one person's ticket GIF is kept. Tied to the draft's version, so a remade draft draws fresh ones. */
export function ticketStorageKey(d: MonthlyDraft, index: number): string {
  return `celebrations/tickets/birthday-${d.monthKey}-${d.bannerVersion}-${index}.gif`;
}

export async function renderDraftEmail(d: MonthlyDraft, origin = publicOrigin()) {
  const token = await ensureCelebrationShareToken();
  const pageUrl = celebrationPageUrl(origin, d.monthKey, token);
  const bannerUrl = celebrationBannerUrl(origin, d.monthKey, token, d.bannerVersion);
  return {
    pageUrl,
    bannerUrl,
    html: buildBirthdayEmailHtml({ draft: d, pageUrl, bannerUrl, ticketUrl: (i) => celebrationTicketUrl(origin, d.monthKey, token, d.bannerVersion, i) }),
    text: buildBirthdayEmailText({ draft: d, pageUrl })
  };
}

/**
 * THE REAL SEND to company@. Only an APPROVED, unsent draft, and only from the
 * production deployment: anywhere else the send guard would quietly divert it to
 * the test inbox, and marking that "sent" would stop the real one ever going.
 */
export async function sendApprovedDraft(monthKey: string, by: string): Promise<MonthlyDraft> {
  const d = await getDraft(monthKey);
  if (!d) throw new Error("No draft for that month.");
  if (d.status === "sent") return d; // idempotent: never twice
  if (d.status !== "approved") throw new Error("Only an approved draft can be sent.");
  if (!isProductionEmailEnv()) {
    throw new Error("The real send only runs on the live site. Use Send me a test from here.");
  }
  const decision = guardDecision({ to: CELEBRATION_TO, subject: d.subject });
  if (decision.mode !== "production") throw new Error(`Send guard did not allow a real send (${decision.mode}).`);

  // Claim it before sending, so a second run racing this one sees "sent" and stops.
  const claimed = await saveDraft({ ...d, status: "sent", sentAt: new Date().toISOString(), sentBy: by });
  try {
    const { html, text } = await renderDraftEmail(claimed);
    const channelId = await getChannelId(CELEBRATION_FROM);
    const sent = await sendEmail(channelId, { to: CELEBRATION_TO, subject: d.subject, body: html, text, archive: true });
    return saveDraft({ ...claimed, frontMessageId: sent.id, frontConversationId: sent.conversationId, error: undefined });
  } catch (error) {
    // Front refused: nothing went out, so put it back to approved-with-an-error
    // (the next run retries) rather than leaving a "sent" that never happened.
    await saveDraft({ ...claimed, status: "failed", sentAt: undefined, sentBy: undefined, error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

/**
 * A test copy to one person. NEVER changes the draft's status, so a test can never
 * stand in for the real send. Outside production the send guard redirects it to
 * the test inbox as well.
 */
export async function sendTestCopy(monthKey: string, to: string, by: string): Promise<{ mode: string; deliveredTo: string }> {
  const d = await getDraft(monthKey);
  if (!d) throw new Error("No draft for that month.");
  if (!/^[^\s@]+@[^\s@]+$/.test(to)) throw new Error("No email address to send the test to.");
  const subject = `[Test] ${d.subject}`;
  const decision = guardDecision({ to, subject });
  if (decision.mode === "blocked") throw new Error("This environment has no test inbox, so the test was not sent.");
  const { html, text } = await renderDraftEmail(d);
  const channelId = await getChannelId(CELEBRATION_FROM);
  await sendEmail(channelId, { to, subject, body: html, text, archive: true });
  const deliveredTo = decision.testInbox ?? to;
  const fresh = (await getDraft(monthKey)) ?? d;
  await saveDraft({ ...fresh, testSends: [{ at: new Date().toISOString(), by, to: deliveredTo, mode: decision.mode }, ...(fresh.testSends ?? [])].slice(0, 20) });
  return { mode: decision.mode, deliveredTo };
}

// ---- the daily run ----------------------------------------------------------------------

/**
 * What the cron does each morning, in Mountain time:
 *   - From the 25th: if next month has no draft, make one.
 *   - On the 1st-3rd at 9am or later: if this month's draft is APPROVED (or failed
 *     after approval) and unsent, send it. Unapproved: do nothing, and say so.
 * The 2nd and 3rd are a catch-up for a missed run or a late approval, not a
 * second send: a sent month is never sent again.
 */
export async function runMonthlyCelebrations(now = new Date()) {
  const mt = mountainNow(now);
  const actions: RunRecord[] = [];
  const at = now.toISOString();

  if (mt.day >= 25) {
    const nm = nextMonth(mt.year, mt.month);
    const key = monthKeyOf(nm.year, nm.month);
    if (!(await getDraft(key))) {
      try {
        const d = await buildDraft(nm.year, nm.month, "automatic (25th)");
        actions.push({ at, dayKey: mt.dayKey, action: "draft", monthKey: key, outcome: "ok", detail: `${d.people.length} birthdays` });
      } catch (error) {
        actions.push({ at, dayKey: mt.dayKey, action: "draft", monthKey: key, outcome: "failed", detail: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  if (mt.day <= 3 && mt.hour >= 9) {
    const key = monthKeyOf(mt.year, mt.month);
    const d = await getDraft(key);
    if (!d) {
      actions.push({ at, dayKey: mt.dayKey, action: "send", monthKey: key, outcome: "skipped", detail: "no draft" });
    } else if (d.status === "sent") {
      // already done; nothing to record every morning
    } else if (d.status === "draft" || (d.status === "failed" && !d.approvedBy)) {
      actions.push({ at, dayKey: mt.dayKey, action: "send", monthKey: key, outcome: "skipped", detail: "not approved" });
    } else {
      try {
        if (d.status === "failed") await saveDraft({ ...d, status: "approved" });
        await sendApprovedDraft(key, "automatic (1st, 9am MT)");
        actions.push({ at, dayKey: mt.dayKey, action: "send", monthKey: key, outcome: "ok" });
      } catch (error) {
        actions.push({ at, dayKey: mt.dayKey, action: "send", monthKey: key, outcome: "failed", detail: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  for (const a of actions) await recordRun(a);
  // A heartbeat in its own row, so "did the cron run at all?" has an answer
  // without filling the run log with a "nothing due" line every day.
  await prisma.workspaceSetting
    .upsert({
      where: { scope_key: { scope: SCOPE, key: "birthday-email-last-check" } },
      create: { scope: SCOPE, key: "birthday-email-last-check", valueJson: at },
      update: { valueJson: at }
    })
    .catch(() => undefined);
  return { mountain: mt, actions };
}
