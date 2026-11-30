"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { clsx } from "clsx";
import { Check, FileSpreadsheet, Pencil, Plus, Printer, Search, Undo2, X } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { R } from "@/components/reports/report-ui";
import type { RaffleImportPreview, RafflePrizeView, RaffleView } from "@/lib/party-store/raffle";

// THE RAFFLE (his ask, Nov 30 2026): "Let's have raffle prizes listed somewhere and
// give us the ability to mark who won what for later." The prizes live in
// lib/party-store/raffle.ts; the planners' "Raffle Items" sheet can be brought in
// (preview first). One row per prize, every row the same height (two reserved
// lines per column, truncating). No all-caps text anywhere (his rule for party pages).

type Filter = "ALL" | "NOT_DRAWN" | "DRAWN" | "NOT_HANDED";
const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "NOT_DRAWN", label: "Not drawn" },
  { key: "DRAWN", label: "Drawn" },
  { key: "NOT_HANDED", label: "Not handed out" }
];

const drawn = (p: RafflePrizeView) => Boolean(p.winnerLabel);
const dollars = (n: number | null) =>
  n === null ? null : n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const LINE1 = "block h-5 truncate text-sm leading-5";
const LINE2 = "mt-0.5 block h-4 truncate text-xs leading-4 text-brand-grey dark:text-slate-400";

/** A tick box that is a button: navy + gold when on. */
function Toggle({ on, label, word, disabled, onClick }: { on: boolean; label: string; word: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "inline-flex min-h-[40px] items-center gap-2 rounded border px-2.5 text-xs font-semibold transition hover:shadow-glow disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:shadow-none",
        on
          ? "border-brand-lea bg-brand-lea text-white ring-1 ring-brand-gold dark:border-brand-gold"
          : "border-brand-lea/15 text-brand-grey hover:text-brand-lea dark:border-white/10 dark:text-slate-400 dark:hover:text-slate-100"
      )}
    >
      <span
        aria-hidden
        className={clsx(
          "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border",
          on ? "border-brand-gold bg-brand-gold text-brand-lea" : "border-brand-grey/50 dark:border-slate-600"
        )}
      >
        {on ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
      </span>
      {word}
    </button>
  );
}

type Post = (body: Record<string, unknown>) => Promise<{ ok: boolean; message?: string; data?: Record<string, unknown> }>;

// ---------------------------------------------------------------------------
// Dialogs

function PrizeDialog({ prize, onClose, post }: { prize: RafflePrizeView | "new"; onClose: () => void; post: Post }) {
  const isNew = prize === "new";
  const [name, setName] = useState(isNew ? "" : prize.name);
  const [cost, setCost] = useState(isNew || prize.cost === null ? "" : String(prize.cost));
  const [notes, setNotes] = useState(isNew ? "" : prize.notes ?? "");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { name: useId(), cost: useId(), notes: useId() };
  const title = isNew ? "Add a prize" : "Edit prize";

  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const res = await post(body);
    setBusy(false);
    if (res.ok) onClose();
    else setError(res.message ?? "That did not save. Try again.");
  };
  const save = () => {
    if (!name.trim()) return setError("Give the prize a name.");
    void run(isNew ? { action: "add", name, cost: cost || null, notes } : { action: "update", prizeId: prize.id, name, cost: cost || null, notes });
  };

  return (
    <Modal open onClose={onClose} title={title} busy={busy}>
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2 className={clsx(R.title, "pr-8")}>{title}</h2>
        <div>
          <label htmlFor={ids.name} className={R.labelPlain}>
            Prize
          </label>
          <input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} className={clsx(R.input, "mt-1 py-2 text-sm")} autoFocus />
        </div>
        <div>
          <label htmlFor={ids.cost} className={R.labelPlain}>
            Cost in dollars (optional)
          </label>
          <input id={ids.cost} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" className={clsx(R.input, "mt-1 py-2 text-sm")} />
        </div>
        <div>
          <label htmlFor={ids.notes} className={R.labelPlain}>
            Notes (optional)
          </label>
          <input id={ids.notes} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Who is buying it, when it arrives" className={clsx(R.input, "mt-1 py-2 text-sm")} />
        </div>
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {!isNew ? (
            confirmRemove ? (
              <span className="flex items-center gap-2">
                <Button variant="danger" size="sm" disabled={busy} onClick={() => void run({ action: "remove", prizeId: prize.id })}>
                  Yes, remove it
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>
                  Keep it
                </Button>
              </span>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)} aria-label={`Remove ${prize.name}`}>
                Remove prize
              </Button>
            )
          ) : (
            <span />
          )}
          <span className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {isNew ? "Add prize" : "Save"}
            </Button>
          </span>
        </div>
      </form>
    </Modal>
  );
}

