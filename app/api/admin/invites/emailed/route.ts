import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authFailureResponse, requireApiPermission } from "@/lib/auth/route-auth";
import { recordInviteEmailOpened } from "@/lib/auth/invite-email-log";

export const dynamic = "force-dynamic";

// POST /api/admin/invites/emailed { id } — the admin opened the "Email invite"
// Gmail window for this pending invite. Records when and by whom, for the label on
// the row. It does not send anything; see lib/auth/invite-email.ts.
export async function POST(request: Request) {
  const auth = await requireApiPermission("settings:admin");
  if (!auth.ok) return authFailureResponse(auth);
  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ message: "id is required." }, { status: 400 });
  const invite = await prisma.userInvite.findUnique({ where: { id }, select: { claimedAt: true } });
  if (!invite || invite.claimedAt) return NextResponse.json({ message: "That invite is no longer waiting." }, { status: 404 });
  const entry = await recordInviteEmailOpened(id, auth.user.name ?? auth.user.email ?? null);
  return NextResponse.json({ ok: true, ...entry });
}
