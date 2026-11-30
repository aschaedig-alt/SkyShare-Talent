import { NextResponse } from "next/server";
import { findStationByToken, isPhotoToken } from "@/lib/party-photos/server";
import { checkPhotoRate, photoErrorResponse, readJsonBody } from "@/lib/party-photos/http";
import { finishPhotoUpload } from "@/lib/party-photos/upload";

// PUBLIC - the last call for one guest photo: stitches its parts into one stored
// file and writes the photo's own record. Body: { token, uploadId, size, parts,
// name, type, uploaderName, hasThumb }. Safe to retry: a finish that already
// happened answers { ok, already: true }.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);
    if (!isPhotoToken(body.token)) return NextResponse.json({ message: "We don't recognise that code." }, { status: 404 });
    const limited = checkPhotoRate(request, body.token);
    if (limited) return limited;
    const found = await findStationByToken(body.token);
    if (!found) return NextResponse.json({ message: "We don't recognise that code." }, { status: 404 });
    const result = await finishPhotoUpload({
      eventId: found.eventId,
      station: found.station,
      uploadId: body.uploadId,
      size: body.size,
      parts: body.parts,
      name: body.name,
      type: body.type,
      uploaderName: body.uploaderName,
      hasThumb: body.hasThumb
    });
    return NextResponse.json({ ok: true, already: result.already });
  } catch (error) {
    return photoErrorResponse("finish upload", error);
  }
}
