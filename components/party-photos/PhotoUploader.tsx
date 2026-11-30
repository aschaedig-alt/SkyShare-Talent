"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, RotateCcw, Video } from "lucide-react";
import { FESTIVE } from "@/components/exec-hunt/FestiveShell";
import { PHOTO_BUTTON } from "@/components/party-photos/PhotoShell";
import { PARTY_PHOTOS_NAME_KEY, PHOTO_NAME_MAX, PHOTO_PART_BYTES } from "@/lib/party-photos/shared";

// The guest's side of party photo uploads. Phone first, no login. Everything the
// phone picks is sent as it is - no type or size is refused - in 3 MB parts
// (lib/party-photos/upload.ts explains why). The phone also draws a small JPEG
// preview when it can decode the file, purely so HR's gallery loads quickly; when
// it cannot (an HEIC on some phones, an odd video) the original still goes up.

type Status = "waiting" | "sending" | "done" | "failed";
type Item = { id: string; file: File; status: Status; sent: number; error?: string };

const PARALLEL_FILES = 2;
const THUMB_EDGE = 480;
const VIDEO_EXT = /\.(mov|mp4|m4v|3gp|3g2|webm|avi|mkv|hevc|mts)$/i;

function randomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function readName() {
  try {
    return localStorage.getItem(PARTY_PHOTOS_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveName(name: string) {
  try {
    if (name.trim()) localStorage.setItem(PARTY_PHOTOS_NAME_KEY, name.trim());
    else localStorage.removeItem(PARTY_PHOTOS_NAME_KEY);
  } catch {
    // Private browsing: the name just is not remembered.
  }
}

function sizeLabel(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const isVideo = (file: File) => file.type.startsWith("video/") || VIDEO_EXT.test(file.name);

function canvasToJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  const scale = Math.min(1, THUMB_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.75));
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

/** A small preview, or null when this phone cannot draw the file. Never throws. */
async function makePreview(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    if (isVideo(file)) {
      return await withTimeout(
        new Promise<Blob | null>((resolve) => {
          const video = document.createElement("video");
          video.muted = true;
          video.playsInline = true;
          video.preload = "auto";
          video.onerror = () => resolve(null);
          video.onloadeddata = () => {
            video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
          };
          video.onseeked = () => {
            if (!video.videoWidth) return resolve(null);
            canvasToJpeg(video, video.videoWidth, video.videoHeight).then(resolve, () => resolve(null));
          };
          video.src = url;
        }),
        6000,
        null
      );
    }
    return await withTimeout(
      new Promise<Blob | null>((resolve) => {
        // An <img> applies the photo's EXIF rotation, so the preview is upright.
        const img = new Image();
        img.onerror = () => resolve(null);
        img.onload = () => {
          if (!img.naturalWidth) return resolve(null);
          canvasToJpeg(img, img.naturalWidth, img.naturalHeight).then(resolve, () => resolve(null));
        };
        img.src = url;
      }),
      8000,
      null
    );
  } catch {
    return null;
  } finally {
    // Give a still-running decode a moment before the URL goes.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

class FatalUpload extends Error {}

/** One POST with upload progress. Resolves on 2xx; throws FatalUpload when retrying cannot help. */
function sendPart(url: string, body: Blob, onProgress: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = "That did not go through.";
      try {
        message = (JSON.parse(xhr.responseText) as { message?: string }).message ?? message;
      } catch {
        // keep the plain message
      }
      const error = xhr.status === 404 ? new FatalUpload(message) : new Error(message);
      (error as Error & { retryAfter?: number }).retryAfter = Number(xhr.getResponseHeader("Retry-After")) || 0;
      reject(error);
    };
    xhr.onerror = () => reject(new Error("The connection dropped."));
    xhr.ontimeout = () => reject(new Error("The connection timed out."));
    xhr.timeout = 120_000;
    xhr.send(body);
  });
}

async function withRetries<T>(run: () => Promise<T>, attempts = 5): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await run();
    } catch (error) {
      if (error instanceof FatalUpload) throw error;
      last = error;
      const after = (error as { retryAfter?: number }).retryAfter ?? 0;
      await new Promise((r) => setTimeout(r, Math.max(after * 1000, 1000 * 2 ** i)));
    }
  }
  throw last;
}

