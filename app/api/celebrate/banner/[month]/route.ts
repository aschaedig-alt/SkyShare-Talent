import { NextResponse } from "next/server";
import { getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { getDraft, parseMonthKey } from "@/lib/celebrations/monthly-email";
import { isValidCelebrationToken } from "@/lib/celebrations/share-link";

// PUBLIC: the animated banner at the top of the monthly birthday email. Mail
// clients (Gmail's image proxy) fetch it with no login, so it is gated by the
// celebration link token, exactly like the page it links to. Serves the banner
// stored with the month's draft; never renders one on demand.
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  const token = new URL(request.url).searchParams.get("t");
  if (!(await isValidCelebrationToken(token)) || !parseMonthKey(month)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const draft = await getDraft(month);
  if (!draft?.bannerKey) return new NextResponse("Not found", { status: 404 });
  try {
    const { bytes } = await getFileStorageAdapter().read(draft.bannerKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/gif",
        // The URL carries the banner version, so a redraft gets a new URL and
        // this copy can be cached for a long time.
        "Cache-Control": "public, max-age=86400, immutable"
      }
    });
  } catch (error) {
    console.error("Celebration banner read failed:", error);
    return new NextResponse("Not found", { status: 404 });
  }
}
