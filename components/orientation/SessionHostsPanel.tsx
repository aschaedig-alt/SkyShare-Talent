"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

// Session hosts - the people who run the orientation day (Aimee, Nov 30 2026).
// They start from the standing list, can be dropped from or added to one session,
// and go on the Google invite as guests. See lib/orientation/session-hosts.ts.
//
// Saving a list emails nobody. Putting a host on the invite DOES (Google sends the
// invitation), so that stays a separate, confirmed button, the same as every other
// guest on this panel. Taking one off is quiet, as it is everywhere else here.

export type Host = { name: string; email: string };
type PersonHit = { id: string; name: string; position: string | null; email: string | null };

const chip =
  "inline-flex items-center gap-1.5 rounded border border-brand-lea/20 bg-white px-2 py-1 text-[12px] text-brand-lea dark:border-white/10 dark:bg-[#0f2033] dark:text-slate-100";
const linkBtn = "text-[11px] font-semibold text-brand-eden underline-offset-2 hover:underline disabled:opacity-50 dark:text-slate-300";

async function postHosts(body: Record<string, unknown>): Promise<void> {
  const res = await fetch("/api/orientation/session-hosts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message ?? "Couldn't save the hosts.");
  }
}

export function SessionHostsPanel({
  sessionId,
  hosts,
  followsStanding,
  liveAttendees,
  hasInvite,
  inviteExists,
  busy,
  onAddToInvite,
  onRemoveFromInvite,
  onChanged
}: {
  sessionId: string;
  hosts: Host[];
  followsStanding: boolean;
  /** Lower-cased addresses on the Google invite right now. */
  liveAttendees: Set<string>;
  hasInvite: boolean;
  /** An invite is linked even if Google cannot be read right now. */
  inviteExists: boolean;
  busy: boolean;
  onAddToInvite: (emails: string[], names: string[]) => void;
  onRemoveFromInvite: (emails: string[]) => void;
  /** Re-read the panel after a list changes. */
  onChanged: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingStanding, setEditingStanding] = useState(false);

  const onInvite = (email: string) => liveAttendees.has(email.toLowerCase());
  const missing = hasInvite ? hosts.filter((h) => !onInvite(h.email)) : [];

  async function saveSession(next: Host[]) {
    setSaving(true);
    setError(null);
    try {
      await postHosts({ sessionId, hosts: next });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the hosts.");
    } finally {
      setSaving(false);
    }
  }

  async function removeHost(host: Host) {
    await saveSession(hosts.filter((h) => h.email.toLowerCase() !== host.email.toLowerCase()));
    if (hasInvite && onInvite(host.email) && confirm(`${host.name} is on the calendar invite. Take them off it too? It is quiet - Google does not email them.`)) {
      onRemoveFromInvite([host.email]);
    }
  }

  async function resetToStanding() {
    setSaving(true);
    setError(null);
    try {
      await postHosts({ sessionId, reset: true });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reset the hosts.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 rounded border border-brand-lea/15 p-3 dark:border-white/10">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-brand-lea dark:text-slate-100">Session hosts</h3>
          <p className="mt-0.5 text-[11px] text-brand-grey dark:text-slate-400">
            They run the day. They go on the calendar invite as guests, but they are not attendees.
            {followsStanding ? " Following the standing list." : " Changed for this session."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!followsStanding ? (
            <button type="button" onClick={() => void resetToStanding()} disabled={saving || busy} className={linkBtn}>
              Reset to the standing list
            </button>
          ) : null}
          <button type="button" onClick={() => setEditingStanding((v) => !v)} className={linkBtn}>
            {editingStanding ? "Close the standing list" : "Edit the standing list…"}
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {hosts.length === 0 ? (
          <p className="text-[12px] text-amber-700 dark:text-amber-300">No hosts on this session.</p>
        ) : (
          hosts.map((h) => (
            <span key={h.email} className={chip} title={h.email}>
              {h.name}
              {hasInvite ? (
                <span
                  className={
                    onInvite(h.email)
                      ? "rounded bg-emerald-50 px-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "rounded bg-amber-50 px-1 text-[10px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                  }
                >
                  {onInvite(h.email) ? "on invite" : "not on invite yet"}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => void removeHost(h)}
                disabled={saving || busy}
                aria-label={`Remove ${h.name} from this session's hosts`}
                title="Remove from this session"
                className="font-bold text-red-600 transition hover:text-red-700 disabled:opacity-50 dark:text-red-400"
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>

      <PersonAdder
        placeholder="Add a host for this session only: search employees by name, or type an email"
        exclude={hosts.map((h) => h.email)}
        disabled={saving || busy}
        onAdd={(host) => void saveSession([...hosts, host])}
      />

      {missing.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            onClick={() => {
              const names = missing.map((h) => h.name);
              if (
                confirm(
                  `Add ${names.join(", ")} to the calendar invite as ${missing.length === 1 ? "a host" : "hosts"}?\n\nGoogle emails them immediately. This cannot be undone.`
                )
              ) {
                onAddToInvite(
                  missing.map((h) => h.email),
                  names
                );
              }
            }}
            disabled={busy || saving}
          >
            {missing.length === 1 ? `Add ${missing[0].name} to the invite` : `Add ${missing.length} hosts to the invite`}
          </Button>
          <span className="text-[11px] text-brand-grey dark:text-slate-400">Adding emails them straight away, same as any guest.</span>
        </div>
      ) : !hasInvite && hosts.length > 0 ? (
        <p className="mt-2 text-[11px] text-brand-grey dark:text-slate-400">
          {inviteExists
            ? "The invite can't be read right now, so whether each host is on it isn't shown."
            : "Once the invite exists, adding the attendees puts the hosts on it too."}
        </p>
      ) : null}

      {error ? <p className="mt-2 text-[12px] text-red-700 dark:text-red-300">{error}</p> : null}

      {editingStanding ? <StandingHostsEditor onSaved={onChanged} /> : null}
    </div>
  );
}

function StandingHostsEditor({ onSaved }: { onSaved: () => void }) {
  const [hosts, setHosts] = useState<Host[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/orientation/session-hosts")
      .then((r) => r.json())
      .then((d: { standing?: Host[] }) => !cancelled && setHosts(d.standing ?? []))
      .catch(() => !cancelled && setError("Couldn't load the standing list."));
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(next: Host[]) {
    setSaving(true);
    setError(null);
    try {
      await postHosts({ standing: next });
      setHosts(next);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the standing list.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 rounded border border-brand-lea/10 bg-brand-cloudDancer/30 p-3 dark:border-white/10 dark:bg-white/5">
      <h4 className="text-[12.5px] font-semibold text-brand-lea dark:text-slate-100">The standing list</h4>
      <p className="mt-0.5 text-[11px] text-brand-grey dark:text-slate-400">
        Every session starts with these people. A session somebody has already changed keeps its own list.
      </p>
      {hosts === null ? (
        <p className="mt-2 text-[12px] text-brand-grey dark:text-slate-400">Loading…</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {hosts.length === 0 ? <p className="text-[12px] text-brand-grey dark:text-slate-400">Nobody yet.</p> : null}
            {hosts.map((h) => (
              <span key={h.email} className={chip} title={h.email}>
                {h.name}
                <button
                  type="button"
                  onClick={() => void save(hosts.filter((x) => x.email !== h.email))}
                  disabled={saving}
                  aria-label={`Remove ${h.name} from the standing list`}
                  className="font-bold text-red-600 transition hover:text-red-700 disabled:opacity-50 dark:text-red-400"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <PersonAdder
            placeholder="Add someone to every future session"
            exclude={hosts.map((h) => h.email)}
            disabled={saving}
            onAdd={(host) => void save([...hosts, host])}
          />
        </>
      )}
      {error ? <p className="mt-2 text-[12px] text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}

/** Search the employee list (same endpoint as the guest picker), or take a typed address. */
function PersonAdder({
  placeholder,
  exclude,
  disabled,
  onAdd
}: {
  placeholder: string;
  exclude: string[];
  disabled: boolean;
  onAdd: (host: Host) => void;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PersonHit[]>([]);
  const taken = new Set(exclude.map((e) => e.toLowerCase()));

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(`/api/new-hires/supervisor-search?q=${encodeURIComponent(term)}`)
        .then((r) => r.json())
        .then((d: { people?: PersonHit[] }) => !cancelled && setHits(d.people ?? []))
        .catch(() => !cancelled && setHits([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const typed = q.trim();
  const typedOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) && !taken.has(typed.toLowerCase());

  function add(host: Host) {
    onAdd(host);
    setQ("");
    setHits([]);
  }

  return (
    <div className="mt-2">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        className="w-full max-w-xl rounded border border-brand-lea/20 px-2 py-1.5 text-sm dark:border-white/10 dark:bg-[#0f2033] dark:text-slate-100 dark:placeholder:text-slate-500"
      />
      {hits.length > 0 ? (
        <ul className="mt-1 max-w-xl rounded border border-brand-lea/15 dark:border-white/10">
          {hits.slice(0, 8).map((p) => {
            const off = !p.email || taken.has(p.email.toLowerCase());
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={off || disabled}
                  onClick={() => p.email && add({ name: p.name, email: p.email })}
                  className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-[12px] text-brand-black transition hover:bg-brand-cloudDancer/60 disabled:opacity-45 dark:text-slate-200 dark:hover:bg-white/5"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {p.name}
                    {p.position ? <span className="text-brand-grey dark:text-slate-400"> · {p.position}</span> : null}
                  </span>
                  <span className="shrink-0 text-[10px] text-brand-grey dark:text-slate-400">
                    {!p.email ? "no email" : taken.has(p.email.toLowerCase()) ? "already a host" : p.email}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {typedOk ? (
        <button type="button" onClick={() => add({ name: typed, email: typed })} disabled={disabled} className={`mt-1 ${linkBtn}`}>
          Add {typed} as a host
        </button>
      ) : null}
    </div>
  );
}
