import { NextResponse } from "next/server";
import { StoreError } from "@/lib/party-store/server";
import { actorOf, storeAdminRoute } from "@/lib/party-store/http";
import { CONVERT_PART_BYTES, convertPartKey, isUploadId } from "@/lib/party-store/item-image";
import { getFileStorageAdapter } from "@/lib/files/storage-adapter";

export const dynamic = "force-dynamic";

/**
 * POST ?upload=<id>&part=<index> - one slice of a big file headed for
 * ../image-convert, the raw bytes as the body. Held only until the convert
 * route reads it back, which deletes it.
 */
export async function POST(request: Request) {
  return storeAdminRoute("picture upload part", async (user) => {
    const url = new URL(request.url);
    const uploadId = url.searchParams.get("upload") ?? "";
    const part = Number(url.searchParams.get("part"));
    if (!isUploadId(uploadId) || !Number.isInteger(part) || part < 0 || part >= 10_000) {
      throw new StoreError("That part does not belong to an upload. Try adding the file again.");
    }
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > CONVERT_PART_BYTES) {
      throw new StoreError("Part of the file arrived damaged. Try adding it again.");
    }
    await getFileStorageAdapter().write({
      storageKey: convertPartKey(uploadId, part),
      bytes,
      contentType: "application/octet-stream",
      metadata: { source: "party-store-image-convert", uploadedByEmail: actorOf(user) ?? "unknown" }
    });
    return NextResponse.json({ ok: true });
  });
}
