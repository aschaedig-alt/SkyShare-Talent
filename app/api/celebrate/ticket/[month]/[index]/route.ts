import { NextResponse } from "next/server";
import { getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { getDraft, parseMonthKey, ticketStorageKey } from "@/lib/celebrations/monthly-email";
import { isValidCelebrationToken } from "@/lib/celebrations/share-link";
import { renderTicketGif } from "@/lib/celebrations/ticket-gif";

// PUBLIC: one person's swinging ticket (an animated GIF) in the monthly birthday
// email. Gmail's image proxy fetches it with no login, so the celebration link
// token gates it, like the banner and the live page.
//
// Drawn on FIRST REQUEST and then kept in storage: drawing a whole month at
// draft time (up to ~24 people at ~1.5s each, on top of the banner) would not
// fit one serverless run. In practice the first request is HR's review screen,
// whose email preview loads every ticket, so by send time they are all stored.
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request, { params }: { params: Promise<{ month: string; index: string }> }) {
  const { month, index } = await params;
  const token = new URL(request.url).searchParams.get("t");
  if (!(await isValidCelebrationToken(token)) || !parseMonthKey(month) || !/^\d{1,3}$/.test(index)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const draft = await getDraft(month);
  const i = Number(index);
  const person = draft?.people[i];
  if (!draft || !person) return new NextResponse("Not found", { status: 404 });

  const key = ticketStorageKey(draft, i);
  const storage = getFileStorageAdapter();
  let bytes: Buffer;
  try {
    bytes = (await storage.read(key)).bytes;
  } catch {
    try {
      bytes = await renderTicketGif({ ...person, index: i, month: draft.month, monthName: draft.monthName });
      await storage.write({ storageKey: key, bytes, contentType: "image/gif" });
    } catch (error) {
      console.error("Celebration ticket render failed:", error);
      return new NextResponse("Not found", { status: 404 });
    }
  }
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/gif",
      // The URL carries the draft's version, so a remade draft gets new URLs.
      "Cache-Control": "public, max-age=86400, immutable"
    }
  });
}
