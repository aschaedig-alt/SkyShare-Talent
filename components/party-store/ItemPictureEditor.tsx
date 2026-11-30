"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { Camera, ImagePlus, Loader2, Minus, Plus } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { R } from "@/components/reports/report-ui";

// The picture for a party-store item, cropped square in the browser.
//
// His rule, Nov 30 2026: no "you can't have this file type or this size" - "a real
// pain". So nothing here refuses a file by type or size. It tries, in order:
//   1. the browser itself (createImageBitmap, then <img>) - JPEG, PNG, WebP, GIF,
//      AVIF, and HEIC on an iPad/Mac;
//   2. a PDF (supplier mock-ups): page 1 drawn with pdf.js, a page picker when
//      there are more;
//   3. HEIC the browser cannot draw (Windows): heic2any (an npm dependency), imported on demand;
//   4. the server (sharp): TIFF, BMP oddities, anything else - uploaded in 3 MB
//      parts when big, since Vercel caps a request body near 4.5 MB.
// Only when all of those fail does it say, in one sentence, that the file could
// not be opened, and suggest a screenshot.
//
// The crop happens here, so only the finished 1000x1000 JPEG is uploaded.

const OUTPUT_PX = 1000;
const OUTPUT_QUALITY = 0.88;
const PDF_LONG_SIDE = 2000;
const PART_BYTES = 3 * 1024 * 1024; // lib/party-store/item-image.ts CONVERT_PART_BYTES
const MAX_VIEW = 420;
const COULD_NOT_OPEN =
  "This file could not be opened as a picture. Try taking a screenshot of it and adding the screenshot instead.";

// ---------------------------------------------------------------------------
// Client helpers other screens call.
// ---------------------------------------------------------------------------

async function failure(response: Response, fallback: string): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return new Error(typeof body?.message === "string" && body.message ? body.message : fallback);
}

/** Save a cropped JPEG as the item's picture (replacing any old one). */
export async function uploadItemPicture(itemId: string, jpeg: Blob): Promise<void> {
  const form = new FormData();
  form.append("file", jpeg, "picture.jpg");
  const response = await fetch(`/api/events/store/items/${encodeURIComponent(itemId)}/image`, { method: "POST", body: form });
  if (!response.ok) throw await failure(response, "The picture could not be saved. Try again.");
}

/** Take the picture off an item. */
export async function removeItemPicture(itemId: string): Promise<void> {
  const response = await fetch(`/api/events/store/items/${encodeURIComponent(itemId)}/image`, { method: "DELETE" });
  if (!response.ok) throw await failure(response, "The picture could not be removed. Try again.");
}

// ---------------------------------------------------------------------------
// Decoding.
// ---------------------------------------------------------------------------

type Picture = { image: CanvasImageSource; w: number; h: number; release?: () => void };

async function decodeInBrowser(blob: Blob): Promise<Picture | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      if (bitmap.width > 0 && bitmap.height > 0) return { image: bitmap, w: bitmap.width, h: bitmap.height, release: () => bitmap.close() };
      bitmap.close();
    } catch {
      // Try <img> next - older Safari refuses the options object, and some
      // formats (SVG) only decode through an element.
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) return null;
    // Copy it onto a canvas so the object URL can be let go.
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return { image: canvas, w: canvas.width, h: canvas.height };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// pdf.js from /public/vendor, loaded outside the bundle - the same setup as
// components/events/InvoiceScanModal.tsx and components/imports/ImportActionCards.tsx
// (importing react-pdf on demand failed in the browser there).
type PdfJsViewport = { width: number; height: number };
type PdfJsPage = {
  getViewport: (opts: { scale: number }) => PdfJsViewport;
  render: (opts: { canvasContext: CanvasRenderingContext2D; canvas: HTMLCanvasElement; viewport: PdfJsViewport }) => { promise: Promise<void> };
};
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfJsPage>; destroy?: () => Promise<void> };
type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (params: { data: ArrayBuffer }) => { promise: Promise<PdfDoc> };
};
async function loadPdfJs(): Promise<PdfJsModule> {
  // @ts-expect-error Public PDF.js bundle is served from /public/vendor for browser-only rendering.
  const pdfjsLib = (await import(/* webpackIgnore: true */ "/vendor/pdfjs/pdf.min.mjs")) as PdfJsModule;
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  return pdfjsLib;
}

async function renderPdfPage(pdf: PdfDoc, pageNumber: number): Promise<Picture> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(8, PDF_LONG_SIDE / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw pictures.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  return { image: canvas, w: canvas.width, h: canvas.height };
}

