"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { clsx } from "clsx";
import { Check, Circle, CircleCheck, Clock, Clock3, MoreHorizontal, Receipt, RotateCcw, Search, Undo2, UserPlus, X, QrCode } from "lucide-react";
import { Button } from "@/components/ui";
import { R } from "@/components/reports/report-ui";
import {
  ARRIVAL_FILTERS,
  RSVP_FILTERS,
  initials,
  type CheckInLookProps,
  type LookPerson
} from "@/components/party-store/checkin-looks/types";

// Look D - "Atelier". Gallery's calm (monograms, quiet dots, one action plus More,
// lots of air) laid out on Ledger's columns - but with no header row. Each value
// says what it is by where it sits and a small prefix: "+1 Kristen Beckman, wife",
// a dot and "Here · shopping", "$85 left".
//
// Every row is the same height: each column owns exactly two reserved lines, and a
// value wraps inside them and then ends in an ellipsis, so a guest or an RSVP flag
// never pushes a row taller. Only the inline Add guest field grows its own row.
//
// Below 1024px the columns stack Gallery-style, still on fixed lines; under 640px
// the action drops onto its own line so the name keeps the width.

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

/**
 * Split an RSVP plus one into name and relationship for the two-line Plus one cell.
 * The form's free text comes in many shapes: "Kristen Beckman - Wife",
 * "Mary Mathewson/ Best Friend", "Libby Lawlor, Girlfriend", "Joe Smith (at the door)".
 * No relationship given -> "" (the second line stays empty, the row keeps its height).
 */
