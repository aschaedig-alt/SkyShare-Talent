import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { deleteStoredFiles, getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { StoreError } from "@/lib/party-store/server";

// A store item's picture. The browser crops it to a square and sends a small JPEG
// (components/party-store/ItemPictureEditor.tsx); this re-encodes whatever arrives
// as a JPEG no bigger than 1600px, so a stored picture is always one safe type
// whatever the browser sent.
//
// His rule, Nov 30 2026: no "you can't have this file type or this size". So
// nothing here refuses a type or a size - only a file nothing can decode, and
// that is said as a sentence, not a rule.
//
// The bucket is LIVE (CLAUDE.md "Local dev is not production"): anything saved
// from localhost is a real object next to real candidate documents.

const STORED_MAX_PX = 1600;
const PREVIEW_MAX_PX = 2000;

type Sharp = typeof import("sharp");

async function loadSharp(): Promise<Sharp> {
  // Loaded on demand so a platform without sharp's native build fails this one
  // feature with a sentence, not every route that imports this module.
  const mod = (await import("sharp")) as unknown as { default?: Sharp } & Sharp;
  return mod.default ?? mod;
}

function newKey(itemId: string) {
  return `party-store/items/${itemId}/${Date.now()}-${randomBytes(6).toString("hex")}.jpg`;
}

/** Any picture in, a white-backed JPEG out, upright (EXIF) and at most maxPx on its long side. */
async function toJpeg(bytes: Buffer, maxPx: number, quality: number): Promise<Buffer> {
  const sharp = await loadSharp();
  return sharp(bytes, { failOn: "none", animated: false })
    .rotate()
    .resize(maxPx, maxPx, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
}

/** Save (or replace) an item's picture. The old object is deleted only once the new one is stored. */
export async function saveItemImage(itemId: string, bytes: Buffer, contentType: string | null | undefined) {
  const item = await prisma.partyStoreItem.findUnique({ where: { id: itemId }, select: { id: true, imageKey: true } });
  if (!item) throw new StoreError("That item no longer exists.", 404);
  if (bytes.byteLength === 0) throw new StoreError("The picture arrived empty. Try again.");

  let jpeg: Buffer;
  try {
    jpeg = await toJpeg(bytes, STORED_MAX_PX, 88);
  } catch {
    // The editor already sends a cropped 1000px JPEG. If sharp is unavailable on
    // this server (or chokes), keep that as it is rather than refuse the picture.
    const type = (contentType ?? "").toLowerCase();
    const isJpeg = type === "image/jpeg" || (bytes[0] === 0xff && bytes[1] === 0xd8);
    if (!isJpeg) throw new StoreError("That file could not be opened as a picture. Try a screenshot of it instead.", 422);
    jpeg = bytes;
  }

  const storageKey = newKey(itemId);
  await getFileStorageAdapter().write({
    storageKey,
    bytes: jpeg,
    contentType: "image/jpeg",
    metadata: { source: "party-store-item-image", itemId, originalType: (contentType ?? "unknown").slice(0, 100) }
  });

  try {
    await prisma.partyStoreItem.update({ where: { id: itemId }, data: { imageKey: storageKey, imageType: "image/jpeg" } });
  } catch (error) {
    // The row did not take it - do not leave an object nothing points at.
    await deleteStoredFiles([storageKey]).catch(() => undefined);
    throw error;
  }

  if (item.imageKey && item.imageKey !== storageKey) {
    await deleteStoredFiles([item.imageKey]).catch((error) => {
      console.error("Party store: could not delete the replaced item picture", item.imageKey, error);
    });
  }
  return { imageKey: storageKey, imageType: "image/jpeg" };
}

/** Take the picture off an item and delete its object. A no-op when there is none. */
export async function removeItemImage(itemId: string) {
  const item = await prisma.partyStoreItem.findUnique({ where: { id: itemId }, select: { id: true, imageKey: true } });
  if (!item) throw new StoreError("That item no longer exists.", 404);
  if (!item.imageKey) return;
  await prisma.partyStoreItem.update({ where: { id: itemId }, data: { imageKey: null, imageType: null } });
  await deleteStoredFiles([item.imageKey]).catch((error) => {
    console.error("Party store: could not delete the removed item picture", item.imageKey, error);
  });
}

/** The stored picture and the store it belongs to, or null when the item has none. */
export async function readItemImage(itemId: string): Promise<{ bytes: Buffer; contentType: string; storeId: string } | null> {
  const item = await prisma.partyStoreItem.findUnique({
    where: { id: itemId },
    select: { storeId: true, imageKey: true, imageType: true }
  });
  if (!item?.imageKey) return null;
  const stored = await getFileStorageAdapter().read(item.imageKey);
  return { bytes: stored.bytes, contentType: item.imageType ?? stored.contentType ?? "image/jpeg", storeId: item.storeId };
}

/** Which store an item is in (for the personal-link check), or null when there is no such item. */
export async function itemStoreId(itemId: string): Promise<string | null> {
  const item = await prisma.partyStoreItem.findUnique({ where: { id: itemId }, select: { storeId: true } });
  return item?.storeId ?? null;
}

/**
 * For files the browser cannot draw (HEIC on Windows, TIFF, odd BMPs): a JPEG
 * the browser CAN show, at most 2000px, for the person to crop. Nothing is stored.
 */
export async function convertToPreview(bytes: Buffer, nameHint?: string | null): Promise<Buffer> {
  if (bytes.byteLength === 0) throw new Error("The file arrived empty. Try adding it again.");
  try {
    return await toJpeg(bytes, PREVIEW_MAX_PX, 90);
  } catch {
    const name = nameHint?.trim() ? `"${nameHint.trim().slice(0, 120)}"` : "That file";
    throw new Error(`${name} could not be opened as a picture. Try taking a screenshot of it and adding that instead.`);
  }
}

// ---------------------------------------------------------------------------
// Big files for convertToPreview arrive in parts (Vercel caps a request body
// near 4.5 MB): app/api/events/store/image-convert/parts writes each one here,
// and the convert route reads them back, joins them and deletes them.
// ---------------------------------------------------------------------------

/** Every part but the last is at most this. Matches the editor's 3 MB slices. */
export const CONVERT_PART_BYTES = 3 * 1024 * 1024;

export function isUploadId(value: string) {
  return /^[A-Za-z0-9-]{8,64}$/.test(value);
}

export function convertPartKey(uploadId: string, part: number) {
  return `party-store/tmp/convert/${uploadId}/part-${String(part).padStart(5, "0")}`;
}
