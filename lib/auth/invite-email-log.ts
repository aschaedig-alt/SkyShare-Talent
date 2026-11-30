import { prisma } from "@/lib/prisma";

// When each pending invite was last sent the "SkyShare Journey Access" email, and
// by whom, for the label on its row. One small JSON map in a WorkspaceSetting
// rather than a column, so no schema change on the shared live database for a
// label. Entries for claimed or cancelled invites are harmless and never shown.
//
// Test sends are NOT recorded: a test goes to the admin, not the person.
//
// Entries written before Nov 30 2026's switch to Front have no `via`; they were
// the earlier Gmail button, which could only record that Gmail was OPENED.

const SCOPE = "team";
const KEY = "invite-email-opened";

export type InviteEmailRecord = { at: string; by: string | null; via?: "front" | "gmail"; from?: string };

export async function readInviteEmailLog(): Promise<Record<string, InviteEmailRecord>> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: KEY }, select: { valueJson: true } });
  if (!row?.valueJson) return {};
  try {
    const parsed = JSON.parse(row.valueJson) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, InviteEmailRecord>) : {};
  } catch {
    return {};
  }
}

export async function recordInviteEmailSent(inviteId: string, by: string | null, from: string): Promise<InviteEmailRecord> {
  const log = await readInviteEmailLog();
  const entry: InviteEmailRecord = { at: new Date().toISOString(), by, via: "front", from };
  log[inviteId] = entry;
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: SCOPE, key: KEY } },
    create: { scope: SCOPE, key: KEY, valueJson: JSON.stringify(log) },
    update: { valueJson: JSON.stringify(log) }
  });
  return entry;
}