function splitGuest(g: string): { name: string; relation: string } {
  const cap = (x: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
  const t = g.trim();
  const paren = /^(.*?)\s*\((.+)\)\s*$/.exec(t);
  if (paren) return { name: paren[1].trim(), relation: cap(paren[2].trim()) };
  const m = /^(.*?)\s*(?:\s-\s|\/|,|\s–\s)\s*(.+)$/.exec(t);
  if (m && m[1].trim() && m[2].trim()) return { name: m[1].trim(), relation: cap(m[2].trim()) };
  return { name: t, relation: "" };
}

/** "Kristen Beckman - Wife" -> "Kristen Beckman, wife"; "Joe Smith (at the door)" -> "Joe Smith, at the door". */
function wordGuest(g: string): string {
  const lower = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const dash = g.indexOf(" - ");
  if (dash > 0) return `${g.slice(0, dash).trim()}, ${lower(g.slice(dash + 3).trim())}`;
  const paren = /^(.*?)\s*\((.+)\)\s*$/.exec(g);
  if (paren) return `${paren[1].trim()}, ${lower(paren[2].trim())}`;
  return g.trim();
}

/**
 * His Nov 30 notes on look E: the status is only ever two things - not checked in,
 * or checked in (someone who is not attending is simply not checked in) - with NO
 * dot; the line beneath is their ORDER, not their RSVP; and a faint line marks off
 * each column. E1-E3 are the samples of that, differing in wording and line weight.
 */
export type AtelierOptions = {
  /** What a checked-in person's status says. */
  checkedInWord: "Checked in" | "Check-in complete";
  /** What an open order (checked in, not finished) says. */
  openOrderWord: "Order in progress" | "Order pending";
  /** Lines between rows: a hairline, or none (space only). No column lines - he found them grid-like. */
  rows: "hairline" | "none";
  /**
   * The small mark beside each status word. The words stay navy or grey; only the
   * mark carries the colour: green = done, orange = in progress, grey = not yet.
   *  check - a bare check / clock;  circle - check or clock in a circle;
   *  box - a little checkbox: green ticked, orange partly filled, empty grey.
   */
  icon: "check" | "circle" | "box";
  /** A sentence-case header line naming the columns. */
  header: boolean;
  /** The store credit amount: centred in the row, or level with the name. */
  credit: "center" | "name";
  /** First line of Plus one and Status: grey like the role, or navy (same size and weight). */
  firstLine: "grey" | "navy";
};

const DEFAULT_OPTIONS: AtelierOptions = { checkedInWord: "Check-in complete", openOrderWord: "Order in progress", rows: "hairline", icon: "box", header: true, credit: "center", firstLine: "grey" };

const statusWords = (p: LookPerson, o: AtelierOptions) => (p.checkedIn ? o.checkedInWord : "Not checked in");
/** Their order: none yet, open, or done. Finished without buying anything is "No order". */
const orderWords = (p: LookPerson, o: AtelierOptions) => (!p.checkedIn ? "No order" : !p.finished ? o.openOrderWord : p.hasOrders ? "Order complete" : "No order");
type Stage = "none" | "open" | "done";
const checkInStage = (p: LookPerson): Stage => (p.checkedIn ? "done" : "none");
const orderStage = (p: LookPerson): Stage => (!p.checkedIn ? "none" : !p.finished ? "open" : p.hasOrders ? "done" : "none");

/** The coloured mark. Decorative: the word beside it says the same thing. */
function Mark({ stage, o, small = false }: { stage: Stage; o: AtelierOptions; small?: boolean }) {
  const size = small ? "h-3 w-3" : "h-3.5 w-3.5";
  const tone = stage === "done" ? "text-emerald-600 dark:text-emerald-400" : stage === "open" ? "text-amber-500 dark:text-amber-400" : "text-brand-grey/50 dark:text-slate-600";
  if (o.icon === "box") {
    return (
      <span
        aria-hidden
        className={clsx(
          "inline-flex shrink-0 items-center justify-center rounded border",
          small ? "h-3 w-3" : "h-3.5 w-3.5",
          stage === "done"
            ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500"
            : stage === "open"
              ? "border-amber-500 bg-amber-500/15 dark:border-amber-400"
              : "border-brand-grey/40 dark:border-slate-600"
        )}
      >
        {stage === "done" ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : stage === "open" ? <span className="h-1 w-1.5 rounded bg-amber-500" /> : null}
      </span>
    );
  }
  if (stage === "none") return o.icon === "circle" ? <Circle aria-hidden className={clsx(size, "shrink-0", tone)} strokeWidth={1.75} /> : <span aria-hidden className={clsx(size, "shrink-0")} />;
  const Icon = o.icon === "circle" ? (stage === "done" ? CircleCheck : Clock) : stage === "done" ? Check : Clock3;
  return <Icon aria-hidden className={clsx(size, "shrink-0", tone)} strokeWidth={o.icon === "check" && stage === "done" ? 3 : 2} />;
}

type Action = { key: "bought" | "again" | "guest" | "undo" | "qr"; label: string; icon: typeof Receipt; run: () => void };

// ---------------------------------------------------------------------------
// More menu
// ---------------------------------------------------------------------------

function MoreMenu({ name, actions }: { name: string; actions: Action[] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    const onPointer = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => !!el);
    if (!items.length) return;
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  if (!actions.length) return <span className="h-8 w-8 shrink-0" aria-hidden />;
  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`More actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          "inline-flex h-8 w-8 items-center justify-center rounded transition",
          open
            ? "bg-brand-lea text-white ring-1 ring-brand-gold dark:bg-brand-eden"
            : "text-brand-grey hover:text-brand-lea hover:shadow-glow dark:text-slate-400 dark:hover:text-slate-100"
        )}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={`Actions for ${name}`}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-full z-30 mt-1 w-52 rounded bg-white py-1 shadow-panel ring-1 ring-brand-lea/10 dark:bg-brand-panel dark:ring-white/10"
        >
          {actions.map((a, i) => {
            const Icon = a.icon;
            const quiet = a.key === "undo";
            return (
              <button
                key={a.key}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  a.run();
                }}
                className={clsx(
                  "flex w-full items-center gap-2.5 whitespace-nowrap px-3 py-2 text-left text-sm outline-none transition hover:bg-brand-gold/[0.07] focus-visible:bg-brand-gold/[0.07]",
                  quiet ? "text-brand-grey dark:text-slate-400" : "font-medium text-brand-lea dark:text-slate-100",
                  quiet && actions.length > 1 && "mt-1 border-t border-brand-lea/10 pt-2.5 dark:border-white/10"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
                {a.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Row pieces
// ---------------------------------------------------------------------------

function Monogram({ p, isSelected }: { p: LookPerson; isSelected: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition",
        p.checkedIn
          ? "bg-brand-lea text-white dark:bg-brand-sweet dark:text-brand-lea"
          : "bg-brand-cloudDancer text-brand-lea ring-1 ring-brand-lea/10 dark:bg-white/10 dark:text-slate-100 dark:ring-white/10",
        isSelected && "ring-2 ring-brand-gold dark:ring-brand-gold"
      )}
    >
      {initials(p.name)}
    </span>
  );
}

/** Plus one in two lines, both in the role's style: the guest's name, then how they know them. */
function GuestLines({ p, o }: { p: LookPerson; o: AtelierOptions }) {
  if (!p.guests.length)
    return (
      <>
        <p className={clsx(TOP_SMALL, "text-brand-grey/70 dark:text-slate-500")}>No guest</p>
        <p className={LINE2}> </p>
      </>
    );
  const first = splitGuest(p.guests[0]);
  const more = p.guests.length > 1 ? ` and ${p.guests.length - 1} more` : "";
  return (
    <>
      <p className={clsx(TOP_SMALL, firstTone(o))} title={first.name + more}>
        <span className="sr-only">Plus one: </span>
        {first.name}
        {more}
      </p>
      <p className={LINE2} title={first.relation || undefined}>
        {first.relation || " "}
      </p>
    </>
  );
}

function Status({ p, o }: { p: LookPerson; o: AtelierOptions }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Mark stage={checkInStage(p)} o={o} small />
      <span className="truncate">{statusWords(p, o)}</span>
    </span>
  );
}

/** The small line under the status: where their order stands, with its own mark. */
function OrderNote({ p, o }: { p: LookPerson; o: AtelierOptions }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Mark stage={orderStage(p)} o={o} small />
      <span className="truncate">{orderWords(p, o)}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------

const LINE1 = "h-5 truncate text-sm leading-5";
/** First line of the Plus one and Status cells: the role's size and weight, sitting on the name's line. */
const TOP_SMALL = "flex h-5 items-end truncate pb-0.5 text-xs leading-4";
const firstTone = (o: AtelierOptions) => (o.firstLine === "navy" ? "text-brand-lea dark:text-slate-200" : "text-brand-grey dark:text-slate-400");
const LINE2 = "mt-0.5 h-4 truncate text-xs leading-4 text-brand-grey dark:text-slate-400";

export function LookAtelier(props: CheckInLookProps & { options?: AtelierOptions }) {
  const o = props.options ?? DEFAULT_OPTIONS;
  const {
    people,
    total,
    filter,
    setFilter,
    counts,
    arrival,
    setArrival,
    arrivalCounts,
    query,
    setQuery,
    selected,
    toggleSelected,
    clearSelected,
    checkInSelected,
    checkIn,
    addGuest
  } = props;
  const [guestFor, setGuestFor] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestError, setGuestError] = useState(false);
  const headingId = useId();
  const searching = query.trim().length > 0;

  const openGuest = (id: string) => {
    setGuestFor((cur) => (cur === id ? null : id));
    setGuestName("");
    setGuestError(false);
  };
  const closeGuest = () => {
    setGuestFor(null);
    setGuestName("");
    setGuestError(false);
  };
  const saveGuest = (id: string) => {
    const name = guestName.trim();
    if (!name) {
      setGuestError(true);
      return;
    }
    addGuest(id, name);
    closeGuest();
  };

  /** The one visible action and the More menu, in a fixed-width column so every button lines up. */
  const actionCell = (p: LookPerson, menu: Action[]) => {
    const receiptFirst = p.finished && p.hasOrders;
    return (
      <div className="flex w-[9.5rem] shrink-0 items-center justify-end gap-1.5">
        {!p.checkedIn ? (
          <Button size="sm" className="w-28" onClick={() => checkIn(p.id)} aria-label={`Check in ${p.name}`}>
            Check in
          </Button>
        ) : receiptFirst ? (
          <Button size="sm" variant="secondary" className="w-28" onClick={() => props.whatTheyBought(p.id)} aria-label={`Receipt for ${p.name}`}>
            <Receipt className="h-3.5 w-3.5" aria-hidden />
            Receipt
          </Button>
        ) : props.showQr ? (
          <Button size="sm" variant="secondary" className="w-28" onClick={() => props.showQr?.(p.id)} aria-label={`Shopping QR for ${p.name}`}>
            <QrCode className="h-3.5 w-3.5" aria-hidden />
            Shop QR
          </Button>
        ) : (
          <Button size="sm" variant="secondary" className="w-28" aria-expanded={guestFor === p.id} onClick={() => openGuest(p.id)} aria-label={`Add a guest for ${p.name}`}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden />
            Add guest
          </Button>
        )}
        <MoreMenu name={p.name} actions={menu} />
      </div>
    );
  };

  const selectCell = (p: LookPerson, isSelected: boolean) =>
    p.checkedIn ? (
      <span className="block h-4 w-4 shrink-0" aria-hidden />
    ) : (
      <label className="-m-2 inline-flex shrink-0 cursor-pointer p-2">
        <input
          type="checkbox"
          aria-label={`Select ${p.name} to check in together`}
          checked={isSelected}
          onChange={() => toggleSelected(p.id)}
          className="h-4 w-4 cursor-pointer accent-brand-lea"
        />
      </label>
    );

  return (
    <section className={R.panel} aria-labelledby={headingId}>
      {/* Heading */}
      <div className={R.header}>
        <div className="min-w-0">
          <h2 id={headingId} className={R.title}>
            Check-in
          </h2>
          <p className={R.lede}>Find a name and check them in. Typing searches all {total}, so someone who said no can still come in.</p>
        </div>
        <p className="shrink-0 text-sm text-brand-grey dark:text-slate-400">
          <span className="text-xl font-semibold tabular-nums text-brand-lea dark:text-slate-100">{counts.IN}</span>
          <span className="tabular-nums"> of {total}</span> here
        </p>
      </div>

      {/* Tier one: RSVP groups as underline tabs */}
      <div
        role="group"
        aria-label="Show people by RSVP"
        className="mt-6 flex flex-wrap gap-x-6 gap-y-1 border-b border-brand-lea/10 sm:gap-x-8 dark:border-white/10"
      >
        {RSVP_FILTERS.map((f) => {
          const on = filter === f.key && !searching;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f.key)}
              className={clsx(
                "-mb-px rounded-t border-b-2 px-0.5 pb-2.5 pt-1 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold/60",
                on
                  ? "border-brand-gold font-semibold text-brand-lea dark:text-slate-100"
                  : "border-transparent font-medium text-brand-grey hover:text-brand-lea dark:text-slate-400 dark:hover:text-slate-100"
              )}
            >
              {f.label}
              <span className="ml-1.5 text-xs font-normal tabular-nums text-brand-grey dark:text-slate-400">{counts[f.key]}</span>
            </button>
          );
        })}
      </div>

      {/* Tier two: arrival, with search on its left */}
      <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-grey dark:text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search all ${total} by name`}
            aria-label="Search everyone by name"
            className={clsx(R.input, "py-2 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden")}
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-brand-grey transition hover:text-brand-lea dark:text-slate-400 dark:hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
        <div className={clsx(R.segmentGroup, "max-w-full flex-wrap self-start sm:ml-auto sm:self-auto")} role="group" aria-label="Show by arrival">
          {ARRIVAL_FILTERS.map((f) => {
            const on = arrival === f.key && !searching;
            return (
              <button key={f.key} type="button" aria-pressed={on} onClick={() => setArrival(f.key)} className={clsx(R.segment, on ? R.segmentOn : R.segmentOff)}>
                {f.label}
                <span className={clsx("ml-1.5 font-normal tabular-nums", on ? "text-white/70" : "opacity-70")}>{arrivalCounts[f.key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Group check-in */}
      {selected.size ? (
        <div className={clsx(R.note, "mt-4 flex flex-wrap items-center gap-x-4 gap-y-2")} aria-live="polite">
          <span className={clsx(R.strong, "tabular-nums")}>{selected.size} selected</span>
          <Button size="sm" variant="gold" onClick={checkInSelected}>
            Check in {selected.size} together
          </Button>
          <Button size="sm" variant="link" onClick={clearSelected}>
            Clear
          </Button>
        </div>
      ) : null}

      {!people.length ? <p className={clsx(R.note, "mt-4")}>Nobody matches.</p> : null}

      {/* Rows. The list bleeds 12px each side so a row's own padding lines its text up with the
          panel, and nothing clips the gold glow. */}
      {people.length ? (
        <>
        {o.header ? (
          <div
            aria-hidden
            className="-mx-3 mt-4 hidden items-end gap-x-5 border-b border-brand-lea/10 px-3 pb-2 text-xs text-brand-grey dark:border-white/10 dark:text-slate-400 lg:grid lg:grid-cols-[1rem_2.5rem_minmax(0,1.35fr)_minmax(0,1.15fr)_minmax(0,1fr)_5.5rem_9.5rem]"
          >
            <span />
            <span />
            <span>Guest</span>
            <span>Plus one</span>
            <span>Status</span>
            <span>Store credit</span>
            <span />
          </div>
        ) : null}
        <ul className={clsx("-mx-3", o.header ? "mt-1 lg:mt-0" : "mt-4", o.rows === "hairline" ? "divide-y divide-brand-lea/10 dark:divide-white/10" : "space-y-1")}>
          {people.map((p) => {
            const isSelected = selected.has(p.id);
            const receiptFirst = p.finished && p.hasOrders;
            const all: Action[] = p.checkedIn
              ? [
                  ...(p.hasOrders ? [{ key: "bought" as const, label: "What they bought", icon: Receipt, run: () => props.whatTheyBought(p.id) }] : []),
                  ...(p.finished ? [{ key: "again" as const, label: "Shop again", icon: RotateCcw, run: () => props.shopAgain(p.id) }] : []),
                  ...(props.showQr ? [{ key: "qr" as const, label: "Shopping QR for their phone", icon: QrCode, run: () => props.showQr?.(p.id) }] : []),
                  { key: "guest" as const, label: "Add guest", icon: UserPlus, run: () => openGuest(p.id) },
                  { key: "undo" as const, label: "Undo check-in", icon: Undo2, run: () => props.undoCheckIn(p.id) }
                ]
              : [];
            // Checked in and still shopping: their QR is the one button (they order on their phone).
            const lead = receiptFirst ? "bought" : props.showQr ? "qr" : "guest";
            const menu = all.filter((a) => a.key !== lead);
            const guestOpen = guestFor === p.id;
            const fieldId = `atelier-guest-${p.id}`;
            const guestTitle = p.guests.map(wordGuest).join("; ");

            return (
              <li
                key={p.id}
                className={clsx(
                  "relative rounded px-3 transition-shadow hover:z-10 hover:shadow-glow",
                  isSelected && "bg-brand-lea/[0.03] dark:bg-white/[0.04]"
                )}
              >
                {/* Wide: aligned columns, no header row */}
                <div className="hidden h-[76px] items-center gap-x-5 lg:grid lg:grid-cols-[1rem_2.5rem_minmax(0,1.35fr)_minmax(0,1.15fr)_minmax(0,1fr)_5.5rem_9.5rem]">
                  {selectCell(p, isSelected)}
                  <Monogram p={p} isSelected={isSelected} />
                  <div className="min-w-0">
                    <p className={clsx(LINE1, "font-medium text-brand-lea dark:text-slate-100")} title={p.name}>
                      {p.name}
                    </p>
                    <p className={LINE2} title={p.role || undefined}>
                      {p.role || " "}
                    </p>
                  </div>
                  {/* Plus one: name, then relationship - the role's style on both lines. */}
                  <div className="min-w-0">
                    <GuestLines p={p} o={o} />
                  </div>
                  <div className="min-w-0">
                    <p className={clsx(TOP_SMALL, firstTone(o))}>
                      <Status p={p} o={o} />
                    </p>
                    <p className={clsx(LINE2, "flex items-center")}>
                      <OrderNote p={p} o={o} />
                    </p>
                  </div>
                  {/* Store credit: the amount alone, left-aligned like the other columns. */}
                  <div className={clsx("min-w-0", o.credit === "center" ? "flex items-center self-stretch" : "")}>
                    <p className={clsx(LINE1, "font-medium tabular-nums text-brand-lea dark:text-slate-100")}>{money(p.credit)}</p>
                    {o.credit === "name" ? <p className={LINE2}> </p> : null}
                  </div>
                  {actionCell(p, menu)}
                </div>

                {/* Narrow: Gallery-style stack, every line always drawn so rows stay one height */}
                <div className="flex gap-3 py-4 lg:hidden">
                  <div className="flex h-10 items-center">{selectCell(p, isSelected)}</div>
                  <Monogram p={p} isSelected={isSelected} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className={clsx(LINE1, "font-medium text-brand-lea dark:text-slate-100")} title={p.name}>
                          {p.name}
                        </p>
                        <p className={LINE2}>{p.role || " "}</p>
                      </div>
                      <div className="hidden sm:block">{actionCell(p, menu)}</div>
                    </div>
                    <div className="mt-2.5 flex h-4 items-center justify-between gap-3 text-xs leading-4">
                      <Status p={p} o={o} />
                      <span className="shrink-0 tabular-nums font-medium text-brand-lea dark:text-slate-100">{money(p.credit)}</span>
                    </div>
                    <div className="mt-1.5 flex h-4 items-center justify-between gap-3 text-xs leading-4 text-brand-grey dark:text-slate-400">
                      <span className="min-w-0 truncate" title={guestTitle || undefined}>
                        {p.guests.length ? (
                          <>
                            {splitGuest(p.guests[0]).name}
                            {splitGuest(p.guests[0]).relation ? `, ${splitGuest(p.guests[0]).relation.toLowerCase()}` : ""}
                          </>
                        ) : (
                          "No guest"
                        )}
                      </span>
                      <span className="flex min-w-0 max-w-[50%] shrink-0 justify-end">
                        <OrderNote p={p} o={o} />
                      </span>
                    </div>
                    <div className="mt-3 flex justify-end sm:hidden">{actionCell(p, menu)}</div>
                  </div>
                </div>

                {/* Add guest: the only thing allowed to grow a row, and only its own */}
                {guestOpen ? (
                  <form
                    className="pb-4 pl-[3.25rem] lg:-mt-2 lg:pl-[5.75rem]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveGuest(p.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.stopPropagation();
                        closeGuest();
                      }
                    }}
                  >
                    <label htmlFor={fieldId} className="text-xs font-medium text-brand-lea dark:text-slate-200">
                      Guest of {p.name}
                    </label>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <input
                        id={fieldId}
                        autoFocus
                        value={guestName}
                        onChange={(e) => {
                          setGuestName(e.target.value);
                          if (guestError) setGuestError(false);
                        }}
                        placeholder="Guest's full name"
                        aria-invalid={guestError}
                        aria-describedby={guestError ? `${fieldId}-error` : undefined}
                        className={clsx(R.input, "min-w-0 max-w-[260px] flex-1 basis-40 py-2", guestError && "border-amber-500 dark:border-amber-500")}
                      />
                      <Button size="sm" type="submit">
                        Add guest
                      </Button>
                      <Button size="sm" variant="link" onClick={closeGuest}>
                        Cancel
                      </Button>
                    </div>
                    {guestError ? (
                      <p id={`${fieldId}-error`} role="alert" className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Type the guest&apos;s name first.
                      </p>
                    ) : null}
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
        </>
      ) : null}
    </section>
  );
}
