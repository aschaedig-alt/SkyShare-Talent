import { NextResponse } from "next/server";
import { mountainNow, recordRun, runMonthlyCelebrations } from "@/lib/celebrations/monthly-email";

export const dynamic = "force-dynamic";
// Drawing the animated banner takes ~10 seconds; give the draft step room.
export const maxDuration = 60;

/**
 * The monthly birthday email's daily check (lib/celebrations/monthly-email.ts):
 * from the 25th it drafts next month's email; on the 1st (catching up through
 * the 3rd) it sends this month's — ONLY if a person in HR approved it. An
 * unapproved draft never sends.
 *
 * EMAILS THE WHOLE COMPANY (company@skyshare.com). Safe because:
 *  1. Nothing goes without an approval recorded on the draft.
 *  2. A sent month is never sent again (the draft is claimed as "sent" first).
 *  3. Outside production the real send refuses outright.
 *
 * Fails closed: no CRON_SECRET, nobody gets in.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ message: "CRON_SECRET is not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runMonthlyCelebrations();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("Celebrations monthly cron failed:", error);
    const message = error instanceof Error ? error.message : "Celebrations run failed.";
    await recordRun({ at: new Date().toISOString(), dayKey: mountainNow().dayKey, action: "run", outcome: "failed", detail: message });
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
