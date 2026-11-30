import { StoreError } from "@/lib/party-store/server";
import { storeAdminRoute } from "@/lib/party-store/http";
import { convertPartKey, convertToPreview, isUploadId } from "@/lib/party-store/item-image";
import { deleteStoredFiles, getFileStorageAdapter } from "@/lib/files/storage-adapter";

export const dynamic = "force-dynamic";
// A large TIFF or a phone photo can take sharp a few seconds.
export const maxDuration = 60;

/**
 * POST - turn a file the browser could not draw (HEIC on Windows, TIFF, odd BMPs)
 * into a JPEG it can, so the person can crop it. Nothing is kept.
 *
 *  - Small file (one part): the raw bytes are the body.
 *  - Big file: the parts went to ./parts first (Vercel caps a request body near
 *    4.5 MB); then POST ?upload=<id>&parts=<n> with no body. The parts are read
 *    back, joined, converted, and deleted whatever happens.
 *
 * The original name rides in the X-File-Name header (URI-encoded), only to word
 * the error.
 */
export async function POST(request: Request) {
  return storeAdminRoute("convert picture", async () => {
    const url = new URL(request.url);
    const uploadId = url.searchParams.get("upload");
    let name: string | null = null;
    try {
      name = decodeURIComponent(request.headers.get("x-file-name") ?? "") || null;
    } catch {
      name = null;
    }

    let bytes: Buffer;
    if (uploadId) {
      const parts = Number(url.searchParams.get("parts"));
      if (!isUploadId(uploadId) || !Number.isInteger(parts) || parts < 1 || parts > 10_000) {
        throw new StoreError("That upload is not readable. Try adding the file again.");
      }
      const keys = Array.from({ length: parts }, (_, i) => convertPartKey(uploadId, i));
      try {
        const adapter = getFileStorageAdapter();
        const pieces: Buffer[] = [];
        for (const key of keys) {
          try {
            pieces.push((await adapter.read(key)).bytes);
          } catch {
            throw new StoreError("Part of the file did not arrive. Try adding it again.");
          }
        }
        bytes = Buffer.concat(pieces);
      } finally {
        await deleteStoredFiles(keys).catch((error) => console.error("Party store: could not clear convert parts", uploadId, error));
      }
    } else {
      bytes = Buffer.from(await request.arrayBuffer());
    }

    let preview: Buffer;
    try {
      preview = await convertToPreview(bytes, name);
    } catch (error) {
      throw new StoreError(error instanceof Error ? error.message : "That file could not be opened as a picture.", 422);
    }
    return new Response(new Uint8Array(preview), {
      headers: { "Content-Type": "image/jpeg", "Content-Length": String(preview.byteLength), "Cache-Control": "no-store" }
    });
  });
}
