"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, Monitor, Smartphone, AlertTriangle, CalendarClock, Send, Eye, ClipboardCheck, Mail } from "lucide-react";
import { Card } from "@/components/compliments/Card";
import type { CelebrationMonth } from "@/lib/data/celebration-month";
import {
  DESIGNS,
  DEFAULT_INTRO,
  renderCelebrationEmail,
  celebrationSubject,
  type DesignId,
  type DesignInput,
  type DesignOptions
} from "@/lib/celebrations/email-designs";

function monthParam(year: number, month: number, delta: number): string {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** An iframe that grows to its content, so the page is the only thing that scrolls. */
function EmailFrame({ html, width, title }: { html: string; width: number | "100%"; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);
  // Measure on load AND on every re-render: the first srcDoc can finish loading
  // before React has attached onLoad, which left the frame at its default
  // height with a scrollbar of its own. A ResizeObserver on the email body
  // also catches the width change between desktop and phone.
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let observer: ResizeObserver | null = null;
    const measure = () => {
      const b = frame.contentDocument?.body;
      if (!b) return;
      setHeight(b.scrollHeight + 4);
      if (!observer) {
        observer = new ResizeObserver(() => setHeight(b.scrollHeight + 4));
        observer.observe(b);
      }
    };
    if (frame.contentDocument?.readyState === "complete") measure();
    frame.addEventListener("load", measure);
    return () => {
      frame.removeEventListener("load", measure);
      observer?.disconnect();
    };
  }, [html, width]);
  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={html}
      sandbox="allow-same-origin"
      scrolling="no"
      style={{ width, height, border: 0, display: "block", margin: "0 auto", maxWidth: "100%" }}
    />
  );
}

/** A live, scaled-down render of one design for the picker tiles. */
function Thumb({ html }: { html: string }) {
  return (
    <div className="pointer-events-none relative h-44 overflow-hidden rounded bg-brand-page dark:bg-white/5" aria-hidden>
      <iframe
        title="thumbnail"
        srcDoc={html}
        sandbox=""
        tabIndex={-1}
        style={{ width: 640, height: 1400, border: 0, transform: "scale(0.36)", transformOrigin: "top left" }}
      />
    </div>
  );
}

const STEPS = [
  { icon: CalendarClock, when: "25th, automatic", what: "The app builds next month's list and the draft email." },
  { icon: ClipboardCheck, when: "Last day of the month", what: "Hannah's Paycom report is checked against the list. Anyone missing is flagged here." },
  { icon: Eye, when: "Before the 1st", what: "A reviewer opens this page, fixes anything, and presses Approve." },
  { icon: Send, when: "1st, 9:00am MT", what: "Approved email goes to company@skyshare.com from HR, by itself." }
];

