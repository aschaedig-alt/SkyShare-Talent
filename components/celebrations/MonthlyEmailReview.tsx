"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { BirthdayCarousel } from "@/components/celebrations/BirthdayCarousel";
import {
  approveMonthly,
  buildMonthlyDraft,
  saveMonthlyText,
  sendMonthlyTest,
  unapproveMonthly,
  type MonthlyActionResult
} from "@/app/compliments/celebrations/monthly/actions";
import type { DraftPerson, MonthlyDraft, RunRecord } from "@/lib/celebrations/monthly-email";

type Drift = { added: DraftPerson[]; removed: DraftPerson[]; changed: DraftPerson[] } | null;

const PANEL = "rounded bg-white p-5 shadow-panel ring-1 ring-brand-lea/10 dark:bg-brand-panel dark:ring-white/10";
const LABEL = "text-[11px] font-bold uppercase tracking-[0.18em] text-brand-gold";

const when = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) + " MT"
    : "";

function StatusLine({ draft, monthName, year }: { draft: MonthlyDraft | null; monthName: string; year: number }) {
  if (!draft)
    return <p className="text-sm text-brand-grey dark:text-slate-400">No draft yet. One is made automatically on the 25th of the month before, or make it now.</p>;
  const tone =
    draft.status === "sent"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
      : draft.status === "approved"
        ? "bg-brand-lea text-white dark:bg-brand-eden"
        : draft.status === "failed"
          ? "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300"
          : "bg-brand-gold/20 text-brand-lea dark:text-brand-gold";
  const label = { draft: "Draft — not approved", approved: "Approved", sent: "Sent", failed: "Send failed" }[draft.status];
  const detail =
    draft.status === "sent"
      ? `Sent ${when(draft.sentAt)} to company@skyshare.com from hr@skyshare.com.`
      : draft.status === "approved"
        ? `Approved by ${draft.approvedBy} ${when(draft.approvedAt)}. Sends itself on ${monthName} 1, ${year} at 9am Mountain (or at the next morning check if approved later).`
        : draft.status === "failed"
          ? `Front refused the send: ${draft.error ?? "unknown error"}. The next morning check tries again.`
          : "Nothing sends until somebody approves it.";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={clsx("rounded px-2 py-0.5 text-xs font-bold", tone)}>{label}</span>
      <span className="text-sm text-brand-grey dark:text-slate-300">{detail}</span>
    </div>
  );
}

