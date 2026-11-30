"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { FileText, Upload, X } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { R } from "@/components/reports/report-ui";
import type { ScanResult, ScannedItem } from "@/lib/events/invoice-scan-shared";

// "Fill in items from an invoice" for the party store. His ask, Nov 30 2026: "I
// want to be able to upload an invoice so that you can get the info, but I really
// want it to be that the items available are just an image of the item." And:
// "Make sure we can send it as a PDF, and make sure there aren't any...
// restrictions for uploading... because that's a real pain."
//
// So: any file, any size, as many at once as he likes. Each file goes up in parts
// of PART_BYTES (Vercel refuses a request body over ~4.5 MB) to temporary storage;
// the scan route reads them with the stock room's own invoice reader
// (lib/events/invoice-scan.ts) and deletes them. Nothing is made until "Add".
//
// THE PICTURES ARE CROPPED HERE, from this browser's own drawing of the mock-up
// page, using the box the reader returned - the same approach (and the same
// helpers, copied) as the stock room's components/events/InvoiceScanModal.tsx.

/** Must match PART_BYTES in app/api/events/store/[id]/scan/parts.ts. */
const PART_BYTES = 3 * 1024 * 1024;
const NATIVE_IMAGE = new Set(["image/png", "image/jpeg", "image/webp"]);

const FIELD =
  "w-full min-w-0 rounded border border-brand-lea/20 bg-white px-2 py-1.5 text-base text-brand-lea outline-none transition placeholder:text-brand-grey focus:border-brand-gold disabled:opacity-60 sm:text-sm dark:border-white/10 dark:bg-brand-field dark:text-slate-100";

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const dollars = (n: number) => `$${n.toFixed(2)}`;
const isPdf = (f: File) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");

// ---------------------------------------------------------------------------
// Drawing and cropping (copied from components/events/InvoiceScanModal.tsx).

// pdf.js from /public/vendor, loaded outside the bundle, as the stock room does.
type PdfJsViewport = { width: number; height: number };
type PdfJsPage = {
  getViewport: (opts: { scale: number }) => PdfJsViewport;
  render: (opts: { canvasContext: CanvasRenderingContext2D; canvas: HTMLCanvasElement; viewport: PdfJsViewport }) => { promise: Promise<void> };
};
type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (params: { data: ArrayBuffer }) => { promise: Promise<{ getPage: (n: number) => Promise<PdfJsPage> }> };
};
async function loadPdfJs(): Promise<PdfJsModule> {
  // @ts-expect-error Public PDF.js bundle is served from /public/vendor for browser-only rendering.
  const pdfjsLib = (await import(/* webpackIgnore: true */ "/vendor/pdfjs/pdf.min.mjs")) as PdfJsModule;
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  return pdfjsLib;
}

