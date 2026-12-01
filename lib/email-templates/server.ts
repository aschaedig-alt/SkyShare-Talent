import "server-only";
import { prisma } from "@/lib/prisma";
import { cleanEditedBody } from "@/lib/front/sanitize-body";
import type { AppTemplateId, SavedTemplate, TemplateState } from "@/lib/email-templates/shared";

// APP EMAIL TEMPLATES - the store (rules: lib/email-templates/shared.ts). One
// WorkspaceSetting row per template (scope "email-templates", key = template id),
// holding the current default and the one before it, so "Undo" puts the previous
// default back and "Use the original" deletes the row (the built-in text returns).
// No schema change.

const SCOPE = "email-templates";
type Row = { current: SavedTemplate; previous: SavedTemplate | null };

async function readRow(id: AppTemplateId): Promise<Row | null> {
  const row = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: SCOPE, key: id } }, select: { valueJson: true } });
  if (!row?.valueJson) return null;
  try {
    return JSON.parse(row.valueJson) as Row;
  } catch {
    return null;
  }
}

export async function getTemplateState(id: AppTemplateId): Promise<TemplateState> {
  const row = await readRow(id);
  return { saved: row?.current ?? null, canUndo: Boolean(row?.previous) };
}

/** The saved default's text, or null for the built-in one. For server-side senders. */
export async function getSavedTemplate(id: AppTemplateId): Promise<SavedTemplate | null> {
  return (await readRow(id))?.current ?? null;
}

export async function saveTemplate(id: AppTemplateId, input: { subject: unknown; bodyHtml: unknown }, actor: string | null): Promise<TemplateState> {
  const bodyHtml = cleanEditedBody(typeof input.bodyHtml === "string" ? input.bodyHtml : "");
  if (!bodyHtml.replace(/<[^>]*>/g, "").trim()) throw new Error("The email is empty, so there is nothing to save.");
  const subject = typeof input.subject === "string" && input.subject.trim() ? input.subject.replace(/\s+/g, " ").trim().slice(0, 200) : null;
  const before = await readRow(id);
  const row: Row = { current: { subject, bodyHtml, savedAt: new Date().toISOString(), savedBy: actor }, previous: before?.current ?? null };
  const valueJson = JSON.stringify(row);
  await prisma.workspaceSetting.upsert({ where: { scope_key: { scope: SCOPE, key: id } }, create: { scope: SCOPE, key: id, valueJson }, update: { valueJson } });
  return getTemplateState(id);
}

/** Put the default before this one back (one step). */
export async function undoTemplate(id: AppTemplateId): Promise<TemplateState> {
  const row = await readRow(id);
  if (!row?.previous) throw new Error("There is no earlier default to go back to.");
  const valueJson = JSON.stringify({ current: row.previous, previous: null } satisfies Row);
  await prisma.workspaceSetting.update({ where: { scope_key: { scope: SCOPE, key: id } }, data: { valueJson } });
  return getTemplateState(id);
}

/** Forget the saved default; the app's built-in text is used again. */
export async function resetTemplate(id: AppTemplateId): Promise<TemplateState> {
  await prisma.workspaceSetting.deleteMany({ where: { scope: SCOPE, key: id } });
  return getTemplateState(id);
}
