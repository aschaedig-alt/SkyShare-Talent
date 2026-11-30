import { NextResponse } from "next/server";
import { photoAdminRoute, readJsonBody } from "@/lib/party-photos/http";
import { setPhotoHidden } from "@/lib/party-photos/server";

// ADMIN - { photoId, hidden }: hide a photo from the gallery and the zips, or bring
// it back. Nothing is deleted; the stored file is untouched.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return photoAdminRoute("hide", id, async ({ eventId }) => {
    const body = await readJsonBody(request);
    await setPhotoHidden(eventId, String(body.photoId ?? ""), body.hidden === true);
    return NextResponse.json({ ok: true });
  });
}