function looksLikePdf(file: File, head: Uint8Array) {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf") ||
    (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) // %PDF
  );
}

function looksLikeHeic(file: File, head: Uint8Array) {
  if (/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) return true;
  const ftyp = String.fromCharCode(...head.slice(4, 12));
  return /^ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(ftyp);
}

type Heic2Any = (opts: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]>;
/** heic2any is an npm dependency, loaded only when a HEIC needs it (it is ~1 MB). No third-party script at runtime. */
async function loadHeic2Any(): Promise<Heic2Any> {
  const mod = (await import("heic2any")) as unknown as { default?: Heic2Any } & Heic2Any;
  return (mod.default ?? mod) as Heic2Any;
}

async function decodeHeic(file: File): Promise<Picture | null> {
  try {
    const heic2any = await loadHeic2Any();
    const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
    const blob = Array.isArray(out) ? out[0] : out;
    return blob ? await decodeInBrowser(blob) : null;
  } catch {
    return null;
  }
}

function randomId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The server (sharp) turns what the browser cannot draw into a JPEG. Big files go in parts. */
async function convertOnServer(file: File): Promise<Blob> {
  const headers = { "X-File-Name": encodeURIComponent(file.name || "file") };
  let response: Response;
  if (file.size <= PART_BYTES) {
    response = await fetch("/api/events/store/image-convert", { method: "POST", body: file, headers });
  } else {
    const uploadId = randomId();
    const parts = Math.ceil(file.size / PART_BYTES);
    for (let part = 0; part < parts; part += 1) {
      const slice = file.slice(part * PART_BYTES, Math.min(file.size, (part + 1) * PART_BYTES));
      const sent = await fetch(`/api/events/store/image-convert/parts?upload=${uploadId}&part=${part}`, { method: "POST", body: slice });
      if (!sent.ok) throw await failure(sent, COULD_NOT_OPEN);
    }
    response = await fetch(`/api/events/store/image-convert?upload=${uploadId}&parts=${parts}`, { method: "POST", headers });
  }
  if (!response.ok) throw await failure(response, COULD_NOT_OPEN);
  return response.blob();
}

// ---------------------------------------------------------------------------
// Crop geometry. Kept in IMAGE terms (the image point at the frame's centre and
// a zoom relative to "whole picture fits"), so the frame can change size - a
// phone rotating, the dialog resizing - without the crop moving.
// ---------------------------------------------------------------------------

type View = { cx: number; cy: number; k: number };

function fitView(p: Picture): View {
  return { cx: p.w / 2, cy: p.h / 2, k: 1 };
}
function fillK(p: Picture) {
  return Math.max(p.w, p.h) / Math.min(p.w, p.h);
}
function kRange(p: Picture) {
  return { min: 0.5, max: Math.max(8, fillK(p) * 10) };
}
function scaleFor(p: Picture, k: number, frame: number) {
  return (frame / Math.max(p.w, p.h)) * k;
}
function clampView(p: Picture, v: View): View {
  const { min, max } = kRange(p);
  return {
    k: Math.min(max, Math.max(min, v.k)),
    cx: Math.min(p.w, Math.max(0, v.cx)),
    cy: Math.min(p.h, Math.max(0, v.cy))
  };
}
/** Zoom to k, keeping the image point under (px, py) - frame coordinates - where it is. */
function zoomAbout(p: Picture, v: View, k: number, px: number, py: number, frame: number): View {
  const s = scaleFor(p, v.k, frame);
  const ix = v.cx + (px - frame / 2) / s;
  const iy = v.cy + (py - frame / 2) / s;
  const next = clampView(p, { ...v, k });
  const s2 = scaleFor(p, next.k, frame);
  return clampView(p, { k: next.k, cx: ix - (px - frame / 2) / s2, cy: iy - (py - frame / 2) / s2 });
}

function draw(ctx: CanvasRenderingContext2D, p: Picture, v: View, size: number) {
  const s = scaleFor(p, v.k, size);
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(p.image, size / 2 - v.cx * s, size / 2 - v.cy * s, p.w * s, p.h * s);
  ctx.restore();
}

function renderOutput(p: Picture, v: View): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_PX;
  canvas.height = OUTPUT_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("This browser cannot draw pictures."));
  draw(ctx, p, v, OUTPUT_PX);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be made. Try again."))), "image/jpeg", OUTPUT_QUALITY)
  );
}

// ---------------------------------------------------------------------------
// The dialog.
// ---------------------------------------------------------------------------

type Stage = "pick" | "loading" | "crop";