function loadImage(src: string, label: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Could not open ${label}.`));
    el.src = src;
  });
}

/** The first page of a PDF, or a picture (a File or a data: URL), drawn onto a canvas. */
async function renderFirstPage(source: File | string, label: string): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw pictures.");
  if (typeof source !== "string" && isPdf(source)) {
    const pdfjs = await loadPdfJs();
    const pdf = await pdfjs.getDocument({ data: await source.arrayBuffer() }).promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, 1600 / base.width) });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, canvas, viewport }).promise;
    return canvas;
  }
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    const img = await loadImage(url, label);
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    return canvas;
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

/** Cut the box out of the page, at most 1000px on its long side, as a JPEG. */
function crop(page: HTMLCanvasElement, raw: { x: number; y: number; w: number; h: number }): Promise<Blob | null> {
  // A little margin: the boxes come back snug (stock room, checked Nov 25 2026).
  const pad = 0.03;
  const x = Math.max(0, raw.x - pad);
  const y = Math.max(0, raw.y - pad);
  const box = { x, y, w: Math.min(1 - x, raw.w + 2 * pad), h: Math.min(1 - y, raw.h + 2 * pad) };
  const sx = Math.round(box.x * page.width);
  const sy = Math.round(box.y * page.height);
  const sw = Math.max(1, Math.round(box.w * page.width));
  const sh = Math.max(1, Math.round(box.h * page.height));
  const scale = Math.min(1, 1000 / Math.max(sw, sh));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(sw * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(page, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return new Promise((resolve) => out.toBlob((b) => resolve(b), "image/jpeg", 0.86));
}

/**
 * A picture the reader does not take directly (an iPad's HEIC, a BMP, a GIF) is
 * turned into a JPEG here when this browser can draw it - Safari draws HEIC, which
 * the server cannot. Anything it cannot draw goes up as it is and the server tries.
 */
async function browserFriendly(f: File): Promise<File> {
  if (isPdf(f) || NATIVE_IMAGE.has(f.type)) return f;
  if (!f.type && /\.(png|jpe?g|webp)$/i.test(f.name)) return f;
  const looksLikePicture = f.type.startsWith("image/") || /\.(heic|heif|bmp|gif|tiff?|avif|jfif|svg)$/i.test(f.name);
  if (!looksLikePicture) return f;
  const url = URL.createObjectURL(f);
  try {
    const img = await loadImage(url, f.name);
    const scale = Math.min(1, 2400 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return f;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.88));
    if (!blob) return f;
    return new File([blob], `${f.name.replace(/\.[^.]+$/, "") || "picture"}.jpg`, { type: "image/jpeg" });
  } catch {
    return f;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function newScanId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

async function messageOf(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  return data.message || fallback;
}

/** Remove uploaded parts that will never be read (the dialog closed, or the upload failed). */
async function discard(sid: string, pending: { scanId: string; files: Upload[] }) {
  await fetch(`/api/events/store/${encodeURIComponent(sid)}/scan`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(pending),
    keepalive: true
  }).catch(() => undefined);
}

// ---------------------------------------------------------------------------

type Phase = "choose" | "upload" | "read" | "review" | "add" | "done";
type RowState = { kind: "idle" } | { kind: "working"; text: string } | { kind: "added"; text: string } | { kind: "failed"; text: string };
type Row = { item: ScannedItem; include: boolean; name: string; priceText: string; qtyText: string; state: RowState; problem: string | null };
type Upload = { name: string; type: string; size: number; parts: number };

export function StoreInvoiceScan({
  storeId,
  open,
  onClose,
  onAdded
}: {
  storeId: string;
  open: boolean;
  onClose: () => void;
  onAdded: (count: number) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-3xl" title="Fill in items from an invoice">
      {open ? <ScanBody storeId={storeId} onClose={onClose} onAdded={onAdded} /> : null}
    </Modal>
  );
}

function ScanBody({ storeId, onClose, onAdded }: { storeId: string; onClose: () => void; onAdded: (count: number) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [phase, setPhase] = useState<Phase>("choose");
  const [progress, setProgress] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [pictures, setPictures] = useState<Record<number, { blob: Blob; url: string }>>({});
  const [dragging, setDragging] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Uploaded parts not yet read: removed if the dialog closes before the scan does it.
  const pendingUpload = useRef<{ scanId: string; files: Upload[] } | null>(null);
  const alive = useRef(true);

  useEffect(() => () => Object.values(pictures).forEach((p) => URL.revokeObjectURL(p.url)), [pictures]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const left = pendingUpload.current;
      if (left) void discard(storeId, left);
    };
  }, [storeId]);

  const total = files.reduce((n, f) => n + f.size, 0);
  const busy = phase === "upload" || phase === "read" || phase === "add";

  function addFiles(list: FileList | File[] | null) {
    const picked = Array.from(list ?? []);
    if (!picked.length) return;
    setFiles((cur) => [...cur, ...picked]);
    setError(null);
  }

  async function sendPart(url: string, body: Blob, label: string) {
    let lastError = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/octet-stream" }, body }).catch(() => null);
      if (res?.ok) return;
      lastError = res ? await messageOf(res, "") : "the connection dropped";
    }
    throw new Error(`${label} did not upload${lastError ? ` (${lastError})` : ""}. Try again.`);
  }

  async function readFiles() {
    setError(null);
    setPhase("upload");
    setProgress("Getting the files ready…");
    const scanId = newScanId();
    let uploads: Upload[] = [];
    try {
      const ready = await Promise.all(files.map((f) => browserFriendly(f)));
      uploads = ready.map((f) => ({ name: f.name, type: f.type, size: f.size, parts: Math.max(1, Math.ceil(f.size / PART_BYTES)) }));
      pendingUpload.current = { scanId, files: uploads };
      const allBytes = ready.reduce((n, f) => n + f.size, 0) || 1;
      let sent = 0;
      for (const [i, f] of ready.entries()) {
        for (let p = 0; p < uploads[i].parts; p++) {
          if (!alive.current) return;
          setProgress(`Uploading ${f.name}${uploads[i].parts > 1 ? ` (part ${p + 1} of ${uploads[i].parts})` : ""} · ${Math.round((sent / allBytes) * 100)}% of ${size(allBytes)}`);
          const piece = f.slice(p * PART_BYTES, Math.min(f.size, (p + 1) * PART_BYTES));
          const url = `/api/events/store/${encodeURIComponent(storeId)}/scan/upload?scan=${encodeURIComponent(scanId)}&file=${i}&part=${p}`;
          await sendPart(url, piece, f.name);
          sent += piece.size;
        }
      }

      if (!alive.current) return;
      setPhase("read");
      setProgress("Reading the invoice… this takes a minute or two.");
      const res = await fetch(`/api/events/store/${encodeURIComponent(storeId)}/scan`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ scanId, files: uploads })
      });
      // The scan route deletes the parts whatever happens.
      pendingUpload.current = null;
      const data = (await res.json().catch(() => ({}))) as { message?: string; result?: ScanResult; previews?: Record<string, string> };
      if (!res.ok || !data.result) throw new Error(data.message || "The invoice could not be read. Try again.");
      if (!alive.current) return;

      setProgress("Cutting out the pictures…");
      const scan = data.result;
      const pages = new Map<number, HTMLCanvasElement | null>();
      const pics: Record<number, { blob: Blob; url: string }> = {};
      const drawNotes: string[] = [];
      for (const [i, it] of scan.items.entries()) {
        if (it.pictureFile === null || !it.pictureBox) continue;
        const fileIndex = it.pictureFile;
        if (!pages.has(fileIndex)) {
          const source = data.previews?.[String(fileIndex)] ?? ready[fileIndex];
          const label = ready[fileIndex]?.name ?? `file ${fileIndex + 1}`;
          pages.set(
            fileIndex,
            source
              ? await renderFirstPage(source, label).catch(() => {
                  drawNotes.push(`The pictures in ${label} could not be drawn in this browser, so those items have no picture yet.`);
                  return null;
                })
              : null
          );
        }
        const page = pages.get(fileIndex);
        if (!page) continue;
        const blob = await crop(page, it.pictureBox).catch(() => null);
        if (blob) pics[i] = { blob, url: URL.createObjectURL(blob) };
      }
      if (!alive.current) return;
      setPictures(pics);
      setResult({ ...scan, notes: [...scan.notes, ...drawNotes] });
      setRows(
        scan.items.map((item) => ({
          item,
          include: true,
          name: item.name.slice(0, 120),
          priceText: item.unitPrice !== null ? item.unitPrice.toFixed(2) : "",
          qtyText: item.quantity !== null && item.quantity >= 0 ? String(Math.floor(item.quantity)) : "",
          state: { kind: "idle" },
          problem: null
        }))
      );
      setPhase("review");
      setProgress("");
    } catch (e) {
      const left = pendingUpload.current;
      pendingUpload.current = null;
      if (left) void discard(storeId, left);
      if (!alive.current) return;
      setError(e instanceof Error ? e.message : "The invoice could not be read. Try again.");
      setPhase("choose");
      setProgress("");
    }
  }

  const patch = (i: number, p: Partial<Row>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const toAdd = useMemo(() => rows.filter((r) => r.include && r.state.kind !== "added").length, [rows]);

  function checkRow(r: Row): string | null {
    if (!r.name.trim()) return "Give it a name.";
    const price = r.priceText.replace(/[$,\s]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(price)) return "Say what we charge, in dollars (0 is fine).";
    if (r.qtyText.trim() && !/^\d+$/.test(r.qtyText.trim())) return "How many we have is a whole number, or leave it blank.";
    return null;
  }

  async function addItems() {
    // Check every ticked row first, so nothing is half-added because of a typo further down.
    const problems = rows.map((r) => (r.include && r.state.kind !== "added" ? checkRow(r) : null));
    setRows((cur) => cur.map((r, i) => ({ ...r, problem: problems[i] })));
    if (problems.some(Boolean)) {
      setError("Some rows need a fix first - see the notes on them.");
      return;
    }
    setError(null);
    setPhase("add");
    let added = 0;
    let failed = 0;
    let noPicture = 0;
    for (const [i, r] of rows.entries()) {
      if (!r.include || r.state.kind === "added") continue;
      patch(i, { state: { kind: "working", text: "Adding…" } });
      const quantity = r.qtyText.trim() ? Number.parseInt(r.qtyText.trim(), 10) : null;
      const price = Number(r.priceText.replace(/[$,\s]/g, ""));
      try {
        const res = await fetch(`/api/events/store/${encodeURIComponent(storeId)}/items`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: r.name.trim().slice(0, 120), price, quantity })
        });
        if (!res.ok) throw new Error(await messageOf(res, "It could not be added."));
        added++;
        const data = (await res.json().catch(() => ({}))) as { id?: unknown };
        const itemId = typeof data.id === "string" && data.id ? data.id : null;
        const pic = pictures[i];
        if (!pic) {
          patch(i, { include: false, state: { kind: "added", text: "Added, with no picture." } });
          noPicture++;
          continue;
        }
        if (!itemId) {
          patch(i, { include: false, state: { kind: "added", text: "Added, but the reply did not say which item it made, so its picture was not attached. Add the picture from the item list." } });
          noPicture++;
          continue;
        }
        patch(i, { state: { kind: "working", text: "Attaching the picture…" } });
        const form = new FormData();
        form.append("file", pic.blob, "item.jpg");
        const img = await fetch(`/api/events/store/items/${encodeURIComponent(itemId)}/image`, { method: "POST", body: form }).catch(() => null);
        if (img?.ok) {
          patch(i, { include: false, state: { kind: "added", text: "Added, with its picture." } });
        } else {
          const why = img ? await messageOf(img, "") : "the connection dropped";
          patch(i, { include: false, state: { kind: "added", text: `Added, but its picture did not attach${why ? ` (${why})` : ""}. Add it from the item list.` } });
          noPicture++;
        }
      } catch (e) {
        failed++;
        patch(i, { state: { kind: "failed", text: e instanceof Error ? e.message : "It could not be added." } });
      }
    }
    const parts = [`Added ${added} ${added === 1 ? "item" : "items"}.`];
    if (noPicture) parts.push(`${noPicture} without a picture.`);
    if (failed) parts.push(`${failed} could not be added - see the rows marked below; they are still ticked, so Add tries them again.`);
    setSummary(parts.join(" "));
    setPhase(failed ? "review" : "done");
    onAdded(added);
  }

  const supplierLine = result
    ? [result.supplier.name ?? "Supplier not named", result.invoiceDate ? `invoice of ${result.invoiceDate}` : null].filter(Boolean).join(" · ")
    : "";

  return (
    <div className="p-4 text-left sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={R.eyebrowPlain}>Party store</p>
          <h2 className={R.title}>Fill in items from an invoice</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 shrink-0 rounded p-2 text-brand-grey transition hover:text-brand-lea hover:shadow-glow dark:text-slate-400 dark:hover:text-slate-100"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <p className={R.lede}>
        Add the supplier&apos;s invoice and the mock-ups that came with it - PDFs, photos, anything, as many as you like. Each line on the invoice becomes an item with its
        picture cut from the mock-up. Nothing is added until you check the list and click Add.
      </p>

      {phase === "choose" || phase === "upload" || phase === "read" ? (
        <>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!busy) addFiles(e.dataTransfer.files);
            }}
            className={clsx(
              "mt-4 rounded border-2 border-dashed p-4 text-center transition",
              dragging ? "border-brand-gold bg-brand-gold/10 shadow-glow" : "border-brand-lea/20 dark:border-white/15"
            )}
          >
            <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={busy}>
              <Upload className="h-4 w-4" aria-hidden /> Choose files
            </Button>
            <p className={clsx(R.labelPlain, "mt-2")}>or drop them here</p>
          </div>

          {files.length ? (
            <ul className="mt-3 space-y-1 text-sm text-brand-lea dark:text-slate-200">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-brand-grey dark:text-slate-400" aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{f.name}</span>
                  <span className={clsx(R.labelPlain, "shrink-0")}>{size(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                    disabled={busy}
                    aria-label={`Remove ${f.name}`}
                    className="shrink-0 rounded p-1.5 text-brand-grey transition hover:text-brand-lea hover:shadow-glow disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
              <li className={clsx(R.labelPlain, "pt-1")}>
                {files.length} {files.length === 1 ? "file" : "files"}, {size(total)} together
              </li>
            </ul>
          ) : null}

          {progress ? (
            <p className={clsx(R.note)} role="status" aria-live="polite">
              {progress}
            </p>
          ) : null}
        </>
      ) : null}

      {result && (phase === "review" || phase === "add" || phase === "done") ? (
        <>
          <div className={R.note}>
            <span className={R.strong}>{supplierLine}</span>
            {result.notes.length ? (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-amber-800 dark:text-amber-300">
                {result.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>
          {rows.length === 0 ? <p className={clsx(R.labelPlain, "mt-3")}>No items were found in those files.</p> : null}
          <ul className="mt-3 space-y-3">
            {rows.map((r, i) => {
              const pic = pictures[i];
              const locked = r.state.kind === "added" || phase === "add";
              return (
                <li
                  key={i}
                  className={clsx(
                    "rounded border p-3",
                    r.include || r.state.kind === "added" ? "border-brand-lea/15 dark:border-white/10" : "border-dashed border-brand-lea/15 opacity-60 dark:border-white/10"
                  )}
                >
                  <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
                    <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded bg-white ring-1 ring-brand-lea/10 sm:h-28 sm:w-28 dark:ring-white/10">
                      {pic ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a local blob: URL, not a remote image
                        <img src={pic.url} alt={`Picture of ${r.name}`} className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="px-1 text-center text-xs text-brand-grey">No picture</span>
                      )}
                    </div>
                    <div className="min-w-0 space-y-2">
                      <label className="flex items-start gap-2 text-sm font-semibold text-brand-lea dark:text-slate-100">
                        <input
                          type="checkbox"
                          checked={r.include}
                          disabled={locked}
                          onChange={(e) => patch(i, { include: e.target.checked, problem: null })}
                          className="mt-0.5 h-5 w-5 shrink-0 accent-brand-lea"
                        />
                        <span className="min-w-0">{r.state.kind === "added" ? "Added to the store" : "Add this item"}</span>
                      </label>
                      <label className="grid gap-0.5">
                        <span className={R.labelPlain}>Name</span>
                        <input className={FIELD} value={r.name} maxLength={120} disabled={locked} onChange={(e) => patch(i, { name: e.target.value, problem: null })} />
                      </label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="grid content-start gap-0.5">
                          <span className={R.labelPlain}>
                            What we charge ($){r.item.unitPrice !== null ? ` - invoice says ${dollars(r.item.unitPrice)} each` : ""}
                          </span>
                          <input
                            className={FIELD}
                            inputMode="decimal"
                            value={r.priceText}
                            disabled={locked}
                            onChange={(e) => patch(i, { priceText: e.target.value.replace(/[^\d.]/g, ""), problem: null })}
                          />
                        </label>
                        <label className="grid content-start gap-0.5">
                          <span className={R.labelPlain}>
                            How many we have (optional){r.item.quantity !== null ? ` - invoice says ${r.item.quantity}` : ""}
                          </span>
                          <input
                            className={FIELD}
                            inputMode="numeric"
                            placeholder="Blank = not counted"
                            value={r.qtyText}
                            disabled={locked}
                            onChange={(e) => patch(i, { qtyText: e.target.value.replace(/[^\d]/g, ""), problem: null })}
                          />
                        </label>
                      </div>
                      {r.problem ? <p className="text-sm font-medium text-red-700 dark:text-red-300">{r.problem}</p> : null}
                      {r.state.kind !== "idle" ? (
                        <p
                          className={clsx(
                            "text-sm",
                            r.state.kind === "failed" ? "font-medium text-red-700 dark:text-red-300" : r.state.kind === "added" ? "text-brand-eden dark:text-brand-sweet" : R.muted
                          )}
                          role="status"
                        >
                          {r.state.text}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {summary ? <p className={clsx(R.note, R.strong)}>{summary}</p> : null}
      {error ? <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300">{error}</p> : null}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          {phase === "done" ? "Close" : "Cancel"}
        </Button>
        {phase === "choose" || phase === "upload" || phase === "read" ? (
          <Button onClick={() => void readFiles()} disabled={!files.length || busy}>
            {phase === "upload" ? "Uploading…" : phase === "read" ? "Reading the invoice…" : "Read the invoice"}
          </Button>
        ) : null}
        {phase === "review" || phase === "add" ? (
          <Button onClick={() => void addItems()} disabled={!toAdd || phase === "add"}>
            {phase === "add" ? "Adding…" : `Add ${toAdd} ${toAdd === 1 ? "item" : "items"}`}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
