import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authFailureResponse, requireApiPermission } from "@/lib/auth/route-auth";
import { recordInviteEmailSent } from "@/lib/auth/invite-email-log";
import { cleanEditedBody } from "@/lib/front/sanitize-body";
import { guardDecision } from "@/lib/front/send-guard";
import { sendEmail } from "@/lib/front/messages";
import {
  JOURNEY_ACCESS_CC,
  JOURNEY_ACCESS_SENDERS,
  buildJourneyAccessEmail,
  isJourneyAccessSender,
  journeyAccessChannelId
} from "@/lib/front/journey-access-email";

export const dynamic = "force-dynamic";

// The "SkyShare Journey Access" email for a pending invite (lib/front/journey-access-email.ts).
//
// GET  ?inviteId=…   the filled-in template, for the dialog to show and edit.
// POST { inviteId, mode: "test" | "send", from, body }
//   test  - ONLY to the signed-in admin, no cc, subject tagged [TEST]. Not recorded.
//   send  - to the invitee, cc hro@. Recorded for the row's label.
// body is the dialog's edited HTML or null for the template as fetched.

async function loadInvite(id: string) {
  const invite = await prisma.userInvite.findUnique({ where: { id }, select: { id: true, email: true, name: true, claimedAt: true } });
  return invite && !invite.claimedAt ? invite : null;
}

export async function GET(request: Request) {
  const auth = await requireApiPermission("settings:admin");
  if (!auth.ok) return authFailureResponse(auth);
  const inviteId = new URL(request.url).searchParams.get("inviteId")?.trim() ?? "";
  const invite = inviteId ? await loadInvite(inviteId) : null;
  if (!invite) return NextResponse.json({ message: "That invite is no longer waiting." }, { status: 404 });
  try {
    const email = await buildJourneyAccessEmail(invite);
    return NextResponse.json({
      ...email,
      to: invite.email,
      cc: JOURNEY_ACCESS_CC,
      senders: JOURNEY_ACCESS_SENDERS,
      testTo: auth.user.email
    });
  } catch (error) {
    return NextResponse.json({ message: error instanceof Error ? error.message : "Couldn't load the template." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const auth = await requireApiPermission("settings:admin");
  if (!auth.ok) return authFailureResponse(auth);
  const body = (await request.json().catch(() => null)) as { inviteId?: unknown; mode?: unknown; from?: unknown; body?: unknown } | null;
  const inviteId = typeof body?.inviteId === "string" ? body.inviteId.trim() : "";
  const mode = body?.mode === "send" ? "send" : body?.mode === "test" ? "test" : null;
  if (!inviteId || !mode) return NextResponse.json({ message: "inviteId and mode are required." }, { status: 400 });
  if (!isJourneyAccessSender(body?.from)) return NextResponse.json({ message: "Pick which inbox it goes from." }, { status: 400 });
  const from = body.from;

  const invite = await loadInvite(inviteId);
  if (!invite) return NextResponse.json({ message: "That invite is no longer waiting." }, { status: 404 });

  const testTo = auth.user.email?.trim() || null;
  if (mode === "test" && !testTo) {
    return NextResponse.json({ message: "There is no signed-in address to send a test to (local dev signs nobody in)." }, { status: 400 });
  }

  // Everything that can still fail safely, before anything leaves.
  let email: Awaited<ReturnType<typeof buildJourneyAccessEmail>>;
  let channelId: string;
  try {
    email = await buildJourneyAccessEmail(invite);
    channelId = await journeyAccessChannelId(from);
  } catch (error) {
    return NextResponse.json({ message: error instanceof Error ? error.message : "Couldn't build the email." }, { status: 502 });
  }
  const html = typeof body?.body === "string" && body.body.trim() ? cleanEditedBody(body.body) : email.html;
  const to = mode === "test" ? [testTo!] : [invite.email];
  const cc = mode === "test" ? undefined : JOURNEY_ACCESS_CC;
  const subject = mode === "test" ? `[TEST] ${email.subject}` : email.subject;
  const guard = guardDecision({ to, cc, subject });

  // The irreversible step, alone.
  try {
    await sendEmail(channelId, { to, cc, subject, body: html, archive: false });
  } catch (error) {
    return NextResponse.json({ message: error instanceof Error ? error.message : "Send failed." }, { status: 502 });
  }

  // Bookkeeping: the email is already gone, so nothing below may report a failure.
  const notes: string[] = [];
  if (guard.mode !== "production") {
    notes.push(`Not the production site, so it went to the test inbox instead of ${to.join(", ")}.`);
  }
  let recorded = null;
  if (mode === "send" && guard.mode === "production") {
    try {
      recorded = await recordInviteEmailSent(invite.id, auth.user.name ?? auth.user.email ?? null, from);
    } catch {
      notes.push("Sent, but the row's 'emailed' label could not be saved.");
    }
  }
  return NextResponse.json({ ok: true, mode, to, from, cc: cc ?? [], recorded, notes });
}
