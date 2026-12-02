"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { isAuthRequired } from "@/lib/auth/auth-config";
import {
  approveDraft,
  buildDraft,
  editDraftText,
  parseMonthKey,
  sendTestCopy,
  unapproveDraft
} from "@/lib/celebrations/monthly-email";

// The review screen's buttons. Everything here changes what goes to the whole
// company, so each action checks the caller itself (server actions are public
// endpoints): ADMIN or RECRUITER only — the HR team.

export type MonthlyActionResult = { ok: boolean; error?: string; message?: string };

async function actor(): Promise<{ ok: true; who: string; email: string | null } | { ok: false; error: string }> {
  if (!isAuthRequired()) return { ok: true, who: "local dev", email: null };
  const session = await getServerSession(authOptions).catch(() => null);
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "RECRUITER") return { ok: false, error: "Only HR can change the birthday email." };
  const email = session?.user?.email ?? null;
  return { ok: true, who: email ?? session?.user?.name ?? "HR", email };
}

function monthOrError(monthKey: string) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) throw new Error("That is not a month.");
  return parsed;
}

async function run(fn: (who: string, email: string | null) => Promise<string | void>): Promise<MonthlyActionResult> {
  const a = await actor();
  if ("error" in a) return { ok: false, error: a.error };
  try {
    const message = await fn(a.who, a.email);
    revalidatePath("/compliments/celebrations/monthly");
    return { ok: true, message: message || undefined };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." };
  }
}

export async function buildMonthlyDraft(monthKey: string) {
  return run(async (who) => {
    const { year, month } = monthOrError(monthKey);
    const d = await buildDraft(year, month, who);
    return `Draft ready: ${d.people.length} birthdays.`;
  });
}

export async function saveMonthlyText(monthKey: string, subject: string, intro: string) {
  return run(async () => {
    monthOrError(monthKey);
    const d = await editDraftText(monthKey, { subject, intro });
    return d.status === "draft" ? "Saved. Approve it again when you are happy." : "Saved.";
  });
}

export async function approveMonthly(monthKey: string) {
  return run(async (who) => {
    monthOrError(monthKey);
    await approveDraft(monthKey, who);
    return "Approved. It will send itself on the 1st at 9am Mountain.";
  });
}

export async function unapproveMonthly(monthKey: string) {
  return run(async () => {
    monthOrError(monthKey);
    await unapproveDraft(monthKey);
    return "Approval taken back. It will not send.";
  });
}

export async function sendMonthlyTest(monthKey: string) {
  return run(async (who, email) => {
    monthOrError(monthKey);
    // The test goes to the person pressing the button, never to a typed address.
    // On a laptop the send guard redirects it to the test inbox anyway.
    const to = email ?? process.env.FRONT_TEST_INBOX?.trim() ?? "";
    const r = await sendTestCopy(monthKey, to, who);
    return r.mode === "redirected" ? `Test sent to the test inbox (${r.deliveredTo}).` : `Test sent to ${r.deliveredTo}.`;
  });
}