function WinnerDialog({ prize, employees, onClose, post }: { prize: RafflePrizeView; employees: RaffleView["employees"]; onClose: () => void; post: Post }) {
  const [query, setQuery] = useState("");
  const [other, setOther] = useState(prize.winnerNewHireId ? "" : prize.winnerName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = { search: useId(), other: useId() };
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return employees.filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).slice(0, 10);
  }, [query, employees]);

  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const res = await post({ action: "winner", prizeId: prize.id, ...body });
    setBusy(false);
    if (res.ok) onClose();
    else setError(res.message ?? "That did not save. Try again.");
  };

  return (
    <Modal open onClose={onClose} title={`Who won ${prize.name}`} busy={busy}>
      <div className="space-y-4 p-5">
        <div className="pr-8">
          <h2 className={R.title}>Who won?</h2>
          <p className={R.lede}>{prize.name}</p>
        </div>
        {prize.winnerLabel ? (
          <p className={clsx(R.note, "mt-0 flex items-center justify-between gap-2")}>
            <span className="min-w-0 truncate">
              Now: <span className={R.strong}>{prize.winnerLabel}</span>
            </span>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run({ clear: true })} aria-label={`Clear the winner of ${prize.name}`}>
              <X className="h-3.5 w-3.5" aria-hidden /> Clear
            </Button>
          </p>
        ) : null}
        <div>
          <label htmlFor={ids.search} className={R.labelPlain}>
            An employee
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-grey dark:text-slate-400" aria-hidden />
            <input
              id={ids.search}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${employees.length} employees by name`}
              className={clsx(R.input, "py-2 pl-8 text-sm")}
              autoFocus
            />
          </div>
          {query.trim() ? (
            matches.length ? (
              <ul className="mt-2 divide-y divide-brand-lea/10 rounded border border-brand-lea/10 dark:divide-white/10 dark:border-white/10" aria-label="Matching employees">
                {matches.map((e) => {
                  const on = prize.winnerNewHireId === e.id;
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void run({ newHireId: e.id })}
                        aria-label={`${e.name} won ${prize.name}`}
                        className={clsx(
                          "flex min-h-[44px] w-full flex-col justify-center px-3 py-1.5 text-left transition hover:shadow-glow",
                          on && "bg-brand-lea text-white ring-1 ring-brand-gold"
                        )}
                      >
                        <span className={clsx("truncate text-sm font-semibold", on ? "text-white" : "text-brand-lea dark:text-slate-100")}>{e.name}</span>
                        <span className={clsx("truncate text-xs", on ? "text-white/70" : "text-brand-grey dark:text-slate-400")}>{e.position ?? " "}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={R.footnote}>No employee by that name. Type it under Someone else.</p>
            )
          ) : null}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!other.trim()) return setError("Type who won.");
            void run({ name: other });
          }}
        >
          <label htmlFor={ids.other} className={R.labelPlain}>
            Someone else (a guest, or two names)
          </label>
          <div className="mt-1 flex gap-2">
            <input id={ids.other} value={other} onChange={(e) => setOther(e.target.value)} placeholder="Their name" className={clsx(R.input, "py-2 text-sm")} />
            <Button type="submit" variant="secondary" disabled={busy}>
              Save
            </Button>
          </div>
        </form>
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      </div>
    </Modal>
  );
}

function ImportDialog({ storeId, view, onClose, post }: { storeId: string; view: RaffleView; onClose: () => void; post: Post }) {
  const [preview, setPreview] = useState<RaffleImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await fetch(`/api/events/store/${storeId}/raffle?preview=sheet`, { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as RaffleImportPreview & { message?: string };
      if (!live) return;
      if (res.ok) setPreview(data);
      else setError(data.message ?? "Could not read the planning sheet.");
    })();
    return () => {
      live = false;
    };
  }, [storeId]);

  const nothing = preview && !preview.add.length && !preview.update.length;
  const bringIn = async () => {
    setBusy(true);
    const res = await post({ action: "import" });
    setBusy(false);
    if (res.ok) onClose();
    else setError(res.message ?? "That did not save. Try again.");
  };

  return (
    <Modal open onClose={onClose} title="Bring in from the planning sheet" busy={busy} maxWidth="max-w-lg">
      <div className="space-y-4 p-5">
        <div className="pr-8">
          <h2 className={R.title}>Bring in from the planning sheet</h2>
          <p className={R.lede}>
            Reads the{" "}
            <a href={view.sheetUrl} target="_blank" rel="noreferrer" className={R.link}>
              {view.sheetTab}
            </a>{" "}
            tab. New prizes are added and costs filled in. A winner already marked here is never replaced. Nothing changes until you press Bring them in.
          </p>
        </div>
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        {!preview && !error ? <p className={R.muted}>Reading the sheet...</p> : null}
        {preview ? (
          <>
            <p className={R.note}>
              Found <span className={R.strong}>{preview.rows}</span> prizes in the sheet: <span className={R.strong}>{preview.add.length}</span> new,{" "}
              <span className={R.strong}>{preview.update.length}</span> to update, {preview.unchanged} already the same.
            </p>
            {preview.add.length ? (
              <div>
                <h3 className={R.listTitle}>New</h3>
                <ul className="mt-1 space-y-1 text-sm">
                  {preview.add.map((a) => (
                    <li key={a.sheetRow} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate text-brand-lea dark:text-slate-100">
                        {a.name}
                        {a.winner ? <span className={R.muted}> · won by {a.winner}</span> : null}
                      </span>
                      <span className="shrink-0 tabular-nums text-brand-grey dark:text-slate-400">{dollars(a.cost) ?? "No cost"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {preview.update.length ? (
              <div>
                <h3 className={R.listTitle}>Updated</h3>
                <ul className="mt-1 space-y-1 text-sm">
                  {preview.update.map((u, i) => (
                    <li key={i} className="text-brand-lea dark:text-slate-100">
                      {u.name}: <span className={R.muted}>{u.changes.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {nothing ? "Close" : "Cancel"}
          </Button>
          {preview && !nothing ? (
            <Button disabled={busy} onClick={() => void bringIn()}>
              Bring them in
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Print

function printWinners(view: RaffleView) {
  const rows = view.prizes
    .map(
      (p) =>
        `<tr><td>${esc(p.name)}</td><td>${p.winnerLabel ? esc(p.winnerLabel) : '<span class="m">Not drawn</span>'}</td><td>${p.handedOut ? "Handed out" : ""}</td></tr>`
    )
    .join("");
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>Raffle winners</title><style>body{font-family:system-ui,sans-serif;color:#0d2c43;margin:32px}h1{font-size:20px;margin:0 0 4px}p{color:#666;font-size:12px;margin:0 0 16px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #ddd}th{font-size:11px;color:#666;font-weight:600}.m{color:#999}</style></head><body><h1>Raffle winners</h1><p>${esc(view.storeName)} · printed ${esc(when(new Date().toISOString()) ?? "")}</p><table><thead><tr><th>Prize</th><th>Winner</th><th>Handed out</th></tr></thead><tbody>${rows}</tbody></table></body></html>`
  );
  w.document.close();
  w.focus();
  w.print();
}