export function CelebrationEmailStudio({ data }: { data: CelebrationMonth }) {
  const [design, setDesign] = useState<DesignId>("boarding");
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [opts, setOpts] = useState<DesignOptions>({
    intro: DEFAULT_INTRO,
    showDepartment: true,
    spotlight: true,
    wishes: true,
    wishesUrl: "#wishes",
    signoff: "With love from SkyShare HR 🛩️"
  });
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const input: DesignInput = useMemo(
    () => ({
      monthName: data.monthName,
      year: data.year,
      birthdays: data.birthdays.filter((p) => !excluded.has(`b-${p.personId}`)),
      anniversaries: data.anniversaries.filter((p) => !excluded.has(`a-${p.personId}`))
    }),
    [data, excluded]
  );
  const html = useMemo(() => renderCelebrationEmail(design, input, opts), [design, input, opts]);
  const thumbs = useMemo(
    () => Object.fromEntries(DESIGNS.map((d) => [d.id, renderCelebrationEmail(d.id, input, opts)])) as Record<DesignId, string>,
    [input, opts]
  );

  const toggleExcluded = (key: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const set = <K extends keyof DesignOptions>(k: K, v: DesignOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));

  const fmtDay = (day: number) => `${data.monthName.slice(0, 3)} ${day}`;

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/compliments/celebrations" className="text-xs font-medium text-brand-grey hover:text-brand-lea dark:text-slate-400">
              ← Celebrations
            </Link>
            <h2 className="mt-1 flex items-center gap-2 text-base font-medium text-brand-lea dark:text-slate-100">
              <Mail className="h-5 w-5 text-brand-gold" />
              Monthly celebrations email
            </h2>
            <p className="mt-0.5 text-sm text-brand-grey dark:text-slate-400">
              Design preview. Pick a look and play with it. Nothing on this page sends.
            </p>
            <Link
              href={`/compliments/celebrations/email/passes?month=${monthParam(data.year, data.month, 0)}`}
              className="mt-2 inline-flex items-center gap-1.5 rounded bg-brand-lea px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-eden"
            >
              ✈ Boarding pass lab: 10 passes + milestone ideas
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href={`/compliments/celebrations/email?month=${monthParam(data.year, data.month, -1)}`}
              className="rounded border border-brand-lea/15 p-2 text-brand-lea transition hover:shadow-glow dark:border-white/10 dark:text-slate-200"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <span className="min-w-[9rem] text-center text-sm font-semibold text-brand-lea dark:text-slate-100">
              {data.monthName} {data.year}
            </span>
            <Link
              href={`/compliments/celebrations/email?month=${monthParam(data.year, data.month, 1)}`}
              className="rounded border border-brand-lea/15 p-2 text-brand-lea transition hover:shadow-glow dark:border-white/10 dark:text-slate-200"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </Card>

      {/* Design options */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {DESIGNS.map((d, i) => {
          const active = d.id === design;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setDesign(d.id)}
              aria-pressed={active}
              className={clsx(
                "rounded border bg-white p-3 text-left transition hover:shadow-glow dark:bg-brand-panel",
                active ? "border-brand-lea ring-2 ring-brand-gold dark:border-slate-100" : "border-brand-lea/15 dark:border-white/10"
              )}
            >
              <Thumb html={thumbs[d.id]} />
              <p className="mt-2 text-sm font-semibold text-brand-lea dark:text-slate-100">
                <span className={clsx("mr-1.5 inline-block rounded px-1.5 text-xs", active ? "bg-brand-lea text-brand-gold" : "bg-brand-page text-brand-lea dark:bg-white/10 dark:text-slate-200")}>
                  {String.fromCharCode(65 + i)}
                </span>
                {d.name}
              </p>
              <p className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">{d.pitch}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        {/* Controls */}
        <div className="space-y-4">
          <Card padding="md">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400">Make it yours</h3>
            <label className="mt-3 block text-xs font-medium text-brand-lea dark:text-slate-200" htmlFor="intro">
              Opening message
            </label>
            <textarea
              id="intro"
              rows={4}
              value={opts.intro}
              onChange={(e) => set("intro", e.target.value)}
              className="mt-1 w-full rounded border border-brand-lea/20 bg-white p-2 text-sm text-brand-lea dark:border-white/15 dark:bg-white/5 dark:text-slate-100"
            />
            <label className="mt-3 block text-xs font-medium text-brand-lea dark:text-slate-200" htmlFor="signoff">
              Sign-off
            </label>
            <input
              id="signoff"
              value={opts.signoff}
              onChange={(e) => set("signoff", e.target.value)}
              className="mt-1 w-full rounded border border-brand-lea/20 bg-white p-2 text-sm text-brand-lea dark:border-white/15 dark:bg-white/5 dark:text-slate-100"
            />
            <div className="mt-3 space-y-2">
              {(
                [
                  ["spotlight", "Spotlight 5, 10, 15+ year milestones"],
                  ["wishes", "\"Send a wish\" button (wishes wall)"],
                  ["showDepartment", "Show each person's department"]
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 text-sm text-brand-lea dark:text-slate-200">
                  <input type="checkbox" checked={opts[k]} onChange={(e) => set(k, e.target.checked)} className="h-4 w-4 accent-[#0d2c43]" />
                  {label}
                </label>
              ))}
            </div>
          </Card>

          <Card padding="md">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400">
              Who&apos;s in it · {input.birthdays.length + input.anniversaries.length}
            </h3>
            <p className="mt-1 text-xs text-brand-grey dark:text-slate-400">Untick anyone who should be left out this month.</p>
            {[
              { title: "🎂 Birthdays", rows: data.birthdays.map((p) => ({ key: `b-${p.personId}`, p, note: fmtDay(p.day) })) },
              { title: "🎉 Anniversaries", rows: data.anniversaries.map((p) => ({ key: `a-${p.personId}`, p, note: `${fmtDay(p.day)} · ${p.years} yr` })) }
            ].map((g) => (
              <div key={g.title} className="mt-3">
                <p className="text-xs font-semibold text-brand-lea dark:text-slate-200">{g.title}</p>
                {g.rows.length === 0 ? (
                  <p className="mt-1 text-xs text-brand-grey dark:text-slate-400">Nobody on file this month.</p>
                ) : (
                  <ul className="mt-1 space-y-1">
                    {g.rows.map(({ key, p, note }) => (
                      <li key={key} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={!excluded.has(key)} onChange={() => toggleExcluded(key)} className="h-4 w-4 shrink-0 accent-[#0d2c43]" aria-label={`Include ${p.name}`} />
                        <Link href={`/people/${p.personId}`} className="min-w-0 flex-1 truncate text-brand-lea hover:underline dark:text-slate-100">
                          {p.name}
                        </Link>
                        <span className="shrink-0 text-xs text-brand-grey dark:text-slate-400">{note}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </Card>

          <Card padding="md" className="border-brand-gold/50">
            <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400">
              <AlertTriangle className="h-3.5 w-3.5 text-brand-gold" /> Data check
            </h3>
            <p className="mt-2 text-sm text-brand-lea dark:text-slate-200">
              <b>{data.missingBirthday.length}</b> of {data.roster} current employees have no birthday on file, so they can never appear here.
              {data.missingStart.length > 0 && (
                <>
                  {" "}
                  <b>{data.missingStart.length}</b> have no start date.
                </>
              )}
            </p>
            <p className="mt-1 text-xs text-brand-grey dark:text-slate-400">
              One birthday export from Paycom fills this in once. After that, Hannah&apos;s end-of-month report only has to catch new hires.
            </p>
            {data.missingBirthday.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-brand-lea dark:text-slate-200">Show who is missing a birthday</summary>
                <ul className="mt-1 columns-1 text-xs text-brand-grey dark:text-slate-400 sm:columns-2">
                  {data.missingBirthday.map((p) => (
                    <li key={p.personId}>
                      <Link href={`/people/${p.personId}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>
        </div>

        {/* Preview */}
        <div className="min-w-0 space-y-4">
          <Card padding="sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-lea/10 pb-3 dark:border-white/10">
              <div className="min-w-0 text-sm">
                <p className="truncate text-brand-grey dark:text-slate-400">
                  <span className="font-semibold text-brand-lea dark:text-slate-200">To:</span> company@skyshare.com
                </p>
                <p className="truncate text-brand-grey dark:text-slate-400">
                  <span className="font-semibold text-brand-lea dark:text-slate-200">Subject:</span> {celebrationSubject(design, input)}
                </p>
              </div>
              <div className="flex rounded border border-brand-lea/15 dark:border-white/10">
                {(
                  [
                    ["desktop", Monitor, "Desktop"],
                    ["phone", Smartphone, "Phone"]
                  ] as const
                ).map(([id, Icon, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDevice(id)}
                    aria-pressed={device === id}
                    className={clsx(
                      "flex items-center gap-1 px-3 py-1.5 text-xs font-medium transition",
                      device === id ? "bg-brand-lea text-brand-gold" : "text-brand-lea hover:shadow-glow dark:text-slate-200"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="pt-3">
              <EmailFrame key={`${design}-${device}`} html={html} width={device === "phone" ? 375 : "100%"} title="Email preview" />
            </div>
          </Card>

          <Card padding="md">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400">How it would run every month</h3>
            <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {STEPS.map(({ icon: Icon, when, what }, i) => (
                <li key={when} className="rounded border border-brand-lea/15 p-3 dark:border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-lea text-xs font-bold text-brand-gold">{i + 1}</span>
                    <Icon className="h-4 w-4 text-brand-eden dark:text-slate-300" />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-brand-lea dark:text-slate-100">{when}</p>
                  <p className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">{what}</p>
                </li>
              ))}
            </ol>
          </Card>

          <Card padding="md" className="border-brand-gold/40">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400" id="wishes">
              The interactive part: a wishes wall (concept)
            </h3>
            <p className="mt-1 text-sm text-brand-grey dark:text-slate-400">
              The button in the email opens a page like this. Anyone can leave a note for a celebrant, and on their day the app emails them
              every note left for them.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[
                ...data.birthdays.filter((p) => !excluded.has(`b-${p.personId}`)).slice(0, 2).map((p) => ({ ...p, emoji: "🎂" })),
                ...data.anniversaries.filter((p) => !excluded.has(`a-${p.personId}`)).slice(0, 1).map((p) => ({ ...p, emoji: "🎉" }))
              ].map((p, i) => (
                <div key={`${p.emoji}-${p.personId}`} className="rounded border border-brand-lea/15 bg-brand-page/60 p-3 dark:border-white/10 dark:bg-white/5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-lea text-xs font-bold text-brand-gold">{p.initials}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-brand-lea dark:text-slate-100">{p.name}</p>
                      <p className="text-xs text-brand-grey dark:text-slate-400">{`${p.emoji} ${fmtDay(p.day)}`}</p>
                    </div>
                  </div>
                  <div className="mt-2 rounded bg-white p-2 text-xs italic text-brand-grey dark:bg-brand-panel dark:text-slate-400">
                    {["Have the best day! 🎉", "Cheers to you, see you at the hangar!", "Thanks for everything you do!"][i]}
                    <span className="mt-1 block not-italic text-[10px] text-brand-eden">a coworker</span>
                  </div>
                  <div className="mt-2 rounded border border-dashed border-brand-lea/25 p-2 text-xs text-brand-grey dark:border-white/15 dark:text-slate-400">
                    Write a note…
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
