import "server-only";
import { prisma } from "@/lib/prisma";
import { escapeHtml } from "@/lib/formatting/rich-text";
import { getSavedTemplate } from "@/lib/email-templates/server";
import { fillTemplate } from "@/lib/email-templates/shared";
import { getOrientationChannelId, ORIENTATION_CHANNEL_ADDRESS } from "@/lib/front/config";
import { sendEmail } from "@/lib/front/messages";
import { guardDecision, type GuardMode } from "@/lib/front/send-guard";
import { cleanEditedBody } from "@/lib/front/sanitize-body";
import { StoreError } from "@/lib/party-store/server";
import { formatCents } from "@/lib/party-store/shared";

// ---------------------------------------------------------------------------
// The receipt email: "here's what you picked out at the Holiday shop".
//
// NOTHING SENDS ON ITS OWN. A receipt goes only when somebody opens the Receipt
// dialog on an order, reads the preview and presses Send. One order, one email,
// to the account holder's SkyShare address (NewHire.ssEmail) and nobody else.
//
// Shape, top to bottom (the design agreed Nov 30 2026 in the front-desk samples):
//   navy header   "SkyShare · <event>" in gold, "Merry Christmas, <first>!" in white
//   gold rule
//   note          editable (plain text, escaped); "Just this once" or saved as the
//                 new default (app email template "party-receipt-note")
//   Yours tonight (green dot)                what came out of the box
//   We're ordering these for you (amber)     the toOrder part of each line
//   totals        from store credit, and credit left
//   footer        receipt number, "reply and HR will help"
// Sentence case throughout - no all-caps words (his rule for the party store).
// Table-based with inline styles only, because email clients drop classes.
//
// It goes through lib/front/messages.ts sendEmail from the same hrotasks@ channel
// as the store-credit email (lib/party-store/email.ts), so the send guard applies:
// outside production it is redirected to FRONT_TEST_INBOX, or refused if that is
// unset. Every attempt is recorded in PartyStoreEmail, success or failure.
// ---------------------------------------------------------------------------

const NAVY = "#0d2c43";
const GOLD = "#eaaa00";
const CLOUD = "#f0eee9";
const GREY = "#63666a";
const GREEN = "#10b981";
const AMBER = "#f59e0b";
const FONT = "font-family:Arial,Helvetica,sans-serif;";

/** Where the note goes in the template. An HTML comment cannot appear in any
 *  escaped value, so substituting it can never touch somebody's item name. */
export const RECEIPT_NOTE_MARKER = "<!--receipt-note-->";

export function receiptSubject() {
  return "Your Holiday shop receipt";
}

export function defaultReceiptNote(firstName: string) {
  return `Thanks for celebrating with us, ${firstName}! Here's everything you picked out at the Holiday shop.`;
}

/** A typed note as email HTML: escaped, line breaks kept. */
export function receiptNoteHtml(note: string) {
  return escapeHtml(note.trim()).replace(/\r?\n/g, "<br>");
}

/**
 * The default note as email HTML for this person: the saved default (app email
 * template "party-receipt-note", stored as note HTML with {{firstName}}) filled in,
 * else the built-in. So a saved default is the default even when nobody types.
 */
async function defaultNoteHtmlFor(firstName: string) {
  const saved = await getSavedTemplate("party-receipt-note");
  if (saved?.bodyHtml.trim()) return fillTemplate(saved.bodyHtml, { firstName }, true);
  return receiptNoteHtml(defaultReceiptNote(firstName));
}

