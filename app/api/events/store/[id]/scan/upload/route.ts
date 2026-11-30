import { NextResponse } from "next/server";
import { getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { StoreError } from "@/lib/party-store/server";
import { actorOf, storeAdminRoute } from "@/lib/party-store/http";
import { MAX_FILES, MAX_PARTS, PART_BYTES, isSafeId, scanPartKey } from "../parts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST ?scan=<id>&file=<n>&part=<n> — one part of one invoice file, raw bytes as
 * the body. Stored as a temporary object that the scan call reads and deletes
 * (see ../parts.ts). Writes no database rows.
 */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("invoice upload part", async (user) => {
    const { id } = await ctx.params;
    const url = new URL(request.url);
    const scanId = url.searchParams.get("scan");
    const file = Number(url.searchParams.get("file"));
    const part = Number(url.searchParams.get("part"));
    if (!isSafeId(id) || !isSafeId(scanId) || !Number.isInteger(file) || file < 0 || file >= MAX_FILES || !Number.isInteger(part) || part < 0 || part >= MAX_PARTS) {
      throw new StoreError("That upload part was not addressed properly. Try again.");
    }
    const bytes = Buffer.from(await request.arrayBuffer());
    // The browser cuts parts at PART_BYTES; anything bigger did not come from it.
    if (bytes.byteLength > PART_BYTES) throw new StoreError("That upload part was larger than expected. Try again.");
    await getFileStorageAdapter().write({
      storageKey: scanPartKey(id, scanId, file, part),
      bytes,
      contentType: "application/octet-stream",
      metadata: { source: "party-store-invoice-scan", storeId: id, uploadedByEmail: actorOf(user) ?? "unknown" }
    });
    return NextResponse.json({ ok: true });
  });
}
