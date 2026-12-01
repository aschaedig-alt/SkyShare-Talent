// APP EMAIL TEMPLATES - client-safe half (Dec 1 2026).
//
// His rule: any email the APP writes (not one fetched from a Front template - those
// live in Front and HR edits them there) can be edited before it goes, and then either
// sent "Just this once" or "Saved as the new default" so the next send starts from it.
// One store for all of them (lib/email-templates/server.ts), one control
// (components/shared/TemplateSaveChoice.tsx), one hook (useAppTemplate).
//
// Per-send details (a person's name, a check-in day, the event's date) are kept out of
// a saved template as {{tokens}}: when a default is saved, each current value in the
// text is swapped for its token, and when the template is used each token is swapped
// back for that send's value. So "Hi Abbi" saves as "Hi {{firstName}}".

import type { Permission } from "@/lib/auth/roles";

export type AppTemplateId =
  | "party-rsvp-reminder"
  | "party-store-credit"
  | "party-receipt-note"
  | "checkin-rating-request"
  | "checkin-rating-request-bulk"
  | "orientation-summary";

/** Who may change a template's default: the same people who can send that email. */
export const TEMPLATE_PERMISSION: Record<AppTemplateId, Permission> = {
  "party-rsvp-reminder": "events:write",
  "party-store-credit": "events:write",
  "party-receipt-note": "events:write",
  "checkin-rating-request": "candidates:write",
  "checkin-rating-request-bulk": "candidates:write",
  "orientation-summary": "candidates:write"
};

export const TEMPLATE_LABEL: Record<AppTemplateId, string> = {
  "party-rsvp-reminder": "Party RSVP reminder",
  "party-store-credit": "Party store credit email",
  "party-receipt-note": "Party receipt note",
  "checkin-rating-request": "Check-in rating request",
  "checkin-rating-request-bulk": "Check-in rating request (several people)",
  "orientation-summary": "Orientation summary"
};

export const isAppTemplateId = (v: unknown): v is AppTemplateId => typeof v === "string" && v in TEMPLATE_PERMISSION;

/** A saved default. bodyHtml and subject may hold {{tokens}}. */
export type SavedTemplate = {
  subject: string | null;
  bodyHtml: string;
  savedAt: string;
  savedBy: string | null;
};

export type TemplateState = { saved: SavedTemplate | null; canUndo: boolean };

/** Per-send values, e.g. { firstName: "Abbi" }. Empty values are ignored. */
export type TemplateVars = Record<string, string | number | null | undefined>;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** {{token}} -> this send's value. Unknown tokens are left as they are. */
export function fillTemplate(text: string, vars: TemplateVars, html = false): string {
  return text.replace(/\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g, (whole, key: string) => {
    const v = vars[key];
    if (v === null || v === undefined || v === "") return whole;
    return html ? escapeHtml(String(v)) : String(v);
  });
}

/**
 * This send's values -> {{tokens}}, longest value first so "Abbi Kinder" wins over
 * "Abbi". Values shorter than 3 characters (a day number like 90 is fine; "a" is not)
 * are only swapped as whole words, so they cannot eat the middle of other words.
 */
export function tokenizeTemplate(text: string, vars: TemplateVars, html = false): string {
  const entries = Object.entries(vars)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
    .map(([k, v]) => [k, html ? escapeHtml(String(v)) : String(v)] as const)
    .sort((a, b) => b[1].length - a[1].length);
  let out = text;
  for (const [key, value] of entries) {
    // In HTML an apostrophe may arrive as ' or an entity (O'Brien, O&#39;Brien, O&rsquo;Brien).
    const spellings = html && value.includes("'") ? [value, ...["&#39;", "&#x27;", "&apos;", "&rsquo;", "’"].map((e) => value.split("'").join(e))] : [value];
    for (const spelled of spellings) {
      const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(spelled)}(?![A-Za-z0-9])`, "g");
      out = out.replace(re, `{{${key}}}`);
    }
  }
  return out;
}

export type SaveChoice = "once" | "default";
