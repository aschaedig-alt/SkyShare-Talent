import { prisma } from "@/lib/prisma";

// When each pending invite last had its "Email invite" Gmail window opened, and by
// whom. Labelled "opened in Gmail", never "emailed": the app hands the message to
// Gmail and cannot see whether Send was pressed. One small JSON map in a
// WorkspaceSetting rather than a column, so no schema change on the shared live
// database for a label. Entries for claimed or cancelled invites are harmless and
// simply never shown.

const SCOPE = "team";
const KEY = "invite-email-opened";

export type InviteEmailOpened = { at: string; by: string | null };

export async function readInviteEmailLog(): Promise<Record<string, InviteEmailOpened>> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: KEY }, select: { valueJson: true } });
  if (!row?.valueJson) return {};
  try {
    const parsed = JSON.parse(row.valueJson) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, InviteEmailOpened>) : {};
  } catch {
    return {};
  }
}

export async function recordInviteEmailOpened(inviteId: string, by: string | null): Promise<InviteEmailOpened> {
  const log = await readInviteEmailLog();
  const entry = { at: new Date().toISOString(), by };
  log[inviteId] = entry;
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: SCOPE, key: KEY } },
    create: { scope: SCOPE, key: KEY, valueJson: JSON.stringify(log) },
    update: { valueJson: JSON.stringify(log) }
  });
  return entry;
}
