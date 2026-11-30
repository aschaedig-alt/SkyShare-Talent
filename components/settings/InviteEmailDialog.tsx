"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui";
import { EmailBodyEditor } from "@/components/shared/EmailBodyEditor";

// Sends the Front template "SkyShare Journey Access" to somebody waiting for their
// first sign-in (lib/front/journey-access-email.ts). Two buttons on purpose: a
// TEST that goes only to whoever is signed in, and the real send, which asks first.

type Preview = {
  templateName: string;
  subject: string;
  html: string;
  to: string;
  cc: string[];
  senders: string[];
  testTo: string | null;
};

export type InviteEmailSent = { at: string; by: string | null; via?: "front" | "gmail"; from?: string };

export function InviteEmailDialog({
  invite,
  onClose,
  onSent
}: {
  invite: { id: string; email: string; name: string | null };
  onClose: () => void;
  /** A real send landed and was recorded. Not called for a test. */
  onSent: (record: InviteEmailSent) => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [from, setFrom] = useState<string>("");
  const [body, setBody] = useState<string | null>(null);
  const [sending, setSending] = useState<"test" | "send" | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [testedTo, setTestedTo] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/invites/email?inviteId=${encodeURIComponent(invite.id)}`)
      .then(async (r) => {
        const d = (await r.json()) as Preview & { message?: string };
        if (!r.ok) throw new Error(d.message ?? "Couldn't load the template.");
        return d;
      })
      .then((d) => {
        if (cancelled) return;
        setPreview(d);
        setFrom(d.senders[0] ?? "");
      })
      .catch((e: unknown) => !cancelled && setLoadError(e instanceof Error ? e.message : "Couldn't load the template."));
    return () => {
      cancelled = true;
    };
  }, [invite.id]);

  async function send(mode: "test" | "send") {
    if (!preview) return;
    if (
      mode === "send" &&
      !confirm(
        `Send "${preview.subject}" to ${preview.to} from ${from}, cc ${preview.cc.join(", ")}?\n\nIt goes out straight away and can't be taken back.`
      )
    ) {
      return;
    }
    setSending(mode);
    setResult(null);
    try {
      const res = await fetch("/api/admin/invites/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteId: invite.id, mode, from, body })
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        to?: string[];
        notes?: string[];
        recorded?: InviteEmailSent | null;
      };
      if (!res.ok) throw new Error(data.message ?? "Send failed.");
      const notes = data.notes?.length ? ` ${data.notes.join(" ")}` : "";
      if (mode === "test") {
        setTestedTo(data.to?.[0] ?? preview.testTo);
        setResult({ ok: true, text: `Test sent to ${data.to?.join(", ")} from ${from}. Check your inbox, then send it for real when it looks right.${notes}` });
      } else {
        setResult({ ok: true, text: `Sent to ${data.to?.join(", ")} from ${from}, cc ${preview.cc.join(", ")}.${notes}` });
        if (data.recorded) onSent(data.recorded);
      }
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "Send failed." });
    } finally {
      setSending(null);
    }
  }

  const who = invite.name ? `${invite.name} (${invite.email})` : invite.email;

  return (
    <Modal open onClose={onClose} busy={sending !== null} maxWidth="max-w-2xl" title="Email invite">
      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-gold">Email invite</p>
      <h2 className="text-lg font-semibold text-brand-lea dark:text-slate-100">{who}</h2>

      {loadError ? (
        <p className="mt-3 rounded border border-red-300 bg-red-50 p-2.5 text-[12.5px] text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
          {loadError}
        </p>
      ) : !preview ? (
        <p className="mt-3 text-sm text-brand-grey dark:text-slate-400">Loading the template from Front…</p>
      ) : (
        <>
          <dl className="mt-3 space-y-1.5 text-[12.5px]">
            <div className="flex flex-wrap items-center gap-2">
              <dt className="w-16 shrink-0 text-[10px] font-bold uppercase tracking-wide text-brand-grey dark:text-slate-400">From</dt>
              <dd>
                <select
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  disabled={sending !== null}
                  className="rounded border border-brand-lea/20 bg-white px-2 py-1 text-[12.5px] text-brand-lea dark:border-white/10 dark:bg-[#0f2033] dark:text-slate-100"
                >
                  {preview.senders.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
            <div className="flex flex-wrap gap-2">
              <dt className="w-16 shrink-0 text-[10px] font-bold uppercase tracking-wide text-brand-grey dark:text-slate-400">To</dt>
              <dd className="min-w-0 break-words text-brand-black dark:text-slate-200">{preview.to}</dd>
            </div>
            <div className="flex flex-wrap gap-2">
              <dt className="w-16 shrink-0 text-[10px] font-bold uppercase tracking-wide text-brand-grey dark:text-slate-400">Cc</dt>
              <dd className="min-w-0 break-words text-brand-black dark:text-slate-200">{preview.cc.join(", ")}</dd>
            </div>
            <div className="flex flex-wrap gap-2">
              <dt className="w-16 shrink-0 text-[10px] font-bold uppercase tracking-wide text-brand-grey dark:text-slate-400">Subject</dt>
              <dd className="min-w-0 break-words font-medium text-brand-black dark:text-slate-200">{preview.subject}</dd>
            </div>
          </dl>

          <p className="mt-3 text-xs text-brand-grey dark:text-slate-400">
            The Front template &ldquo;{preview.templateName}&rdquo;, fetched just now, with their first name in the greeting
            and their address on the sign-in link. Change the wording below for this send if you need to &mdash; the
            template in Front stays as it is.
          </p>
          <div className="mt-2">
            <EmailBodyEditor greeting="" template={preview.html} edited={body} onChange={setBody} disabled={sending !== null} />
          </div>

          {result ? (
            <p
              className={`mt-3 rounded border p-2.5 text-[12.5px] ${
                result.ok
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "border-red-300 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300"
              }`}
            >
              {result.text}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-[11px] text-brand-grey dark:text-slate-400">
              {preview.testTo
                ? `A test goes only to ${preview.testTo}, with no cc.`
                : "Tests need a signed-in address, so they only work on the live site."}
            </span>
            <Button variant="secondary" onClick={onClose} disabled={sending !== null}>
              Close
            </Button>
            <Button variant={testedTo ? "secondary" : undefined} onClick={() => void send("test")} disabled={sending !== null || !preview.testTo}>
              {sending === "test" ? "Sending test…" : testedTo ? "Send another test" : "Send a test to me"}
            </Button>
            <Button variant={testedTo ? undefined : "secondary"} onClick={() => void send("send")} disabled={sending !== null}>
              {sending === "send" ? "Sending…" : `Send to ${invite.name?.split(/\s+/)[0] ?? invite.email}`}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
