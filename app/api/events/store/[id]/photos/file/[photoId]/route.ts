import { NextResponse } from "next/server";
import { createStoredFileReadUrl, getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { PhotoError, getPhotoRecord } from "@/lib/party-photos/server";
import { photoAdminRoute } from "@/lib/party-photos/http";

// ADMIN - one party photo, for signed-in staff only. ?thumb=1 gives the small
// preview the phone made (or the photo itself when there is none). With S3 this
// answers with a redirect to a short-lived signed link, so a big video never
// passes through a Vercel response (capped near 4.5 MB); the link is minted only
// after the events check, and expires in ten minutes.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; photoId: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const { id, photoId } = await ctx.params;
  return photoAdminRoute("photo file", id, async ({ eventId }) => {
    const record = await getPhotoRecord(eventId, photoId);
    if (!record) throw new PhotoError("No such photo.", 404);
    const wantThumb = new URL(request.url).searchParams.get("thumb") === "1";
    const storageKey = wantThumb && record.thumbKey ? record.thumbKey : record.key;
    const contentType = storageKey === record.key ? record.contentType : "image/jpeg";
    const ext = /\.([A-Za-z0-9]{1,8})$/.exec(storageKey)?.[1] ?? "bin";
    const filename = `party-photo-${photoId.slice(-8)}.${ext}`;

    const signed = await createStoredFileReadUrl({ storageKey, contentType, filename, expiresInSeconds: 600 });
    if (signed) {
      return new NextResponse(null, { status: 302, headers: { Location: signed, "Cache-Control": "private, max-age=300" } });
    }
    const file = await getFileStorageAdapter().read(storageKey);
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: { "Content-Type": contentType, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" }
    });
  });
}