function firstNameOf(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

type ReceiptLine = { name: string; qty: number; cents: number };

type ReceiptData = {
  orderId: string;
  storeId: string;
  accountId: string;
  status: string;
  to: string | null;
  firstName: string;
  eventName: string;
  tonight: ReceiptLine[];
  ordering: ReceiptLine[];
  totalCents: number;
  balanceCents: number;
};

async function loadReceipt(orderId: string): Promise<ReceiptData> {
  const order = await prisma.partyStoreOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      storeId: true,
      accountId: true,
      status: true,
      kind: true,
      totalCents: true,
      lines: { select: { quantity: true, toOrder: true, unitCents: true, item: { select: { name: true } } } },
      store: { select: { name: true, event: { select: { name: true } } } },
      account: { select: { id: true, startingCents: true, newHire: { select: { name: true, ssEmail: true } } } }
    }
  });
  if (!order) throw new StoreError("That order no longer exists.", 404);
  // Credit added at the party is not a purchase - there is nothing to send a receipt for.
  if (order.kind === "CREDIT") throw new StoreError("That is credit added at the party, not an order, so there is no receipt.");

  // The same rule as server.ts balanceOf: every order that was not refunded counts.
  const spent = await prisma.partyStoreOrder.aggregate({
    where: { accountId: order.accountId, status: { not: "CANCELED" } },
    _sum: { totalCents: true }
  });

  const tonight: ReceiptLine[] = [];
  const ordering: ReceiptLine[] = [];
  for (const line of order.lines) {
    const toOrder = Math.max(0, Math.min(line.toOrder, line.quantity));
    const inBox = line.quantity - toOrder;
    if (inBox > 0) tonight.push({ name: line.item.name, qty: inBox, cents: inBox * line.unitCents });
    if (toOrder > 0) ordering.push({ name: line.item.name, qty: toOrder, cents: toOrder * line.unitCents });
  }

  return {
    orderId: order.id,
    storeId: order.storeId,
    accountId: order.accountId,
    status: order.status,
    to: order.account.newHire.ssEmail?.trim() || null,
    firstName: firstNameOf(order.account.newHire.name),
    eventName: order.store.event?.name || order.store.name,
    tonight,
    ordering,
    totalCents: order.totalCents,
    balanceCents: order.account.startingCents - (spent._sum.totalCents ?? 0)
  };
}

function dot(color: string) {
  return `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;vertical-align:middle;"></span>`;
}

function section(title: string, color: string, lines: ReceiptLine[], after?: string) {
  if (!lines.length) return "";
  const rows = lines
    .map(
      (l) =>
        `<tr><td style="${FONT}font-size:14px;color:${NAVY};padding:6px 0;border-bottom:1px solid #e3e6ea;">${l.qty} &times; ${escapeHtml(l.name)}</td>` +
        `<td align="right" style="${FONT}font-size:14px;color:${GREY};padding:6px 0;border-bottom:1px solid #e3e6ea;white-space:nowrap;">${escapeHtml(formatCents(l.cents))}</td></tr>`
    )
    .join("");
  return (
    `<tr><td style="padding:0 24px 16px;">` +
    `<p style="${FONT}font-size:12px;font-weight:bold;color:${GREY};margin:0 0 4px;">${dot(color)}${escapeHtml(title)}</p>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>` +
    (after ? `<p style="${FONT}font-size:12px;color:${GREY};margin:6px 0 0;">${escapeHtml(after)}</p>` : "") +
    `</td></tr>`
  );
}

/** The whole email with RECEIPT_NOTE_MARKER where the note goes. */
function receiptTemplate(r: ReceiptData) {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">` +
    `<tr><td align="center" style="padding:16px 8px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #dfe3e8;border-radius:4px;border-collapse:separate;">` +
    // header
    `<tr><td style="background:${NAVY};padding:20px 24px;border-radius:4px 4px 0 0;">` +
    `<p style="${FONT}font-size:12px;font-weight:bold;color:${GOLD};margin:0;">SkyShare &middot; ${escapeHtml(r.eventName)}</p>` +
    `<p style="${FONT}font-size:20px;font-weight:bold;color:#ffffff;margin:4px 0 0;">Merry Christmas, ${escapeHtml(r.firstName)}!</p>` +
    `</td></tr>` +
    `<tr><td style="background:${GOLD};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>` +
    // note
    `<tr><td style="padding:20px 24px 16px;"><p style="${FONT}font-size:14px;line-height:20px;color:${NAVY};margin:0;">${RECEIPT_NOTE_MARKER}</p></td></tr>` +
    section("Yours tonight", GREEN, r.tonight) +
    section("We're ordering these for you", AMBER, r.ordering, "HR will let you know when they arrive.") +
    // totals
    `<tr><td style="padding:0 24px 16px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CLOUD};border-radius:4px;">` +
    `<tr><td style="${FONT}font-size:14px;font-weight:bold;color:${NAVY};padding:12px 16px 2px;">Total, from your store credit</td>` +
    `<td align="right" style="${FONT}font-size:14px;font-weight:bold;color:${NAVY};padding:12px 16px 2px;white-space:nowrap;">${escapeHtml(formatCents(r.totalCents))}</td></tr>` +
    `<tr><td style="${FONT}font-size:12px;color:${GREY};padding:2px 16px 12px;">Credit left to spend</td>` +
    `<td align="right" style="${FONT}font-size:12px;color:${GREY};padding:2px 16px 12px;white-space:nowrap;">${escapeHtml(formatCents(Math.max(0, r.balanceCents)))}</td></tr>` +
    `</table></td></tr>` +
    // footer
    `<tr><td style="padding:0 24px 20px;"><p style="${FONT}font-size:12px;color:${GREY};margin:0;">Receipt #${escapeHtml(shortId(r.orderId))} &middot; Questions? Reply to this email and HR will help.</p></td></tr>` +
    `</table></td></tr></table>`
  );
}

