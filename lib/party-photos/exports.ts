import "server-only";
import { Zip, ZipPassThrough } from "fflate";
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  S3Client,
  UploadPartCommand
} from "@aws-sdk/client-s3";
import { qrPng } from "@/lib/exec-hunt/exports";
import { createStoredFileReadUrl, getFileStorageAdapter } from "@/lib/files/storage-adapter";
import { stationUrl, type PhotoRecord } from "@/lib/party-photos/server";
import type { PhotoStation } from "@/lib/party-photos/shared";

// Printables (QR codes, table tent cards) and the zip downloads for HR.
// Every QR URL comes from stationUrl() -> execHuntOrigin(), which never returns
// localhost: a card printed from a laptop must still open on a guest's phone.

const NAVY = rgb(13 / 255, 44 / 255, 67 / 255);
const GOLD = rgb(234 / 255, 170 / 255, 0);
const GREY = rgb(0.4, 0.4, 0.4);
const LETTER: [number, number] = [612, 792];

export function stationQrPng(station: PhotoStation, width = 1024) {
  return qrPng(stationUrl(station.token), width);
}

/** pdf-lib's standard fonts are WinAnsi: keep text to plain ASCII. */
function ascii(text: string) {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "");
}

/**
 * Draws onto one half of a folded table tent. The top half is drawn rotated 180
 * degrees (every point mirrored through the page centre), so once the sheet is
 * folded along the middle both faces read the right way up from either side.
 */
function halfPainter(page: PDFPage, flip: boolean) {
  const [W, H] = LETTER;
  const pt = (x: number, y: number) => (flip ? { x: W - x, y: H - y } : { x, y });
  const rotate = degrees(flip ? 180 : 0);
  return {
    text(text: string, font: PDFFont, size: number, cx: number, y: number, color = NAVY) {
      const clean = ascii(text);
      const p = pt(cx - font.widthOfTextAtSize(clean, size) / 2, y);
      page.drawText(clean, { ...p, size, font, color, rotate });
    },
    image(image: PDFImage, x: number, y: number, w: number, h: number) {
      page.drawImage(image, { ...pt(x, y), width: w, height: h, rotate });
    },
    rect(x: number, y: number, w: number, h: number, opts: { color?: ReturnType<typeof rgb>; borderColor?: ReturnType<typeof rgb>; borderWidth?: number }) {
      const box = flip ? { x: W - x - w, y: H - y - h } : { x, y };
      page.drawRectangle({ ...box, width: w, height: h, ...opts });
    }
  };
}

/** One letter page per table: fold along the dashed line and stand it up. */
export async function tableTentPdf(stations: PhotoStation[], eventTitle: string | null) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Party photos - table tent cards");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = LETTER;
  const half = H / 2;

  for (const station of stations) {
    const page = pdf.addPage(LETTER);
    const png = await pdf.embedPng(await stationQrPng(station, 900));
    page.drawLine({ start: { x: 18, y: half }, end: { x: W - 18, y: half }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7), dashArray: [4, 4] });
    for (const flip of [false, true]) {
      const draw = halfPainter(page, flip);
      const inset = 26;
      draw.rect(inset, inset, W - inset * 2, half - inset * 2, { borderColor: NAVY, borderWidth: 5 });
      draw.rect(inset + 8, inset + 8, W - inset * 2 - 16, half - inset * 2 - 16, { borderColor: GOLD, borderWidth: 1.5 });
      draw.text(eventTitle ?? "SkyShare Christmas Party", font, 11, W / 2, half - inset - 34, GOLD);
      const nameSize = Math.min(34, (W - inset * 2 - 60) / Math.max(1, bold.widthOfTextAtSize(ascii(station.name), 1)));
      draw.text(station.name, bold, nameSize, W / 2, half - inset - 72, NAVY);
      const qr = 190;
      draw.image(png, (W - qr) / 2, inset + 50, qr, qr);
      draw.text("Scan to share your party photos", bold, 15, W / 2, inset + 26, NAVY);
    }
    page.drawText("Fold on the dashed line", { x: W - 120, y: half + 3, size: 6, font, color: GREY });
  }
  return pdf.save();
}