export function MonthlyEmailReview({
  monthKey,
  monthName,
  year,
  months,
  draft,
  livePeople,
  drift,
  emailHtml,
  pageHref,
  missingBirthdays,
  roster,
  runs,
  lastCheck
}: {
  monthKey: string;
  monthName: string;
  year: number;
  months: { key: string; label: string }[];
  draft: MonthlyDraft | null;
  livePeople: DraftPerson[];
  drift: Drift;
  emailHtml: string | null;
  pageHref: string;
  missingBirthdays: number;
  roster: number;
  runs: RunRecord[];
  lastCheck: string | null;
}) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<MonthlyActionResult | null>(null);
  const [subject, setSubject] = useState(draft?.subject ?? "");
  const [intro, setIntro] = useState(draft?.intro ?? "");
  useEffect(() => {
    setSubject(draft?.subject ?? "");
    setIntro(draft?.intro ?? "");
  }, [draft?.subject, draft?.intro, monthKey]);

  const act = (name: string, fn: () => Promise<MonthlyActionResult>) => {
    setBusy(name);
    setResult(null);
    start(async () => {
      const r = await fn();
      setResult(r);
      setBusy(null);
    });
  };

  const frame = useRef<HTMLIFrameElement>(null);
  const [frameH, setFrameH] = useState(900);
  const fit = () => {
    const doc = frame.current?.contentDocument;
    if (doc?.body) setFrameH(doc.documentElement.scrollHeight);
  };
  // onLoad can fire before hydration attaches it, so measure after mount too.
  useEffect(() => {
    const timers = [50, 400, 1500].map((ms) => setTimeout(fit, ms));
    return () => timers.forEach(clearTimeout);
  }, [emailHtml]);

  const sent = draft?.status === "sent";
  const textDirty = !!draft && (subject !== draft.subject || intro !== draft.intro);
  const driftCount = drift ? drift.added.length + drift.removed.length + drift.changed.length : 0;
  const people = draft?.people ?? livePeople;
  const monthNum = Number(monthKey.slice(5));

  return (
    <div className="space-y-4">
      <section className={PANEL}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={LABEL}>Monthly birthday email</p>
            <h2 className="text-xl font-semibold text-brand-lea dark:text-slate-100">
              {monthName} {year} birthdays
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-brand-grey dark:text-slate-400">
              From hr@skyshare.com to company@skyshare.com. Drafted on the 25th, approved here, sent by itself on the 1st at 9am Mountain. Birthdays only for now — anniversaries return when their design is built.{" "}
              <Link href="/compliments/celebrations/email/passes?set=4" className="text-brand-eden underline-offset-2 hover:underline dark:text-brand-sweet">
                Design lab
              </Link>
            </p>
          </div>
          <nav className="flex flex-wrap gap-1.5" aria-label="Month">
            {months.map((m) => (
              <Link
                key={m.key}
                href={`/compliments/celebrations/monthly?month=${m.key}`}
                className={clsx(
                  "rounded border px-3 py-1.5 text-xs font-semibold transition hover:shadow-glow",
                  m.key === monthKey ? "border-brand-lea bg-brand-lea text-brand-gold dark:border-brand-gold" : "border-brand-lea/20 text-brand-lea dark:border-white/15 dark:text-slate-200"
                )}
              >
                {m.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-4">
          <StatusLine draft={draft} monthName={monthName} year={year} />
        </div>

        {drift && driftCount > 0 && !sent && (
          <div className="mt-3 rounded border border-brand-gold/50 bg-brand-gold/10 p-3 text-sm text-brand-lea dark:text-slate-100">
            <p className="font-semibold">The birthday list has changed since this draft was made.</p>
            <ul className="mt-1 list-disc pl-5">
              {drift.added.map((p) => (
                <li key={`a-${p.key}`}>Added: {p.name} ({monthName.slice(0, 3)} {p.day})</li>
              ))}
              {drift.removed.map((p) => (
                <li key={`r-${p.key}`}>No longer on the list: {p.name}</li>
              ))}
              {drift.changed.map((p) => (
                <li key={`c-${p.key}`}>Changed: {p.name}</li>
              ))}
            </ul>
            <p className="mt-1">The email sends the list as drafted. Remake the draft to pick up the changes (it then needs approving again).</p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {!sent && (
            <Button variant={draft ? "secondary" : "primary"} disabled={pending} onClick={() => act("build", () => buildMonthlyDraft(monthKey))}>
              {busy === "build" ? "Drawing the banner…" : draft ? "Remake the draft" : "Make the draft"}
            </Button>
          )}
          {draft && !sent && draft.status !== "approved" && (
            <Button variant="gold" disabled={pending || textDirty || !draft.people.length} onClick={() => act("approve", () => approveMonthly(monthKey))}>
              {busy === "approve" ? "Approving…" : "Approve — send it on the 1st"}
            </Button>
          )}
          {draft?.status === "approved" && (
            <Button variant="secondary" disabled={pending} onClick={() => act("unapprove", () => unapproveMonthly(monthKey))}>
              {busy === "unapprove" ? "Taking it back…" : "Take back approval"}
            </Button>
          )}
          {draft && (
            <Button variant="secondary" disabled={pending} onClick={() => act("test", () => sendMonthlyTest(monthKey))}>
              {busy === "test" ? "Sending…" : "Send me a test"}
            </Button>
          )}
          {draft && (
            <a href={pageHref} target="_blank" rel="noreferrer" className="inline-flex items-center rounded border border-brand-lea/20 px-3 py-1.5 text-sm font-semibold text-brand-lea transition hover:shadow-glow dark:border-white/15 dark:text-slate-200">
              Open the live page ↗
            </a>
          )}
        </div>
        {result && (
          <p className={clsx("mt-3 text-sm font-medium", result.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>
            {result.ok ? result.message ?? "Done." : result.error}
          </p>
        )}
        {textDirty && <p className="mt-2 text-xs text-brand-grey dark:text-slate-400">Save the subject and opening line before approving.</p>}
      </section>

      {draft && !sent && (
        <section className={PANEL}>
          <p className={LABEL}>Words</p>
          <label className="mt-2 block text-sm font-semibold text-brand-lea dark:text-slate-100">
            Subject
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
              className="mt-1 w-full rounded border border-brand-lea/20 bg-white px-3 py-2 text-sm font-normal dark:border-white/15 dark:bg-white/5"
            />
          </label>
          <label className="mt-3 block text-sm font-semibold text-brand-lea dark:text-slate-100">
            Opening line
            <textarea
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              maxLength={1000}
              rows={3}
              className="mt-1 w-full rounded border border-brand-lea/20 bg-white px-3 py-2 text-sm font-normal dark:border-white/15 dark:bg-white/5"
            />
          </label>
          <div className="mt-3">
            <Button variant="primary" disabled={pending || !textDirty} onClick={() => act("save", () => saveMonthlyText(monthKey, subject, intro))}>
              {busy === "save" ? "Saving…" : "Save words"}
            </Button>
          </div>
        </section>
      )}

      <section className={PANEL}>
        <p className={LABEL}>The live page (where “See the celebration” goes)</p>
        <div className="mt-3">
          <BirthdayCarousel month={monthNum} monthName={monthName} people={people} />
        </div>
      </section>

      <section className={PANEL}>
        <p className={LABEL}>The email, as it will arrive</p>
        {emailHtml ? (
          <iframe
            ref={frame}
            title="Email preview"
            srcDoc={emailHtml}
            onLoad={fit}
            scrolling="no"
            className="mt-3 w-full rounded border border-brand-lea/10 bg-white dark:border-white/10"
            style={{ height: frameH }}
          />
        ) : (
          <p className="mt-2 text-sm text-brand-grey dark:text-slate-400">Make the draft to see the email.</p>
        )}
      </section>

      <section className={PANEL}>
        <p className={LABEL}>Data and history</p>
        <ul className="mt-2 space-y-1 text-sm text-brand-grey dark:text-slate-300">
          <li>
            {people.length} {monthName} birthdays from {roster} current employees.{" "}
            {missingBirthdays > 0 && <strong className="text-brand-lea dark:text-slate-100">{missingBirthdays} current employees have no birthday on file, so they can never appear.</strong>}
          </li>
          {draft?.testSends?.slice(0, 3).map((t) => (
            <li key={t.at}>
              Test sent {when(t.at)} by {t.by} to {t.to}
              {t.mode === "redirected" ? " (test inbox)" : ""}
            </li>
          ))}
          <li>Last automatic check: {lastCheck ? when(lastCheck) : "never yet (the daily check starts once this is deployed)"}</li>
          {runs.map((r) => (
            <li key={`${r.at}-${r.action}`}>
              {when(r.at)} · {r.action} {r.monthKey ?? ""} · {r.outcome}
              {r.detail ? ` — ${r.detail}` : ""}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
