"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Mail } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { R } from "@/components/reports/report-ui";
import { TemplateSaveChoice, useAppTemplate } from "@/components/shared/TemplateSaveChoice";
import type { SaveChoice } from "@/lib/email-templates/shared";

// The receipt email for one order (lib/party-store/receipt-email.ts). It shows the
// email exactly as the server would send it, with the note editable for this send
// only; nothing goes until somebody presses Send. On a machine that is not the
// live site the send guard redirects it to the test inbox, and the dialog says so.

type Preview = {
  to: string | null;
  from: string;
  firstName: string;
  subject: string;
  defaultNote: string;
  html: string;
  template: string;
  noteMarker: string;
  guardMode: "production" | "internal" | "redirected" | "blocked";
  testInbox: string | null;
  canSend: boolean;
  reason?: string;
};

/** Mirrors receiptNoteHtml on the server: escaped, line breaks kept. */
function noteHtml(note: string) {
  return note
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\r?\n/g, "<br>");
}

/** The reverse, for the textarea: a saved note is stored as note HTML. */
function noteText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function ReceiptEmailDialog({
  orderId,
  onClose,
  onSent
}: {
  orderId: string | null;
  onClose: () => void;
  onSent?: (message: string) => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // null = not typed in: the note shows the saved default (or the built-in) once ready.
  const [typedNote, setTypedNote] = useState<string | null>(null);
  const [choice, setChoice] = useState<SaveChoice>("once");
  const [saveError, setSaveError] = useState<string | null>(null);
  // The app writes this note, so it can be saved as the default (his rule, Dec 1 2026).
  // Stored as note HTML with {{firstName}}; the subject is fixed, so it has none.
  const vars = useMemo(() => ({ firstName: preview?.firstName ?? "" }), [preview?.firstName]);
  const saved = useAppTemplate("party-receipt-note", vars, { subject: null, bodyHtml: preview ? noteHtml(preview.defaultNote) : "" });
  const note = typedNote ?? noteText(saved.bodyHtml);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [frameHeight, setFrameHeight] = useState(480);

  useEffect(() => {
    setPreview(null);
    setLoadError(null);
    setTypedNote(null);
    setChoice("once");
    setSaveError(null);
    setResult(null);
    if (!orderId) return;
    let live = true;
    fetch(`/api/events/store/orders/${encodeURIComponent(orderId)}/receipt`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!live) return;
        if (!res.ok) setLoadError(typeof data.message === "string" ? data.message : "Could not load the receipt.");
        else setPreview(data as Preview);
      })
      .catch(() => live && setLoadError("Could not load the receipt."));
    return () => {
      live = false;
    };
  }, [orderId]);

  const html = useMemo(() => {
    if (!preview) return "";
    // An empty note sends the default, as the server does.
    const body = preview.template.replace(preview.noteMarker, note.trim() ? noteHtml(note) : saved.bodyHtml);
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#ffffff;">${body}</body></html>`;
  }, [preview, note, saved.bodyHtml]);

  // Grow the frame to the email's height, so the dialog's overlay is the only scroll.
  const fit = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (doc?.body) setFrameHeight(Math.max(200, doc.documentElement.scrollHeight));
  }, []);

  const close = () => {
    if (!sending) onClose();
  };

  const send = async () => {
    if (!orderId || !preview || !preview.canSend || !saved.ready) return;
    setSaveError(null);
    setSending(true);
    if (choice === "default") {
      // Save first; if the default does not save, nothing is sent.
      try {
        await saved.saveDefault(null, note.trim() ? noteHtml(note) : saved.bodyHtml);
      } catch (e) {
        setSaveError(`Not sent: the default did not save (${(e as Error).message}).`);
        setSending(false);
        return;
      }
    }
    try {
      const res = await fetch(`/api/events/store/orders/${encodeURIComponent(orderId)}/receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, note })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const text =
          data.mode === "redirected"
            ? `Sent to the test inbox (${preview.testInbox ?? "test inbox"}), not to ${preview.firstName}.`
            : `Sent to ${preview.firstName} at ${preview.to}.`;
        setResult({ ok: true, text });
        onSent?.(text);
      } else {
        setResult({ ok: false, text: `Not sent: ${typeof data.error === "string" ? data.error : typeof data.message === "string" ? data.message : "the send failed."}` });
      }
    } catch {
      setResult({ ok: false, text: "Not sent: the request did not go through." });
    } finally {
      setSending(false);
    }
  };

  if (!orderId) return null;
  const name = preview?.firstName ?? "them";

  return (
    <Modal open onClose={close} busy={sending} maxWidth="max-w-2xl" title={`Email ${name} the receipt`}>
      <p className={R.eyebrowPlain}>Receipt email</p>
      <h2 className={clsx(R.title, "pr-8")}>Email {name} the receipt</h2>

      {loadError ? <p className={R.note}>{loadError}</p> : null}
      {!preview && !loadError ? <p className={R.lede}>Loading the receipt…</p> : null}

      {preview ? (
        <>
          <p className={clsx(R.lede, "break-words")}>
            To <span className={R.strong}>{preview.to ?? "no SkyShare address on file"}</span> from {preview.from} · Subject:{" "}
            {preview.subject}
          </p>

          {preview.guardMode === "redirected" ? (
            <p className={R.note}>
              This machine sends to the test inbox ({preview.testInbox}), not to {preview.firstName}.
            </p>
          ) : preview.guardMode === "production" ? (
            <p className={R.footnote}>This goes to {preview.firstName}&apos;s real SkyShare inbox.</p>
          ) : null}
          {preview.reason ? <p className={clsx(R.note, "text-amber-800 dark:text-amber-300")}>{preview.reason}</p> : null}

          <label className="mt-3 grid gap-1">
            <span className={R.labelPlain}>Your note</span>
            <textarea
              value={saved.ready ? note : ""}
              placeholder={saved.ready ? undefined : "Loading the note…"}
              onChange={(e) => setTypedNote(e.target.value)}
              rows={3}
              maxLength={2000}
              disabled={Boolean(result?.ok) || !saved.ready}
              className={clsx(R.input, "text-sm font-normal")}
            />
          </label>
          {!result?.ok ? (
            <TemplateSaveChoice template={saved} choice={choice} onChoice={setChoice} hint="The first name is filled in for each person." />
          ) : null}
          {saveError ? <p className={clsx(R.note, "text-red-700 dark:text-red-300")}>{saveError}</p> : null}

          <p className={clsx(R.labelPlain, "mt-4")}>The email as it lands</p>
          <iframe
            ref={frameRef}
            title="Receipt email preview"
            sandbox="allow-same-origin"
            srcDoc={html}
            onLoad={fit}
            scrolling="no"
            style={{ height: frameHeight }}
            className="mt-1 block w-full rounded border border-brand-lea/15 bg-white dark:border-white/10"
          />

          {result ? (
            <p className={clsx(R.note, result.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300")}>{result.text}</p>
          ) : null}
        </>
      ) : null}

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={close} disabled={sending}>
          {result?.ok ? "Close" : "Cancel"}
        </Button>
        {preview && !result?.ok ? (
          <Button variant="gold" onClick={send} disabled={!preview.canSend || sending || !saved.ready}>
            <Mail className="h-4 w-4" /> {sending ? "Sending…" : `Send to ${preview.firstName}`}
          </Button>
        ) : null}
      </div>
    </Modal>
  );
}
