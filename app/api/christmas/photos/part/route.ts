import { NextResponse } from "next/server";
import { findStationByToken, isPhotoToken } from "@/lib/party-photos/server";
import { checkPhotoRate, photoErrorResponse } from "@/lib/party-photos/http";
import { isUploadId, storePhotoPart } from "@/lib/party-photos/upload";
import { PHOTO_MAX_PARTS, PHOTO_PART_BYTES, PHOTO_THUMB_MAX_BYTES } from "@/lib/party-photos/shared";

// PUBLIC - one piece of one guest photo (no login; /api/christmas is outside the
// auth wall in middleware.ts). POST ?t=<station token>&u=<upload id>&p=<n | thumb>,
// the raw bytes as the body. See lib/party-photos/upload.ts for the whole flow.
// Only an unknown token is refused; nothing about the photo itself is.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t");
  if (!isPhotoToken(token)) return NextResponse.json({ message: "We don't recognise that code." }, { status: 404 });
  const limited = checkPhotoRate(request, token);
  if (limited) return limited;
  try {
    const found = await findStationByToken(token);
    if (!found) return NextResponse.json({ message: "We don't recognise that code." }, { status: 404 });

    const uploadId = url.searchParams.get("u");
    const rawPart = url.searchParams.get("p");
    const part = rawPart === "thumb" ? "thumb" : Number(rawPart);
    if (!isUploadId(uploadId) || (part !== "thumb" && (!Number.isInteger(part) || part < 0 || part >= PHOTO_MAX_PARTS))) {
      return NextResponse.json({ message: "That upload was not addressed properly. Try again." }, { status: 400 });
    }
    const bytes = Buffer.from(await request.arrayBuffer());
    // The phone cuts parts at PHOTO_PART_BYTES; anything bigger did not come from it.
    if (bytes.byteLength > (part === "thumb" ? PHOTO_THUMB_MAX_BYTES : PHOTO_PART_BYTES)) {
      return NextResponse.json({ message: "That piece was larger than expected. Try again." }, { status: 400 });
    }
    await storePhotoPart({ eventId: found.eventId, stationSlug: found.station.slug, uploadId, part, bytes });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return photoErrorResponse("upload part", error);
  }
}