// ---------------------------------------------------------------------------
// Zip downloads
//
// A Vercel response is capped near 4.5 MB, so the zip is never sent through the
// app. It is streamed straight into storage (S3 multipart, ~8 MB in memory at a
// time; each photo is read from S3 as a stream too), then the browser gets a
// short-lived link to it. Photos are stored, not recompressed - they are already
// compressed, and storing keeps it fast. Large sets are split into volumes so no
// single zip outgrows the time a function may run (or the 4 GB plain-zip limit).
// ---------------------------------------------------------------------------

const FLUSH_BYTES = 8 * 1024 * 1024;

function safePart(text: string, max = 50) {
  return (
    text
      .normalize("NFKD")
      .replace(/[^\w .-]+/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max) || "x"
  );
}

const STAMP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Denver",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false
});

function entryName(r: PhotoRecord & { id: string }, stationName: string) {
  const parts = Object.fromEntries(STAMP.formatToParts(new Date(r.uploadedAt)).map((p) => [p.type, p.value]));
  const stamp = `${parts.year}-${parts.month}-${parts.day} ${parts.hour}-${parts.minute}-${parts.second}`;
  const ext = /\.([A-Za-z0-9]{1,8})$/.exec(r.key)?.[1] ?? "bin";
  const who = r.uploaderName ? ` ${safePart(r.uploaderName, 30)}` : "";
  return `${safePart(stationName)}/${stamp}${who} ${r.id.slice(-6)}.${ext}`;
}

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Collects zip output and ships it to S3 in multipart pieces as it grows. */
class S3ZipSink {
  private client = new S3Client({ region: process.env.AWS_REGION ?? "us-east-1" });
  private uploadId: string | null = null;
  private pending: Uint8Array[] = [];
  private pendingBytes = 0;
  private done: { ETag: string; PartNumber: number }[] = [];
  constructor(
    private bucket: string,
    private key: string
  ) {}

  async start() {
    const created = await this.client.send(
      new CreateMultipartUploadCommand({ Bucket: this.bucket, Key: this.key, ContentType: "application/zip", ServerSideEncryption: "AES256" })
    );
    if (!created.UploadId) throw new Error("S3 did not start the multipart upload.");
    this.uploadId = created.UploadId;
  }

  push(chunk: Uint8Array) {
    this.pending.push(chunk);
    this.pendingBytes += chunk.byteLength;
  }

  async maybeFlush(force = false) {
    if (!force && this.pendingBytes < FLUSH_BYTES) return;
    if (this.pendingBytes === 0 && this.done.length > 0) return;
    const PartNumber = this.done.length + 1;
    const result = await this.client.send(
      new UploadPartCommand({ Bucket: this.bucket, Key: this.key, UploadId: this.uploadId!, PartNumber, Body: Buffer.concat(this.pending) })
    );
    if (!result.ETag) throw new Error(`S3 did not confirm part ${PartNumber}.`);
    this.done.push({ ETag: result.ETag, PartNumber });
    this.pending = [];
    this.pendingBytes = 0;
  }

  async finish() {
    await this.maybeFlush(true);
    await this.client.send(
      new CompleteMultipartUploadCommand({ Bucket: this.bucket, Key: this.key, UploadId: this.uploadId!, MultipartUpload: { Parts: this.done } })
    );
  }

  async abort() {
    if (!this.uploadId) return;
    await this.client.send(new AbortMultipartUploadCommand({ Bucket: this.bucket, Key: this.key, UploadId: this.uploadId })).catch(() => undefined);
  }

  /** Read one stored object as a stream of chunks (a long video never sits whole in memory). */
  async *read(key: string): AsyncGenerator<Uint8Array> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!response.Body) throw new Error("S3 object did not include a response body.");
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) yield chunk;
  }
}