export function PhotoUploader({ token, stationName }: { token: string; stationName: string }) {
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [showPicker, setShowPicker] = useState(true);
  const queue = useRef<Item[]>([]);
  const active = useRef(0);
  const nameRef = useRef("");
  const chooseRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = readName();
    setName(saved);
    nameRef.current = saved;
  }, []);

  const update = useCallback((id: string, patch: Partial<Item>) => {
    setItems((all) => all.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const upload = useCallback(
    async (item: Item) => {
      const { file } = item;
      const uploadId = item.id;
      const parts = Math.max(1, Math.ceil(file.size / PHOTO_PART_BYTES));
      const base = `/api/christmas/photos/part?t=${encodeURIComponent(token)}&u=${uploadId}`;
      update(item.id, { status: "sending", sent: 0, error: undefined });
      try {
        const preview = await makePreview(file);
        for (let p = 0; p < parts; p++) {
          const start = p * PHOTO_PART_BYTES;
          const piece = file.slice(start, Math.min(file.size, start + PHOTO_PART_BYTES));
          await withRetries(() => sendPart(`${base}&p=${p}`, piece, (loaded) => update(item.id, { sent: start + loaded })));
          update(item.id, { sent: Math.min(file.size, start + piece.size) });
        }
        let hasThumb = false;
        if (preview && preview.size > 0 && preview.size <= PHOTO_PART_BYTES) {
          try {
            await withRetries(() => sendPart(`${base}&p=thumb`, preview, () => undefined), 2);
            hasThumb = true;
          } catch {
            // The preview is only for HR's gallery; the photo goes up regardless.
          }
        }
        await withRetries(async () => {
          const res = await fetch("/api/christmas/photos/finish", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              token,
              uploadId,
              size: file.size,
              parts,
              name: file.name,
              type: file.type,
              uploaderName: nameRef.current.trim() || null,
              hasThumb
            })
          });
          if (res.ok) return;
          const message = ((await res.json().catch(() => ({}))) as { message?: string }).message ?? "That did not go through.";
          if (res.status === 404) throw new FatalUpload(message);
          const error = new Error(message) as Error & { retryAfter?: number };
          error.retryAfter = Number(res.headers.get("Retry-After")) || 0;
          throw error;
        });
        update(item.id, { status: "done", sent: file.size });
      } catch (error) {
        update(item.id, { status: "failed", error: error instanceof Error ? error.message : "That did not go through." });
      }
    },
    [token, update]
  );

  const pump = useCallback(() => {
    while (active.current < PARALLEL_FILES && queue.current.length) {
      const next = queue.current.shift()!;
      active.current += 1;
      void upload(next).finally(() => {
        active.current -= 1;
        pump();
      });
    }
  }, [upload]);

  const add = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const fresh: Item[] = Array.from(files).map((file) => ({ id: randomId(), file, status: "waiting", sent: 0 }));
      setItems((all) => [...all, ...fresh]);
      queue.current.push(...fresh);
      setShowPicker(false);
      pump();
    },
    [pump]
  );

  const retry = (item: Item) => {
    update(item.id, { status: "waiting", sent: 0, error: undefined });
    queue.current.push(item);
    pump();
  };

  const busy = items.some((it) => it.status === "waiting" || it.status === "sending");
  const doneCount = items.filter((it) => it.status === "done").length;
  const failed = items.filter((it) => it.status === "failed");

  // Leaving mid-upload loses what has not gone yet: ask first.
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const pickers = (
    <>
      <input
        ref={chooseRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="sr-only"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );

  const nameField = (
    <label className="block">
      <span className={FESTIVE.label}>Your name (optional)</span>
      <input
        className={`mt-1 ${FESTIVE.input}`}
        value={name}
        maxLength={PHOTO_NAME_MAX}
        autoComplete="name"
        placeholder="So we know who took them"
        onChange={(e) => {
          setName(e.target.value);
          nameRef.current = e.target.value;
        }}
        onBlur={() => saveName(name)}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      {pickers}

      {showPicker || items.length === 0 ? (
        <section className={`${FESTIVE.card} space-y-4`}>
          <p className="text-center text-base">
            Pick any photos or short videos from your phone. They go straight to the party album for the {stationName} table, and HR
            will use them in the recap video.
          </p>
          {nameField}
          <button type="button" className={PHOTO_BUTTON.big} onClick={() => chooseRef.current?.click()}>
            <ImagePlus className="h-6 w-6" aria-hidden />
            Choose photos
          </button>
          <button type="button" className={PHOTO_BUTTON.second} onClick={() => cameraRef.current?.click()}>
            <Camera className="h-5 w-5" aria-hidden />
            Take a photo
          </button>
          {items.length > 0 ? (
            <button type="button" className={`w-full ${FESTIVE.ghostButton}`} onClick={() => setShowPicker(false)}>
              Back to my uploads
            </button>
          ) : null}
        </section>
      ) : (
        <>
          {!busy && failed.length === 0 ? (
            <section className={`${FESTIVE.card} text-center`}>
              <p className="text-4xl" aria-hidden>
                🎉
              </p>
              <p className="mt-2 text-xl font-bold">Thank you!</p>
              <p className="mt-1 text-base">
                {doneCount} {doneCount === 1 ? "photo" : "photos"} shared from {stationName}.
              </p>
            </section>
          ) : (
            <section className={`${FESTIVE.card} text-center`}>
              <p className="text-lg font-bold">
                {busy ? `Sending ${items.length - doneCount - failed.length} of ${items.length}…` : `${failed.length} did not go through`}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {busy ? "Keep this page open until they finish." : "Tap Try again on each one below."}
              </p>
            </section>
          )}

          <button type="button" className={PHOTO_BUTTON.big} onClick={() => setShowPicker(true)}>
            <ImagePlus className="h-6 w-6" aria-hidden />
            Add more
          </button>

          <ul className={`${FESTIVE.card} divide-y divide-slate-200 !p-0 dark:divide-white/10`}>
            {items.map((item) => {
              const pct = item.file.size ? Math.round((item.sent / item.file.size) * 100) : item.status === "done" ? 100 : 0;
              return (
                <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-brand-lea/10 text-brand-lea dark:bg-white/10 dark:text-brand-sweet">
                    {item.status === "done" ? (
                      <Check className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-label="Sent" />
                    ) : isVideo(item.file) ? (
                      <Video className="h-5 w-5" aria-hidden />
                    ) : (
                      <ImagePlus className="h-5 w-5" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{item.file.name || "Photo"}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {sizeLabel(item.file.size)}
                      {item.status === "sending" ? ` · ${pct}%` : item.status === "waiting" ? " · waiting" : item.status === "done" ? " · sent" : ""}
                    </span>
                    {item.status === "sending" || item.status === "waiting" ? (
                      <span className="mt-1 block h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-white/10">
                        <span className="block h-full bg-brand-gold transition-all" style={{ width: `${pct}%` }} />
                      </span>
                    ) : null}
                    {item.status === "failed" ? <span className="mt-0.5 block text-xs text-red-600 dark:text-red-400">{item.error}</span> : null}
                  </span>
                  {item.status === "failed" ? (
                    <button type="button" className={FESTIVE.ghostButton} onClick={() => retry(item)}>
                      <RotateCcw className="mr-1 inline h-4 w-4" aria-hidden />
                      Try again
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