// ---------------------------------------------------------------------------
// The tab

export function RaffleTab({ storeId }: { storeId: string }) {
  const [view, setView] = useState<RaffleView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<RafflePrizeView | "new" | null>(null);
  const [picking, setPicking] = useState<RafflePrizeView | null>(null);
  const [importing, setImporting] = useState(false);
  const headingId = useId();
  const url = `/api/events/store/${storeId}/raffle`;

  const load = useCallback(async () => {
    const res = await fetch(url, { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as RaffleView & { message?: string };
    if (res.ok) {
      setView(data);
      setLoadError(null);
    } else setLoadError(data.message ?? "Could not load the raffle.");
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  const post: Post = useCallback(
    async (body) => {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok && Array.isArray(data.prizes)) setView(data as unknown as RaffleView);
      return { ok: res.ok, message: typeof data.message === "string" ? data.message : undefined, data };
    },
    [url]
  );

  const quick = async (prizeId: string, body: Record<string, unknown>) => {
    setBusyId(prizeId);
    setError(null);
    setNotice(null);
    const res = await post({ prizeId, ...body });
    setBusyId(null);
    if (!res.ok) setError(res.message ?? "That did not save. Try again.");
  };

  const undo = async () => {
    setError(null);
    const note = view?.undoNote;
    const res = await post({ action: "undo" });
    if (res.ok) setNotice(note ? `Undone: ${note}` : "Undone.");
    else setError(res.message ?? "Could not undo.");
  };

  const prizes = useMemo(() => view?.prizes ?? [], [view]);
  const counts = useMemo(
    () => ({
      ALL: prizes.length,
      NOT_DRAWN: prizes.filter((p) => !drawn(p)).length,
      DRAWN: prizes.filter(drawn).length,
      NOT_HANDED: prizes.filter((p) => drawn(p) && !p.handedOut).length,
      HANDED: prizes.filter((p) => p.handedOut).length
    }),
    [prizes]
  );
  const shown = prizes.filter((p) =>
    filter === "ALL" ? true : filter === "NOT_DRAWN" ? !drawn(p) : filter === "DRAWN" ? drawn(p) : drawn(p) && !p.handedOut
  );

  if (!view) {
    return (
      <section className={R.panel}>
        <p className={loadError ? "text-sm text-red-600 dark:text-red-400" : R.muted}>{loadError ?? "Loading the raffle..."}</p>
      </section>
    );
  }

  return (
    <section className={R.panel} aria-labelledby={headingId}>
      <div className={R.header}>
        <div className="min-w-0">
          <h2 id={headingId} className={R.title}>
            Raffle
          </h2>
          <p className={R.lede}>The prizes, who won each one, and whether it has been handed over.</p>
        </div>
        <p className="shrink-0 text-sm text-brand-grey dark:text-slate-400" aria-live="polite">
          <span className="font-semibold tabular-nums text-brand-lea dark:text-slate-100">{counts.ALL}</span> {counts.ALL === 1 ? "prize" : "prizes"} ·{" "}
          <span className="font-semibold tabular-nums text-brand-lea dark:text-slate-100">{counts.DRAWN}</span> drawn ·{" "}
          <span className="font-semibold tabular-nums text-brand-lea dark:text-slate-100">{counts.HANDED}</span> handed out
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden /> Add a prize
        </Button>
        <Button variant="secondary" onClick={() => setImporting(true)} disabled={!view.sheetsConfigured} title={view.sheetsConfigured ? undefined : "This server cannot read Google Sheets"}>
          <FileSpreadsheet className="h-4 w-4" aria-hidden /> Bring in from the planning sheet
        </Button>
        <Button variant="secondary" onClick={() => printWinners(view)} disabled={!prizes.length}>
          <Printer className="h-4 w-4" aria-hidden /> Print winners list
        </Button>
        <Button variant="ghost" onClick={() => void undo()} disabled={!view.canUndo} title={view.undoNote ? `Undo: ${view.undoNote}` : "Nothing to undo"} className="sm:ml-auto">
          <Undo2 className="h-4 w-4" aria-hidden /> Undo last change
        </Button>
      </div>
      {view.canUndo && view.undoNote ? <p className={R.footnote}>Last change: {view.undoNote}</p> : null}
      {notice ? <p className={R.note} role="status">{notice}</p> : null}
      {error ? (
        <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      <div className={clsx(R.segmentGroup, "mt-4 max-w-full flex-wrap")} role="group" aria-label="Show prizes">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={clsx(R.segment, "min-h-[36px]", filter === f.key ? R.segmentOn : R.segmentOff)}
          >
            {f.label}
            <span className="ml-1.5 font-normal tabular-nums opacity-80">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {!prizes.length ? (
        <p className={R.note}>No prizes yet. Add one, or bring in the list from the planning sheet.</p>
      ) : !shown.length ? (
        <p className={R.note}>No prizes in this view.</p>
      ) : (
        <>
          <div className={clsx(R.theadPlain, "mt-4 hidden rounded px-3 py-2 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_auto] lg:gap-4")} aria-hidden>
            <span>Prize</span>
            <span>Winner</span>
            <span className="w-[19rem]">Status</span>
          </div>
          <ul className="divide-y divide-brand-lea/10 dark:divide-white/10" aria-label="Prizes">
            {shown.map((p) => {
              const busy = busyId === p.id;
              const sub = [dollars(p.cost), p.notes].filter(Boolean).join(" · ");
              return (
                <li
                  key={p.id}
                  aria-busy={busy}
                  className="grid grid-cols-1 gap-x-4 gap-y-2 rounded px-3 py-3 transition hover:shadow-glow sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_auto] lg:items-center"
                >
                  {/* Prize: name, then cost and notes */}
                  <div className="flex min-w-0 items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <span className={clsx(LINE1, "font-semibold text-brand-lea dark:text-slate-100")}>{p.name}</span>
                      <span className={LINE2}>{sub || "No cost or notes"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      aria-label={`Edit ${p.name}`}
                      className="-mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded text-brand-grey transition hover:text-brand-lea hover:shadow-glow dark:text-slate-400 dark:hover:text-slate-100"
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                  </div>

                  {/* Winner: the name (tap to change), then when */}
                  <button
                    type="button"
                    onClick={() => setPicking(p)}
                    aria-label={p.winnerLabel ? `${p.winnerLabel} won ${p.name}. Change the winner` : `Pick who won ${p.name}`}
                    className="min-h-[44px] min-w-0 rounded border border-brand-lea/10 px-2.5 py-1 text-left transition hover:border-brand-gold/50 hover:shadow-glow dark:border-white/10"
                  >
                    {p.winnerLabel ? (
                      <>
                        <span className={clsx(LINE1, "font-semibold text-brand-lea dark:text-slate-100")}>{p.winnerLabel}</span>
                        <span className={LINE2}>{[p.winnerRole ?? (p.winnerNewHireId ? null : "Not on the roster"), when(p.drawnAt)].filter(Boolean).join(" · ") || " "}</span>
                      </>
                    ) : (
                      <>
                        <span className={clsx(LINE1, "text-brand-grey dark:text-slate-400")}>Not drawn</span>
                        <span className={clsx(LINE2, "text-brand-eden dark:text-brand-sweet")}>Pick a winner</span>
                      </>
                    )}
                  </button>

                  {/* Status toggles */}
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1 lg:w-[19rem] lg:flex-nowrap lg:justify-end">
                    <Toggle
                      on={p.received}
                      word="Received"
                      label={`${p.name} received`}
                      disabled={busy}
                      onClick={() => void quick(p.id, { action: "update", received: !p.received })}
                    />
                    <Toggle
                      on={p.handedOut}
                      word="Handed out"
                      label={`${p.name} handed out to the winner`}
                      disabled={busy || (!drawn(p) && !p.handedOut)}
                      onClick={() => void quick(p.id, { action: "handedOut", handedOut: !p.handedOut })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {editing ? <PrizeDialog prize={editing} onClose={() => setEditing(null)} post={post} /> : null}
      {picking ? <WinnerDialog prize={picking} employees={view.employees} onClose={() => setPicking(null)} post={post} /> : null}
      {importing ? <ImportDialog storeId={storeId} view={view} onClose={() => setImporting(false)} post={post} /> : null}
    </section>
  );
}
