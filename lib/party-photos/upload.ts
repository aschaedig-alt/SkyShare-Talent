import "server-only";
import { combineStoredParts, deleteStoredFiles, getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { PHOTO_MAX_PARTS, PHOTO_PART_BYTES } from "@/lib/party-photos/shared";
import {
  PhotoError,
  cleanUploaderName,
  createPhotoRecord,
  findPhotoByUploadId,
  isSafePhotoId,
  type PhotoRecord
} from "@/lib/party-photos/server";
import type { PhotoStation } from "@/lib/party-photos/shared";

// How a guest's photo reaches storage, at any size:
//
//  1. The phone cuts the file into PHOTO_PART_BYTES pieces and POSTs each one
//     (raw bytes) to /api/christmas/photos/part. Each lands as a temporary object
//     under party-photos/<eventId>/_parts/<uploadId>/. Optionally one extra
//     "thumb" part: a small JPEG preview the phone drew, for HR's gallery.
//  2. /api/christmas/photos/finish stitches the parts into ONE object
//     (combineStoredParts: S3 multipart, one ~6 MB piece in memory at a time),
//     writes the photo's own WorkspaceSetting row, and deletes the parts.
//
// Nothing about the file's type or size is refused. A retried finish whose first
// attempt already succeeded answers "done" instead of failing on missing parts.

const UPLOAD_ID = /^[A-Za-z0-9]{12,40}$/;

export function isUploadId(value: unknown): value is string {
  return typeof value === "string" && UPLOAD_ID.test(value);
}

export function photoPartKey(eventId: string, uploadId: string, part: number | "thumb") {
  const name = part === "thumb" ? "thumb" : String(part).padStart(4, "0");
  return `party-photos/${eventId}/_parts/${uploadId}/${name}`;
}

export async function storePhotoPart(input: { eventId: string; stationSlug: string; uploadId: string; part: number | "thumb"; bytes: Buffer }) {
  await getFileStorageAdapter().write({
    storageKey: photoPartKey(input.eventId, input.uploadId, input.part),
    bytes: input.bytes,
    contentType: "application/octet-stream",
    metadata: { source: "party-photos-part", eventId: input.eventId, station: input.stationSlug }
  });
}

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/quicktime": "mov",
  "video/mp4": "mp4",
  "video/3gpp": "3gp",
  "video/webm": "webm",
  "video/x-m4v": "m4v"
};

const TYPE_BY_EXT: Record<string, string> = Object.fromEntries(Object.entries(EXT_BY_TYPE).map(([t, e]) => [e, t]));
TYPE_BY_EXT.jpeg = "image/jpeg";

function extensionOf(name: string, type: string) {
  const fromName = /\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1]?.toLowerCase();
  return fromName ?? EXT_BY_TYPE[type] ?? "bin";
}

function contentTypeOf(rawType: unknown, ext: string) {
  const type = typeof rawType === "string" ? rawType.trim().toLowerCase().slice(0, 100) : "";
  if (/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(type)) return type;
  return TYPE_BY_EXT[ext] ?? "application/octet-stream";
}

export type FinishInput = {
  eventId: string;
  station: PhotoStation;
  uploadId: unknown;
  size: unknown;
  parts: unknown;
  name: unknown;
  type: unknown;
  uploaderName: unknown;
  hasThumb: unknown;
};

export async function finishPhotoUpload(input: FinishInput): Promise<{ id: string; already: boolean }> {
  const { eventId, station } = input;
  if (!isUploadId(input.uploadId)) throw new PhotoError("That upload was not addressed properly. Try again.");
  const uploadId = input.uploadId;
  const size = typeof input.size === "number" && Number.isInteger(input.size) && input.size >= 0 ? input.size : -1;
  const parts = typeof input.parts === "number" && Number.isInteger(input.parts) ? input.parts : -1;
  if (size < 0 || parts < 1 || parts > PHOTO_MAX_PARTS || parts !== Math.max(1, Math.ceil(size / PHOTO_PART_BYTES))) {
    throw new PhotoError("That upload did not add up. Try again.");
  }

  const existing = await findPhotoByUploadId(eventId, uploadId);
  if (existing) return { id: existing, already: true };

  const originalName = typeof input.name === "string" ? input.name.replace(/[\r\n\\/]/g, " ").trim().slice(0, 200) : "";
  const ext = extensionOf(originalName, typeof input.type === "string" ? input.type.toLowerCase() : "");
  const contentType = contentTypeOf(input.type, ext);
  const photoId = `${Date.now()}-${uploadId}`;
  if (!isSafePhotoId(photoId)) throw new PhotoError("That upload was not addressed properly. Try again.");
  const base = `party-photos/${eventId}/${station.slug}/${photoId}`;
  const storageKey = `${base}.${ext}`;
  const partKeys = Array.from({ length: parts }, (_, i) => photoPartKey(eventId, uploadId, i));

  await combineStoredParts({
    partKeys,
    storageKey,
    contentType,
    metadata: { source: "party-photos", eventId, station: station.slug }
  });

  // The preview is a nicety: if it is missing or unreadable, HR's gallery shows an
  // icon for this one instead, and the photo itself is unaffected.
  let thumbKey: string | null = null;
  if (input.hasThumb === true) {
    try {
      const storage = getFileStorageAdapter();
      const thumb = await storage.read(photoPartKey(eventId, uploadId, "thumb"));
      if (thumb.bytes.byteLength > 0) {
        thumbKey = `${base}.thumb.jpg`;
        await storage.write({ storageKey: thumbKey, bytes: thumb.bytes, contentType: "image/jpeg", metadata: { source: "party-photos-thumb", eventId } });
      }
    } catch (error) {
      console.error("Party photos: preview unreadable", error);
      thumbKey = null;
    }
  }

  const record: PhotoRecord = {
    station: station.slug,
    key: storageKey,
    thumbKey,
    contentType,
    bytes: size,
    originalName,
    uploadedAt: new Date().toISOString(),
    uploaderName: cleanUploaderName(input.uploaderName),
    hidden: false
  };
  await createPhotoRecord(eventId, photoId, record);

  await deleteStoredFiles([...partKeys, ...(input.hasThumb === true ? [photoPartKey(eventId, uploadId, "thumb")] : [])]).catch((error) =>
    console.error("Party photos: part cleanup failed", error)
  );
  return { id: photoId, already: false };
}

