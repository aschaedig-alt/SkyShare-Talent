"use client";

import { useCallback, useEffect, useState } from "react";
import { clsx } from "clsx";
import {
  fillTemplate,
  tokenizeTemplate,
  type AppTemplateId,
  type SaveChoice,
  type TemplateState,
  type TemplateVars
} from "@/lib/email-templates/shared";

// "Just this once" or "Save as the new default" for every email the APP writes (his
// rule, Dec 1 2026; store and rules in lib/email-templates). A dialog:
//   1. const t = useAppTemplate(id, vars, { subject, bodyHtml })  - the built-in text
//   2. start its subject/body from t.subject / t.bodyHtml once t.ready
//   3. render <TemplateSaveChoice template={t} choice={choice} onChoice={setChoice} />
//   4. on Send: if (choice === "default") await t.saveDefault(subject, body)
// Front-template emails do NOT use this - their wording lives in Front.

const WHEN = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", year: "numeric" });

export type AppTemplate = {
  ready: boolean;
  /** The subject and body to start from: the saved default filled in for this send, or the built-in. */
  subject: string;
  bodyHtml: string;
  state: TemplateState;
  error: string | null;
  saveDefault: (subject: string | null, bodyHtml: string) => Promise<void>;
  undo: () => Promise<void>;
  reset: () => Promise<void>;
};

export function useAppTemplate(id: AppTemplateId, vars: TemplateVars, builtIn: { subject: string | null; bodyHtml: string }): AppTemplate {
  const [state, setState] = useState<TemplateState>({ saved: null, canUndo: false });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const varsKey = JSON.stringify(vars);

  useEffect(() => {
    let live = true;
    fetch(`/api/email-templates/${id}`, { cache: "no-store" })
      .then(async (r) => (r.ok ? ((await r.json()) as TemplateState) : { saved: null, canUndo: false }))
      .then((s) => live && setState(s))
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [id]);

  const call = useCallback(
    async (method: string, body?: unknown) => {
      setError(null);
      const res = await fetch(`/api/email-templates/${id}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as TemplateState & { message?: string };
      if (!res.ok) {
        const msg = data.message ?? "The default did not save.";
        setError(msg);
        throw new Error(msg);
      }
      setState({ saved: data.saved, canUndo: data.canUndo });
    },
    [id]
  );

  const v = JSON.parse(varsKey) as TemplateVars;
  const saved = state.saved;
  return {
    ready,
    subject: saved?.subject ? fillTemplate(saved.subject, v) : builtIn.subject ?? "",
    bodyHtml: saved ? fillTemplate(saved.bodyHtml, v, true) : builtIn.bodyHtml,
    state,
    error,
    saveDefault: (subject, bodyHtml) => call("PUT", { subject: subject === null ? null : tokenizeTemplate(subject, v), bodyHtml: tokenizeTemplate(bodyHtml, v, true) }),
    undo: () => call("POST", { action: "undo" }),
    reset: () => call("DELETE")
  };
}

/**
 * The choice under the email: send it as written just this once, or also save it as
 * the default the next send starts from. Shows which default is in use, with Undo
 * (the previous default) and Use the original (the app's built-in text).
 */
export function TemplateSaveChoice({
  template,
  choice,
  onChoice,
  hint
}: {
  template: AppTemplate;
  choice: SaveChoice;
  onChoice: (c: SaveChoice) => void;
  /** e.g. "Names are filled in for each person." */
  hint?: string;
}) {
  const [busy, setBusy] = useState(false);
  const saved = template.state.saved;
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      // the hook shows the message
    } finally {
      setBusy(false);
    }
  };
  const option = (value: SaveChoice, label: string) => (
    <label className={clsx("flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-xs font-semibold transition", choice === value ? "border-brand-lea bg-brand-lea text-white ring-1 ring-brand-gold dark:border-brand-gold" : "border-brand-lea/15 text-brand-lea hover:shadow-glow dark:border-white/10 dark:text-slate-100")}>
      <input type="radio" className="sr-only" checked={choice === value} onChange={() => onChoice(value)} />
      {label}
    </label>
  );
  return (
    <div className="mt-3 rounded border border-brand-lea/10 bg-brand-cloudDancer/40 p-2.5 text-left dark:border-white/10 dark:bg-white/5">
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Save this wording?">
        {option("once", "Just this once")}
        {option("default", "Save as the new default")}
      </div>
      <p className="mt-1.5 text-xs text-brand-grey dark:text-slate-400">
        {saved ? `Starting from the default saved ${WHEN.format(new Date(saved.savedAt))}${saved.savedBy ? ` by ${saved.savedBy}` : ""}.` : "Starting from the app's original wording."}
        {choice === "default" ? " Sending saves what you see as the default for next time." : " Your changes go out on this email only."}
        {hint ? ` ${hint}` : ""}
      </p>
      {saved ? (
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          {template.state.canUndo ? (
            <button type="button" disabled={busy} className="font-semibold text-brand-eden hover:underline disabled:opacity-50 dark:text-brand-sweet" onClick={() => void act(template.undo)}>
              Undo the last save
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            className="font-semibold text-brand-grey hover:text-brand-lea hover:underline disabled:opacity-50 dark:text-slate-400"
            onClick={() => window.confirm("Go back to the app's original wording as the default?") && void act(template.reset)}
          >
            Use the original as the default
          </button>
        </div>
      ) : null}
      {template.error ? <p className="mt-1 text-xs text-red-700 dark:text-red-300">{template.error}</p> : null}
    </div>
  );
}
