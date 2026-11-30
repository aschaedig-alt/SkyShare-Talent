import { listTemplates, fetchTemplate } from "./templates";
import { getChannelId } from "./config";

// "Email invite" on Settings > Team members > Waiting for first sign-in.
//
// The body is the Front template HR wrote for it, "SkyShare Journey Access"
// (Nov 30 2026), fetched fresh on every preview and send, so wording changes in
// Front need no deploy. The dialog lets the sender change the body for that one
// send (the standing editable-body rule); the template in Front is never touched.
//
// WHY A SHARED INBOX AND NOT aschaedig@. He first asked for the email to come from
// Aimee's own address with hro@ copied. The app's Front token can only send from
// the shared channels (hr@, recruiting@, hrotasks@, pilotapp@), so the sender picks
// one of those per send, hr@ first because the template itself tells people to
// write to hr@. A TEST goes only to the signed-in admin, with no cc, so they can
// see exactly what the person will get before anybody else is emailed.

export const JOURNEY_ACCESS_TEMPLATE_NAME = "SkyShare Journey Access";

/** Shared Front inboxes this email may go from. First is the default. */
export const JOURNEY_ACCESS_SENDERS = ["hr@skyshare.com", "recruiting@skyshare.com", "hrotasks@skyshare.com"] as const;
export type JourneyAccessSender = (typeof JOURNEY_ACCESS_SENDERS)[number];

/** Copied on a real send (not on a test). His call, Nov 30 2026. */
export const JOURNEY_ACCESS_CC = ["hro@skyshare.com"];

export function isJourneyAccessSender(value: unknown): value is JourneyAccessSender {
  return typeof value === "string" && (JOURNEY_ACCESS_SENDERS as readonly string[]).includes(value);
}

/** The sign-in link as written in the template. The send adds ?email= so the page pre-fills it. */
const LOGIN_URL_RE = /https:\/\/skyshare-journey\.vercel\.app\/login(?![?\w])/g;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * The template, filled in for one person: the literal "First Name" in its greeting
 * becomes their first name, and the sign-in link carries their address. Done on
 * the FETCHED template, before the dialog shows it, so what is previewed is what is
 * sent.
 */
export async function buildJourneyAccessEmail(person: { name: string | null; email: string }): Promise<{
  templateId: string;
  templateName: string;
  subject: string;
  html: string;
}> {
  const all = await listTemplates();
  const found = all.find((t) => t.name.trim().toLowerCase() === JOURNEY_ACCESS_TEMPLATE_NAME.toLowerCase());
  if (!found) {
    throw new Error(
      `There is no Front template named "${JOURNEY_ACCESS_TEMPLATE_NAME}". It may have been renamed - the name has to match exactly.`
    );
  }
  const t = await fetchTemplate(found.id, JOURNEY_ACCESS_TEMPLATE_NAME);
  const first = person.name?.trim().split(/\s+/)[0] || null;
  const html = t.body
    .replace(/First Name/g, first ? escapeHtml(first) : "there")
    .replace(LOGIN_URL_RE, (url) => `${url}?email=${encodeURIComponent(person.email)}`);
  return { templateId: t.id, templateName: t.name, subject: t.subject || "Welcome to SkyShare Journey", html };
}

export async function journeyAccessChannelId(sender: JourneyAccessSender): Promise<string> {
  return getChannelId(sender);
}
