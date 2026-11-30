import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deleteStoredFiles, getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { scanInvoice, type ScanFile } from "@/lib/events/invoice-scan";
import { StoreError } from "@/lib/party-store/server";
import { readJson, storeAdminRoute } from "@/lib/party-store/http";
import { allPartKeys, isSafeId, readUploads, scanPartKey, type ScanUpload } from "./parts";

// "Fill in items from an invoice" for the party store (his ask, Nov 30 2026): "I
// want to be able to upload an invoice so that you can get the info, but I really
// want it to be that the items available are just an image of the item." And:
// "make sure there aren't any... restrictions for uploading".
//
// The reading is the stock room's own (lib/events/invoice-scan.ts, scanInvoice):
// every file goes to Claude, which returns each invoice line and where its picture
// is on the mock-up. This route only READS and returns that - it creates nothing.
// The browser crops the pictures and adds the ticked items through the ordinary
// item routes.
//
//   POST   { scanId, files: [{ name, type, size, parts }] }   read the uploaded parts, scan, delete the parts
//   DELETE { scanId, files: [...] }                            delete the parts without scanning (cancelled)
//
// NO TYPE OR SIZE RULES. Files arrive in parts (./parts.ts, ./upload). PDFs and
// PNG/JPEG/WebP go to the reader as they are (a very large picture is shrunk
// first); any other picture - TIFF, GIF, AVIF, SVG... - is turned into a JPEG with
// sharp. A file that still cannot be read gets a sentence naming it.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

/** The reader takes a picture up to about 5 MB and 8000px; shrink anything near that. */
const SHRINK_OVER_BYTES = 3.5 * 1024 * 1024;
const SHRINK_TO_PX = 2400;
/** Previews sent back for pictures the browser may not be able to draw itself. */
const PREVIEW_PX = 1400;
const PREVIEW_BUDGET_BYTES = 2.5 * 1024 * 1024;

// sharp comes with Next (its image optimiser); loaded only when a file needs it.
async function toJpeg(bytes: Buffer, maxPx: number, quality: number): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  return sharp(bytes, { failOn: "none", animated: false })
    .rotate()
    .resize({ width: maxPx, height: maxPx, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality })
    .toBuffer();
}

function kind(bytes: Buffer, upload: ScanUpload): "pdf" | "image/png" | "image/jpeg" | "image/webp" | "other" {
  if (bytes.subarray(0, 1024).includes("%PDF-")) return "pdf";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  // A PDF with junk before its header still says so in its name or type.
  if (upload.type === "application/pdf" || upload.name.toLowerCase().endsWith(".pdf")) return "pdf";
  return "other";
}

function megabytes(n: number) {
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function readableScanError(e: unknown, total: number): string {
  const msg = e instanceof Error ? e.message : "";
  const status = (e as { status?: number } | null)?.status;
  if (status === 413 || /request_too_large|too large|exceeds/i.test(msg)) {
    return `Those files are too much to read in one go (${megabytes(total)} together). Read the invoice with a few mock-ups at a time.`;
  }
  if (status === 529 || status === 503 || /overloaded/i.test(msg)) return "The reader is busy right now. Try again in a minute.";
  // scanInvoice's own messages are written for people; an API error's raw text is not.
  if (msg && !status && !msg.trim().startsWith("{")) return msg;
  return "The files could not be read just now. Try again.";
}

/** POST — read the uploaded files and return what the invoice lists. Creates nothing. */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("invoice scan", async () => {
    const { id } = await ctx.params;
    const body = await readJson(request);
    const scanId = body.scanId;
    const uploads = readUploads(body.files);
    if (!isSafeId(id) || !isSafeId(scanId) || !uploads) throw new StoreError("Choose the invoice and its mock-ups, then try again.");
    const keys = allPartKeys(id, scanId, uploads);

    try {
      const store = await prisma.partyStore.findUnique({ where: { id }, select: { id: true } });
      if (!store) throw new StoreError("That store no longer exists.", 404);

      const storage = getFileStorageAdapter();
      const files: ScanFile[] = [];
      const previews: Record<number, string> = {};
      let previewBytes = 0;
      let total = 0;
      for (const [i, u] of uploads.entries()) {
        const pieces: Buffer[] = [];
        for (let p = 0; p < u.parts; p++) {
          const got = await storage.read(scanPartKey(id, scanId, i, p)).catch(() => null);
          if (!got) throw new StoreError(`${u.name} did not finish uploading. Add it again.`);
          pieces.push(got.bytes);
        }
        const bytes = Buffer.concat(pieces);
        if (bytes.byteLength !== u.size) throw new StoreError(`${u.name} did not arrive whole. Add it again.`);
        if (!bytes.byteLength) throw new StoreError(`${u.name} is empty. Choose it again, or leave it out.`);
        total += bytes.byteLength;

        const k = kind(bytes, u);
        if (k === "pdf") {
          files.push({ name: u.name, type: "application/pdf", bytes });
          continue;
        }
        if (k !== "other") {
          // Already a type the reader takes; shrink only if it is near the reader's own limit.
          if (bytes.byteLength <= SHRINK_OVER_BYTES) {
            files.push({ name: u.name, type: k, bytes });
            continue;
          }
          const small = await toJpeg(bytes, SHRINK_TO_PX, 85).catch(() => null);
          files.push(small ? { name: u.name, type: "image/jpeg", bytes: small } : { name: u.name, type: k, bytes });
          continue;
        }
        // Anything else: try it as a picture.
        const jpeg = await toJpeg(bytes, SHRINK_TO_PX, 85).catch(() => null);
        if (!jpeg) {
          throw new StoreError(`${u.name} could not be opened as a PDF or a picture. Save or print it as a PDF and add that instead.`);
        }
        files.push({ name: u.name, type: "image/jpeg", bytes: jpeg });
        // The browser crops pictures out of its own drawing of each file, and it may
        // not be able to draw this kind (TIFF in most browsers), so send a copy it can.
        const preview = await toJpeg(bytes, PREVIEW_PX, 78).catch(() => null);
        if (preview && previewBytes + preview.byteLength <= PREVIEW_BUDGET_BYTES) {
          previewBytes += preview.byteLength;
          previews[i] = `data:image/jpeg;base64,${preview.toString("base64")}`;
        }
      }

      let result;
      try {
        result = await scanInvoice(files);
      } catch (e) {
        throw new StoreError(readableScanError(e, total));
      }
      return NextResponse.json({ ok: true, result, previews });
    } finally {
      // Nothing from the upload is kept, worked or not.
      await deleteStoredFiles(keys).catch((err: unknown) => console.error("Party store: invoice scan cleanup:", err));
    }
  });
}

/** DELETE — the upload was cancelled before reading: remove its parts. */
export async function DELETE(request: Request, ctx: Ctx) {
  return storeAdminRoute("invoice scan discard", async () => {
    const { id } = await ctx.params;
    const body = await readJson(request);
    const uploads = readUploads(body.files);
    if (!isSafeId(id) || !isSafeId(body.scanId) || !uploads) return NextResponse.json({ ok: true });
    await deleteStoredFiles(allPartKeys(id, body.scanId, uploads));
    return NextResponse.json({ ok: true });
  });
}
