// The no-login check-in rating link - the client-safe half (no Prisma, no Node).
// Sent at the 90-day, 6-month and 12-month check-ins (his call, Nov 13 2026), with
// the same wording each time apart from the period (RATED_CHECKINS).
//
// Aimee's feedback cmwcq16o7 (Nov 11 2026), on Post-onboard's 90-day rating: "i
// need to be able to send this to a hiring manager so they can complete it
// easily. if they dont have a login to my app yet ... them not exactly need to
// log in to see it just to rate it. they dont need to be able to view ratings
// from this section ... i want to be able to see the status of their review from
// this post onboard tab and have the option to resend if needed. if the employee
// leaves before the review is sent or completed we need to be able to account
// for that as well."
//
// So HR sends the manager a tokenized link (/rate/<token>) that opens ONE form for
// ONE employee, accepts ONE submission, expires, and can be revoked. The server
// half (storage, token checks, the send) is lib/onboarding/checkin-rating-request.ts.

import { RATED_CHECKINS, ratedCheckin } from "@/lib/onboarding/checkin-rating";

/** The check-in a request is for, falling back to the 90-day for anything unknown. */
function checkinFor(dayMark: number) {
  return ratedCheckin(dayMark) ?? RATED_CHECKINS[0];
}

/** How long a link works after it was last sent. A resend restarts the clock. */
export const RATING_LINK_DAYS = 30;

/** Where the public form lives. AppShell renders this prefix bare (no sidebar). */
export const RATING_LINK_PATH = "/rate";

export type RatingRequestState =
  /** Sent, not answered, still inside its window. */
  | "PENDING"
  /** The manager submitted the form. */
  | "COMPLETED"
  /** Sent, never answered, past its window. Resend revives it. */
  | "EXPIRED"
  /** Revoked - by HR, or automatically because the employee left. */
  | "CANCELLED"
  /** Never answered by link, but a rating was entered in the app meanwhile. */
  | "RATED_IN_APP";

export type RatingCancelReason = "LEFT" | "MANUAL";

export type RatingRequestSend = {
  at: string;
  to: string;
  toName: string | null;
  by: string | null;
  /** The send guard's mode, so a redirected test send is never mistaken for a real one. */
  mode: string;
  /** True when this send issued a fresh token (the old link stopped working). */
  newLink: boolean;
  edited: boolean;
  conversationId?: string;
};

/** What the Post-onboard tab sees. Never carries the token. */
export type RatingRequestView = {
  hireId: string;
  /** 90, 180 or 365 - which check-in the request is for. */
  dayMark: number;
  hireName: string;
  state: RatingRequestState;
  to: string;
  toName: string | null;
  firstSentAt: string;
  lastSentAt: string;
  expiresAt: string;
  sends: RatingRequestSend[];
  completedAt: string | null;
  /** The name the manager typed on the form. */
  completedByName: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: RatingCancelReason | null;
  /** Plain words for why, e.g. "Marked terminated" - shown on the tab. */
  cancelDetail: string | null;
  /** HR dismissed the "employee left" notice. */
  acknowledgedAt: string | null;
  /** True for a second supervisor's link, sent beside the main one (Nov 25 2026). */
  extra: boolean;
  /**
   * The OTHER supervisors' links for the same person and check-in. Set only on the
   * main view the Post-onboard tab keys by person + check-in; empty for one link.
   */
  others: RatingRequestView[];
};

/** Every link in a person's check-in: the main one first, then the others. */
export function groupMembers(v: RatingRequestView): RatingRequestView[] {
  return [v, ...(v.others ?? [])];
}

/**
 * Where a two-supervisor check-in stands: how many links are live (not cancelled)
 * and how many of those are answered. Null when there is only one link, so the
 * one-link cells read exactly as before.
 */
export function groupProgress(v: RatingRequestView): { answered: number; total: number } | null {
  const live = groupMembers(v).filter((m) => m.state !== "CANCELLED");
  if (live.length < 2) return null;
  return { answered: live.filter((m) => m.state === "COMPLETED").length, total: live.length };
}

/**
 * Who a bulk send goes to (Aimee, Nov 25 2026: she had sent links to Britt and
 * wanted them all to go to Jared, the second supervisor, instead - and a review
 * can go to two supervisors at once). "both" = each gets their own link and the
 * two ratings are averaged.
 */
export type RatingRecipientMode = "supervisor" | "supervisor2" | "both" | "other";

/** One supervisor the dialog can offer as the recipient. */
export type RatingRecipientOption = { name: string | null; email: string; source: "supervisor" | "supervisor2" };

export const RATING_STATE_LABEL: Record<RatingRequestState, string> = {
  PENDING: "Sent",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
  RATED_IN_APP: "Rated in the app"
};