function shortId(id: string) {
  return id.slice(-6);
}

function whyNot(r: ReceiptData, mode: GuardMode): string | undefined {
  if (r.status === "CANCELED") return "This order was refunded, so there is no receipt to send.";
  if (!r.to) return "No SkyShare email on file for this person.";
  if (mode === "blocked") return "This machine has no test inbox set, so nothing can be sent from here.";
  return undefined;
}

export type ReceiptPreview = {
  to: string | null;
  from: string;
  firstName: string;
  subject: string;
  /** The app's BUILT-IN note. The dialog overlays any saved default itself. */
  defaultNote: string;
  /** The email with the default note in place (the saved default when there is one). */
  html: string;
  /** The same email with RECEIPT_NOTE_MARKER where the note goes, for a live preview. */
  template: string;
  noteMarker: string;
  guardMode: GuardMode;
  /** Where it would actually go when the guard redirects. */
  testInbox: string | null;
  canSend: boolean;
  reason?: string;
};

export async function getReceiptPreview(orderId: string): Promise<ReceiptPreview> {
  const r = await loadReceipt(orderId);
  const subject = receiptSubject();
  const decision = guardDecision({ to: [r.to ?? "employee@skyshare.com"], subject });
  const defaultNote = defaultReceiptNote(r.firstName);
  const template = receiptTemplate(r);
  const reason = whyNot(r, decision.mode);
  return {
    to: r.to,
    from: ORIENTATION_CHANNEL_ADDRESS,
    firstName: r.firstName,
    subject,
    defaultNote,
    html: template.replace(RECEIPT_NOTE_MARKER, await defaultNoteHtmlFor(r.firstName)),
    template,
    noteMarker: RECEIPT_NOTE_MARKER,
    guardMode: decision.mode,
    testInbox: decision.testInbox ?? null,
    canSend: !reason,
    ...(reason ? { reason } : {})
  };
}

/**
 * Send one order's receipt. Everything is re-read here (the dialog may be minutes
 * old): a refunded order or a missing address is refused before anything is sent,
 * and the attempt is recorded either way once Front has been asked.
 */
export async function sendReceipt(input: {
  orderId: string;
  note?: string | null;
  actor: string | null;
}): Promise<{ ok: boolean; mode?: GuardMode; error?: string }> {
  const r = await loadReceipt(input.orderId);
  if (r.status === "CANCELED") throw new StoreError("This order was refunded, so there is no receipt to send.");
  if (!r.to) throw new StoreError("No SkyShare email on file for this person.");

  const subject = receiptSubject();
  // Left empty or untouched: the saved default note (cleaned when saved), else the built-in.
  const defaultHtml = await defaultNoteHtmlFor(r.firstName);
  const typed = typeof input.note === "string" ? input.note.slice(0, 2000) : "";
  const typedHtml = typed.trim() ? receiptNoteHtml(typed) : "";
  const edited = Boolean(typedHtml) && typedHtml !== defaultHtml;
  const noteHtml = edited ? cleanEditedBody(typedHtml) : defaultHtml;
  const html = receiptTemplate(r).replace(RECEIPT_NOTE_MARKER, noteHtml);

  const mode = guardDecision({ to: [r.to], subject }).mode;
  const channelId = await getOrientationChannelId();
  try {
    const sent = await sendEmail(channelId, { to: [r.to], subject, body: html, archive: false });
    await prisma.partyStoreEmail.create({
      data: {
        storeId: r.storeId,
        accountId: r.accountId,
        toEmail: r.to,
        subject,
        mode,
        edited,
        conversationId: sent.conversationId ?? null,
        sentBy: input.actor
      }
    });
    return { ok: true, mode };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Send failed.";
    await prisma.partyStoreEmail
      .create({
        data: {
          storeId: r.storeId,
          accountId: r.accountId,
          toEmail: r.to,
          subject,
          mode,
          edited,
          error: message,
          sentBy: input.actor
        }
      })
      .catch(() => {});
    return { ok: false, mode, error: message };
  }
}