export type ZipResult = { filename: string; url: string | null; bytes: Uint8Array | null };

/**
 * Build one volume of a zip. `label` names it ("all" or a station slug); the
 * stored object is overwritten by the next build of the same volume, so the
 * bucket holds at most one copy of each and nothing piles up.
 */
export async function buildPhotoZip(input: {
  eventId: string;
  label: string;
  filenameBase: string;
  records: (PhotoRecord & { id: string })[];
  stationNames: Map<string, string>;
  volume: number;
  volumes: number;
  includeManifest: boolean;
  manifestRecords: (PhotoRecord & { id: string })[];
}): Promise<ZipResult> {
  const suffix = input.volumes > 1 ? ` part ${input.volume + 1} of ${input.volumes}` : "";
  const filename = `${input.filenameBase}${suffix}.zip`;
  const nameOf = (r: PhotoRecord) => input.stationNames.get(r.station) ?? r.station;

  const manifest = input.includeManifest
    ? new TextEncoder().encode(
        [
          ["Table", "Uploaded (UTC)", "Guest name", "Original file name", "Bytes", "Type", "File in zip"],
          ...input.manifestRecords.map((r) => [nameOf(r), r.uploadedAt, r.uploaderName ?? "", r.originalName, r.bytes, r.contentType, entryName(r, nameOf(r))])
        ]
          .map((row) => row.map(csvCell).join(","))
          .join("\r\n") + "\r\n"
      )
    : null;

  const s3 = process.env.FILE_STORAGE_PROVIDER?.toLowerCase() === "s3";
  if (!s3) {
    // Local disk (dev without S3): small enough to build in memory and send back.
    const chunks: Uint8Array[] = [];
    const zip = new Zip((err, chunk) => {
      if (err) throw err;
      chunks.push(chunk);
    });
    const storage = getFileStorageAdapter();
    for (const r of input.records) {
      const entry = new ZipPassThrough(entryName(r, nameOf(r)));
      zip.add(entry);
      try {
        entry.push(new Uint8Array((await storage.read(r.key)).bytes), true);
      } catch {
        entry.push(new Uint8Array(0), true);
      }
    }
    if (manifest) {
      const entry = new ZipPassThrough("photos.csv");
      zip.add(entry);
      entry.push(manifest, true);
    }
    zip.end();
    return { filename, url: null, bytes: Buffer.concat(chunks) };
  }

  const bucket = process.env.S3_CANDIDATE_FILES_BUCKET;
  if (!bucket) throw new Error("S3_CANDIDATE_FILES_BUCKET is required when FILE_STORAGE_PROVIDER=s3.");
  const key = `party-photos/${input.eventId}/_zips/${input.label}-${input.volume + 1}.zip`;
  const sink = new S3ZipSink(bucket, key);
  await sink.start();
  try {
    let zipError: Error | null = null;
    const zip = new Zip((err, chunk) => {
      if (err) zipError = err;
      else sink.push(chunk);
    });
    for (const r of input.records) {
      const entry = new ZipPassThrough(entryName(r, nameOf(r)));
      zip.add(entry);
      try {
        for await (const chunk of sink.read(r.key)) {
          entry.push(chunk);
          await sink.maybeFlush();
        }
      } catch (error) {
        // One unreadable object should not lose the other few hundred.
        console.error(`Party photos zip: ${r.key} unreadable`, error);
      }
      entry.push(new Uint8Array(0), true);
      if (zipError) throw zipError;
      await sink.maybeFlush();
    }
    if (manifest) {
      const entry = new ZipPassThrough("photos.csv");
      zip.add(entry);
      entry.push(manifest, true);
    }
    zip.end();
    if (zipError) throw zipError;
    await sink.finish();
  } catch (error) {
    await sink.abort();
    throw error;
  }
  const url = await createStoredFileReadUrl({ storageKey: key, contentType: "application/zip", filename, expiresInSeconds: 3600 });
  return { filename, url, bytes: null };
}