export function ItemPictureEditor({
  open,
  onClose,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  onSave: (jpeg: Blob) => Promise<void> | void;
}) {
  const [stage, setStage] = useState<Stage>("pick");
  const [loadingText, setLoadingText] = useState("Opening the picture...");
  const [picture, setPicture] = useState<Picture | null>(null);
  const [view, setView] = useState<View>({ cx: 0, cy: 0, k: 1 });
  const [openError, setOpenError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [touch, setTouch] = useState(false);
  const [pdf, setPdf] = useState<{ doc: PdfDoc; page: number } | null>(null);
  const [frame, setFrame] = useState(320);

  const fileInput = useRef<HTMLInputElement | null>(null);
  const cameraInput = useRef<HTMLInputElement | null>(null);
  const frameBox = useRef<HTMLDivElement | null>(null);
  const viewport = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const attempt = useRef(0);
  const pictureRef = useRef<Picture | null>(null);
  const pdfRef = useRef<PdfDoc | null>(null);

  useEffect(() => {
    setTouch(typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true);
  }, []);

  const setPictureSafe = useCallback((next: Picture | null) => {
    pictureRef.current?.release?.();
    pictureRef.current = next;
    setPicture(next);
  }, []);

  const closePdf = useCallback(() => {
    const doc = pdfRef.current;
    pdfRef.current = null;
    setPdf(null);
    doc?.destroy?.().catch(() => undefined);
  }, []);

  // Start clean every time the dialog opens; let go of the picture when it closes.
  useEffect(() => {
    if (open) {
      setStage("pick");
      setOpenError(null);
      setSaveError(null);
      setSaving(false);
      return;
    }
    attempt.current += 1;
    setPictureSafe(null);
    closePdf();
  }, [open, setPictureSafe, closePdf]);

  useEffect(
    () => () => {
      pictureRef.current?.release?.();
      pdfRef.current?.destroy?.().catch(() => undefined);
    },
    []
  );

  const show = useCallback(
    (next: Picture) => {
      setPictureSafe(next);
      setView(fitView(next));
      setStage("crop");
    },
    [setPictureSafe]
  );

  const openFile = useCallback(
    async (file: File) => {
      const mine = ++attempt.current;
      const stale = () => mine !== attempt.current;
      setOpenError(null);
      setSaveError(null);
      setStage("loading");
      setLoadingText("Opening the picture...");
      closePdf();
      try {
        const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());

        if (looksLikePdf(file, head)) {
          try {
            setLoadingText("Drawing the PDF...");
            const pdfjs = await loadPdfJs();
            const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
            if (stale()) {
              doc.destroy?.().catch(() => undefined);
              return;
            }
            const first = await renderPdfPage(doc, 1);
            if (stale()) return;
            pdfRef.current = doc;
            setPdf({ doc, page: 1 });
            show(first);
            return;
          } catch {
            // Not a PDF pdf.js can read after all - carry on with the others.
          }
        }

        const inBrowser = await decodeInBrowser(file);
        if (stale()) return inBrowser?.release?.();
        if (inBrowser) return show(inBrowser);

        if (looksLikeHeic(file, head)) {
          setLoadingText("Converting the iPhone photo...");
          const heic = await decodeHeic(file);
          if (stale()) return heic?.release?.();
          if (heic) return show(heic);
        }

        setLoadingText(file.size > PART_BYTES ? "Uploading the file to convert it..." : "Converting the file...");
        const converted = await convertOnServer(file);
        if (stale()) return;
        const fromServer = await decodeInBrowser(converted);
        if (stale()) return fromServer?.release?.();
        if (fromServer) return show(fromServer);
        throw new Error(COULD_NOT_OPEN);
      } catch (error) {
        if (stale()) return;
        // Whatever the server said is one plain sentence too; a network failure is not.
        const message = error instanceof Error && error.message && !/fetch|network/i.test(error.message) ? error.message : COULD_NOT_OPEN;
        setOpenError(message);
        setStage("pick");
      }
    },
    [closePdf, show]
  );

  const choosePdfPage = useCallback(
    async (page: number) => {
      const doc = pdfRef.current;
      if (!doc || page < 1 || page > doc.numPages) return;
      const mine = ++attempt.current;
      setStage("loading");
      setLoadingText(`Drawing page ${page}...`);
      try {
        const next = await renderPdfPage(doc, page);
        if (mine !== attempt.current) return;
        setPdf({ doc, page });
        show(next);
      } catch {
        if (mine !== attempt.current) return;
        setOpenError(`Page ${page} of the PDF could not be drawn. Try another page or a screenshot.`);
        setStage("crop");
      }
    },
    [show]
  );

  // Paste from the clipboard, anywhere while the dialog is open.
  useEffect(() => {
    if (!open) return;
    const onPaste = (event: ClipboardEvent) => {
      const items = Array.from(event.clipboardData?.items ?? []);
      const file = items.find((item) => item.kind === "file")?.getAsFile();
      if (!file) return;
      event.preventDefault();
      void openFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, openFile]);

  // The crop frame is as wide as the dialog allows, up to MAX_VIEW.
  useEffect(() => {
    const box = frameBox.current;
    if (!box || stage !== "crop") return;
    const measure = () => setFrame(Math.max(160, Math.min(MAX_VIEW, Math.floor(box.clientWidth))));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [stage]);

  // Redraw the frame and the preview whenever anything moves.
  useEffect(() => {
    if (stage !== "crop" || !picture) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = Math.round(frame * dpr);
      canvas.height = Math.round(frame * dpr);
      const ctx = canvas.getContext("2d");
      if (ctx) draw(ctx, picture, view, canvas.width);
    }
    const preview = previewRef.current;
    if (preview) {
      const px = Math.round(96 * dpr);
      preview.width = px;
      preview.height = px;
      const ctx = preview.getContext("2d");
      if (ctx) draw(ctx, picture, view, px);
    }
  }, [stage, picture, view, frame]);

  // --- pan and zoom: pointer events, so a mouse, a finger and a pen all work ---
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number } | null>(null);

  const localPoint = (clientX: number, clientY: number) => {
    const rect = viewport.current?.getBoundingClientRect();
    return rect ? { x: clientX - rect.left, y: clientY - rect.top } : { x: frame / 2, y: frame / 2 };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!picture) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!picture) return;
    const last = pointers.current.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, now);
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current.dist > 0 && dist > 0) {
        const ratio = dist / pinch.current.dist;
        const mid = localPoint((a.x + b.x) / 2, (a.y + b.y) / 2);
        setView((v) => zoomAbout(picture, v, v.k * ratio, mid.x, mid.y, frame));
      }
      pinch.current = { dist };
      return;
    }
    const dx = now.x - last.x;
    const dy = now.y - last.y;
    setView((v) => {
      const s = scaleFor(picture, v.k, frame);
      return clampView(picture, { ...v, cx: v.cx - dx / s, cy: v.cy - dy / s });
    });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  // Wheel zoom needs a non-passive listener to stop the page scrolling under it.
  useEffect(() => {
    const el = viewport.current;
    if (!el || !picture || stage !== "crop") return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0015));
      setView((v) => zoomAbout(picture, v, v.k * factor, event.clientX - rect.left, event.clientY - rect.top, frame));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [picture, stage, frame]);

  const zoomBy = (factor: number) => {
    if (!picture) return;
    setView((v) => zoomAbout(picture, v, v.k * factor, frame / 2, frame / 2, frame));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!picture) return;
    const step = event.shiftKey ? 50 : 10;
    const nudge = (dx: number, dy: number) =>
      setView((v) => {
        const s = scaleFor(picture, v.k, frame);
        return clampView(picture, { ...v, cx: v.cx + dx / s, cy: v.cy + dy / s });
      });
    switch (event.key) {
      case "ArrowLeft":
        nudge(-step, 0);
        break;
      case "ArrowRight":
        nudge(step, 0);
        break;
      case "ArrowUp":
        nudge(0, -step);
        break;
      case "ArrowDown":
        nudge(0, step);
        break;
      case "+":
      case "=":
        zoomBy(1.15);
        break;
      case "-":
      case "_":
        zoomBy(1 / 1.15);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const save = async () => {
    if (!picture || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const blob = await renderOutput(picture, view);
      await onSave(blob);
    } catch (error) {
      setSaveError(error instanceof Error && error.message ? error.message : "The picture could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void openFile(file);
  };

  const range = picture ? kRange(picture) : { min: 0.5, max: 8 };
  const sliderValue = Math.log(view.k);

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-lg" busy={saving} title="Item picture">
      <div className="pr-8">
        <h2 className={R.title}>Item picture</h2>
        <p className={R.lede}>Add a photo, a screenshot or a PDF, then move and zoom it until the square looks right.</p>
      </div>

      {/* Any file at all - the hint is only a hint. */}
      <input ref={fileInput} type="file" className="sr-only" tabIndex={-1} aria-label="Choose a file" onChange={onInputChange} />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label="Take a photo"
        onChange={onInputChange}
      />

      {stage === "pick" && (
        <div
          className={clsx(
            "mt-4 flex flex-col items-center gap-3 rounded border-2 border-dashed px-4 py-8 text-center transition",
            dragOver
              ? "border-brand-gold bg-brand-gold/10"
              : "border-brand-lea/20 bg-brand-cloudDancer/45 dark:border-white/15 dark:bg-white/5"
          )}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            const file = event.dataTransfer.files?.[0];
            if (file) void openFile(file);
          }}
        >
          <ImagePlus className="h-8 w-8 text-brand-eden dark:text-brand-sweet" aria-hidden />
          <p className="text-sm text-brand-grey dark:text-slate-400">
            {touch ? "Choose a picture or PDF, or take a photo." : "Drop a picture or PDF here, paste one, or choose a file."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => fileInput.current?.click()}>Choose a file</Button>
            {touch && (
              <Button variant="secondary" onClick={() => cameraInput.current?.click()}>
                <Camera className="h-4 w-4" aria-hidden />
                Take a photo
              </Button>
            )}
          </div>
          <p className={R.labelPlain}>Photos, screenshots and supplier PDFs all work.</p>
        </div>
      )}

      {stage === "loading" && (
        <div className="mt-4 flex items-center justify-center gap-2 rounded border border-brand-lea/10 px-4 py-12 text-sm text-brand-grey dark:border-white/10 dark:text-slate-400" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {loadingText}
        </div>
      )}

      {openError && (
        <p className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300" role="alert">
          {openError}
        </p>
      )}

      {stage === "crop" && picture && (
        <div className="mt-4">
          <div ref={frameBox} className="w-full">
            <div
              ref={viewport}
              role="application"
              aria-roledescription="crop area"
              aria-label="Crop area. Drag to move the picture, pinch or scroll to zoom. Arrow keys nudge it; plus and minus zoom."
              tabIndex={0}
              onKeyDown={onKeyDown}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="relative mx-auto cursor-grab touch-none select-none overflow-hidden rounded ring-1 ring-brand-lea/20 active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-brand-gold dark:ring-white/15"
              style={{ width: frame, height: frame }}
            >
              <canvas ref={canvasRef} className="block h-full w-full" aria-hidden />
              {/* Thirds, to help line it up. */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden>
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="border border-white/25" />
                ))}
              </div>
            </div>
          </div>

          {pdf && pdf.doc.numPages > 1 && (
            <div className="mt-3 flex items-center justify-center gap-2">
              <label htmlFor="item-picture-pdf-page" className={R.labelPlain}>
                PDF page
              </label>
              <select
                id="item-picture-pdf-page"
                className={R.select}
                value={pdf.page}
                onChange={(event) => void choosePdfPage(Number(event.target.value))}
              >
                {Array.from({ length: pdf.doc.numPages }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Page {i + 1} of {pdf.doc.numPages}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => zoomBy(1 / 1.2)}
              className="shrink-0 rounded border border-brand-lea/20 p-1.5 text-brand-lea transition hover:shadow-glow dark:border-white/10 dark:text-slate-100"
            >
              <Minus className="h-4 w-4" aria-hidden />
            </button>
            <input
              type="range"
              aria-label="Zoom"
              min={Math.log(range.min)}
              max={Math.log(range.max)}
              step={0.01}
              value={sliderValue}
              onChange={(event) => {
                const k = Math.exp(Number(event.target.value));
                setView((v) => zoomAbout(picture, v, k, frame / 2, frame / 2, frame));
              }}
              className="min-w-0 flex-1 accent-brand-lea dark:accent-brand-gold"
            />
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => zoomBy(1.2)}
              className="shrink-0 rounded border border-brand-lea/20 p-1.5 text-brand-lea transition hover:shadow-glow dark:border-white/10 dark:text-slate-100"
            >
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setView(fitView(picture))} aria-label="Fit: show the whole picture">
                Fit
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setView({ cx: picture.w / 2, cy: picture.h / 2, k: fillK(picture) })}
                aria-label="Fill: fill the square"
              >
                Fill
              </Button>
              <Button size="sm" variant="ghost" onClick={() => fileInput.current?.click()}>
                Choose a different picture
              </Button>
              {touch && (
                <Button size="sm" variant="ghost" onClick={() => cameraInput.current?.click()}>
                  Take a photo
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className={R.labelPlain}>Preview</span>
              <canvas
                ref={previewRef}
                className="h-24 w-24 rounded ring-1 ring-brand-lea/15 dark:ring-white/15"
                role="img"
                aria-label="Preview of the cropped picture"
              />
            </div>
          </div>
        </div>
      )}

      {saveError && (
        <p className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300" role="alert">
          {saveError}
        </p>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={stage !== "crop" || !picture || saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {saving ? "Saving..." : "Save picture"}
        </Button>
      </div>
    </Modal>
  );
}
