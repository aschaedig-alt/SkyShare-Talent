// The temporary pieces of an invoice upload for the party store's "Fill in items
// from an invoice" (his ask, Nov 30 2026: "make sure there aren't any...
// restrictions for uploading").
//
// Vercel refuses a request body over ~4.5 MB, so the browser sends each file in
// parts of PART_BYTES. Each part is its own object under a per-scan folder; the
// scan call reads them back, joins them in memory and deletes every one of them,
// whether the read worked or not. Nothing here is kept.

/** Must match PART_BYTES in components/party-store/StoreInvoiceScan.tsx. */
export const PART_BYTES = 3 * 1024 * 1024;
/** Generous ceilings so a bad request cannot name a million keys. Not a size rule anyone meets. */
export const MAX_FILES = 200;
export const MAX_PARTS = 2000;

const SAFE = /^[A-Za-z0-9_-]{1,64}$/;

export function isSafeId(v: unknown): v is string {
  return typeof v === "string" && SAFE.test(v);
}

export function scanPartKey(storeId: string, scanId: string, file: number, part: number) {
  return `party-store/scan-temp/${storeId}/${scanId}/${file}.part-${String(part).padStart(4, "0")}`;
}

export type ScanUpload = { name: string; type: string; size: number; parts: number };

/** The files the browser says it sent, cleaned. Null when the list is unusable. */
export function readUploads(raw: unknown): ScanUpload[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_FILES) return null;
  const out: ScanUpload[] = [];
  for (const r of raw) {
    const o = (r ?? {}) as Record<string, unknown>;
    const size = typeof o.size === "number" && Number.isInteger(o.size) && o.size >= 0 ? o.size : -1;
    const parts = typeof o.parts === "number" && Number.isInteger(o.parts) && o.parts >= 1 && o.parts <= MAX_PARTS ? o.parts : -1;
    if (size < 0 || parts < 0 || parts !== Math.max(1, Math.ceil(size / PART_BYTES))) return null;
    out.push({
      name: typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 200) : `File ${out.length + 1}`,
      type: typeof o.type === "string" ? o.type.slice(0, 100) : "",
      size,
      parts
    });
  }
  return out;
}

export function allPartKeys(storeId: string, scanId: string, uploads: ScanUpload[]): string[] {
  return uploads.flatMap((u, i) => Array.from({ length: u.parts }, (_, p) => scanPartKey(storeId, scanId, i, p)));
}