/** The words the tab shows under a request, e.g. "Sent Nov 11 to Ryan Morgan". */
export function cancelReasonText(v: Pick<RatingRequestView, "cancelReason" | "cancelDetail" | "cancelledBy">): string {
  if (v.cancelReason === "LEFT") return `Employee left${v.cancelDetail ? ` (${v.cancelDetail.toLowerCase()})` : ""} - the link no longer works`;
  return `Cancelled${v.cancelledBy ? ` by ${v.cancelledBy}` : ""} - the link no longer works`;
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export function escHtml(value: string): string {
  return value.replace(/[&<>"]/g, (c) => ESC[c]);
}

// The same Verdana/9pt wrapper every hand-built send in lib/front uses, so this
// email looks like the others in the manager's inbox.
function para(inner: string): string {
  return `<div style="line-height: 1.5;" dir="ltr"><span style="font-family: Verdana, sans-serif;"><span style="background-color: transparent; font-size: 9pt;">${inner}</span></span></div>`;
}
const GAP = "<div><br /></div>";

export function ratingGreetingHtml(recipientName: string | null): string {
  const first = (recipientName ?? "").trim().split(/\s+/)[0] || "there";
  return para(`Hi ${escHtml(first)},`) + GAP;
}

export function defaultRatingSubject(employeeName: string, dayMark: number): string {
  return `${checkinFor(dayMark).title}: ${employeeName}`;
}

/** The editable part. The app writes it (there is no Front template for this email). */
export function defaultRatingBodyHtml(employeeName: string, dayMark: number): string {
  const name = escHtml(employeeName);
  const c = checkinFor(dayMark);
  return (
    para(
      `${name} ${c.anytime ? `has been with SkyShare for ${c.at}` : `has reached ${c.dayMark === 365 ? "their first year" : c.at} with SkyShare`}. Could you take a couple of minutes to rate them on our four core values, tell us how well they have learned their role, and whether you would hire them again?`
    ) +
    GAP +
    para("You don't need a login - just open the link below. Your answers go to HR.") +
    GAP +
    para("Thank you,<br />SkyShare HR")
  );
}

// SAVED DEFAULTS (his rule, Dec 1 2026; lib/email-templates): HR can save an edited
// subject and body as the default the next send starts from. One saved wording serves
// every check-in, so everything per send - the person, the period, the count - is a
// {{token}}. The link and the greeting are outside the editable body, so neither is
// ever saved into a default. A one-person bulk email IS the single email, so it uses
// the single template ("checkin-rating-request") on both sides.

/** The words the default body uses for how long they have been here. */
function reachedWords(dayMark: number): string {
  const c = checkinFor(dayMark);
  return !c.anytime && c.dayMark === 365 ? "their first year" : c.at;
}

/** {{tokens}} for the one-person email (template "checkin-rating-request"). */
export function ratingTemplateVars(employeeName: string, dayMark: number): Record<string, string | number> {
  const c = checkinFor(dayMark);
  return { employeeName, checkinTitle: c.title, reached: reachedWords(dayMark), dayMark };
}

/** {{tokens}} for the several-people email (template "checkin-rating-request-bulk"). */
export function bulkRatingTemplateVars(names: string[], dayMark: number): Record<string, string | number> {
  const c = checkinFor(dayMark);
  // checkinTitles ("3-month check-ins", the subject) is listed so it is tokenized whole,
  // before "3-month check-in" could not match inside it and the count ate its "3".
  return { names: names.join(", "), count: names.length, checkinTitle: c.title, checkinTitles: `${c.title}s`, reached: reachedWords(dayMark), dayMark };
}

/** True while text still holds a {{token}} nothing filled in - never send that. */
export function hasUnfilledToken(text: string): boolean {
  return /\{\{\s*[A-Za-z][A-Za-z0-9]*\s*\}\}/.test(text);
}

/**
 * The link block, appended UNDER the body and never part of the edit box: a
 * rewritten body can never drop or stale the link, and a resend with a new token
 * always carries the new one.
 */
export function ratingLinkBlockHtml(url: string, employeeName: string, expiresAt: string, dayMark: number): string {
  const c = checkinFor(dayMark);
  const until = new Date(expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Denver" });
  return (
    GAP +
    para(`<a href="${escHtml(url)}"><b>Rate ${escHtml(employeeName)}: ${escHtml(c.title)}</b></a>`) +
    para(`<span style="color: #6b7280;">This link is just for this one rating and works until ${escHtml(until)}.</span>`)
  );
}

/**
 * One email to one manager with a link per person (his ask, Nov 14 2026: send the
 * manager check-in in bulk when several go to the same manager). Same wrapper and
 * tone as the single send; the body is still editable per send.
 */
export function defaultBulkRatingSubject(names: string[], dayMark: number): string {
  if (names.length === 1) return defaultRatingSubject(names[0], dayMark);
  return `${checkinFor(dayMark).title}s: ${names.length} people to rate`;
}

export function defaultBulkRatingBodyHtml(names: string[], dayMark: number): string {
  if (names.length === 1) return defaultRatingBodyHtml(names[0], dayMark);
  const count = names.length;
  const c = checkinFor(dayMark);
  return (
    para(
      `${count} of your team have reached ${c.dayMark === 365 ? "their first year" : c.at} with SkyShare. Could you take a couple of minutes for each of them to rate them on our four core values, tell us how well they have learned their role, and whether you would hire them again?`
    ) +
    GAP +
    para("There is one link per person below. You don't need a login, and your answers go to HR.") +
    GAP +
    para("Thank you,<br />SkyShare HR")
  );
}

/** The links, one per person, under the body - never inside the edit box. */
export function ratingLinksBlockHtml(entries: Array<{ url: string; employeeName: string }>, expiresAt: string, dayMark: number): string {
  const c = checkinFor(dayMark);
  const until = new Date(expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Denver" });
  return (
    GAP +
    entries.map((e) => para(`<a href="${escHtml(e.url)}"><b>Rate ${escHtml(e.employeeName)}: ${escHtml(c.title)}</b></a>`)).join("") +
    para(`<span style="color: #6b7280;">Each link is just for that one person's rating and works until ${escHtml(until)}.</span>`)
  );
}

/** A plain, permissive address check - the guard and Front do the real work. */
export function looksLikeEmail(v: string): boolean {
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v.trim());
}
