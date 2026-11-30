"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import { Download, ExternalLink, Eye, EyeOff, FileText, ImageIcon, Plus, QrCode, RefreshCw, Trash2, Video } from "lucide-react";
import { Button, Input, buttonClasses } from "@/components/ui";
import { R } from "@/components/reports/report-ui";
import type { PartyPhotoView, PartyPhotosSummary } from "@/lib/party-photos/shared";

// PARTY PHOTOS (his ask, Nov 30 2026): "We need to create a QR code people can
// scan at each continent to upload their phone photos to a shared place."
//
// HR's side: the tables (continents) with their QR codes and a printable table
// tent card for each, then every photo guests sent, by table, with hide and
// zip downloads for the recap video. Guests upload at /christmas/photos/<token>
// with no login (components/party-photos/PhotoUploader.tsx). Photos are served
// only through the auth-checked route below. No all-caps text (his rule here).

const PAGE = 60;

type Zipping = { key: string; volume: number } | null;

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function StationCard({
  storeId,
  station,
  count,
  busy,
  onRename,
  onRegenerate,
  onRemove
}: {
  storeId: string;
  station: PartyPhotosSummary["stations"][number];
  count: number;
  busy: boolean;
  onRename: (name: string) => void;
  onRegenerate: () => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(station.name);
  useEffect(() => setName(station.name), [station.name]);
  const qrBase = `/api/events/store/${storeId}/photos/qr?station=${encodeURIComponent(station.slug)}`;
  const commit = () => {
    if (name.trim() && name.trim() !== station.name) onRename(name.trim());
    else setName(station.name);
  };
  return (
    <div className={clsx(R.tile, "flex gap-3")}>
      {/* The token is in the key, so a new code reloads the picture. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- an auth-checked PNG route */}
      <img
        key={station.token}
        src={`${qrBase}&inline=1&v=${station.token.slice(0, 6)}`}
        alt={`QR code for ${station.name}`}
        loading="lazy"
        className="h-24 w-24 shrink-0 rounded bg-white p-1 ring-1 ring-brand-lea/10 dark:ring-white/10"
      />
      <div className="min-w-0 flex-1 space-y-2">
        <label className="block">
          <span className={R.labelPlain}>Table name</span>
          <Input
            className="mt-0.5"
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
        </label>
        <p className={R.labelPlain}>
          {count} {count === 1 ? "upload" : "uploads"}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <a href={qrBase} className={R.smallButton}>
            <Download className="h-3 w-3" /> QR code
          </a>
          <a href={station.url} target="_blank" rel="noreferrer" className={R.smallButton}>
            <ExternalLink className="h-3 w-3" /> Guest page
          </a>
          <button type="button" className={R.smallButton} disabled={busy} onClick={onRegenerate}>
            <RefreshCw className="h-3 w-3" /> New code
          </button>
          <button type="button" className={R.smallButton} disabled={busy} onClick={onRemove}>
            <Trash2 className="h-3 w-3" /> Remove
          </button>
        </div>
      </div>
    </div>
  );
}

function PhotoTile({ storeId, photo, stationName, busy, onHide }: { storeId: string; photo: PartyPhotoView; stationName: string; busy: boolean; onHide: (hidden: boolean) => void }) {
  const file = `/api/events/store/${storeId}/photos/file/${encodeURIComponent(photo.id)}`;
  const showImage = photo.hasThumb || (!photo.isVideo && !/heic|heif/i.test(photo.contentType));
  return (
    <figure
      className={clsx(
        "flex flex-col overflow-hidden rounded border bg-white transition hover:shadow-glow dark:bg-brand-panel",
        photo.hidden ? "border-dashed border-brand-lea/30 opacity-60 dark:border-white/20" : "border-brand-lea/10 dark:border-white/10"
      )}
    >
      <a href={file} target="_blank" rel="noreferrer" className="relative block aspect-square bg-brand-cloudDancer/60 dark:bg-white/5" title="Open the original">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- an auth-checked route that redirects to a signed link
          <img src={`${file}?thumb=1`} alt={photo.originalName || "Party photo"} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-brand-eden dark:text-brand-edenOnDark">
            {photo.isVideo ? <Video className="h-8 w-8" strokeWidth={1.4} /> : <ImageIcon className="h-8 w-8" strokeWidth={1.4} />}
            <span className="text-xs">{photo.isVideo ? "Video" : "Photo"}, open to view</span>
          </span>
        )}
        {photo.isVideo && showImage ? (
          <span className="absolute bottom-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-lea/80 text-white">
            <Video className="h-3.5 w-3.5" />
          </span>
        ) : null}
      </a>
      <figcaption className="flex items-start justify-between gap-2 px-2 py-1.5">
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-brand-lea dark:text-slate-100">{photo.uploaderName ?? "A guest"}</span>
          <span className="block truncate text-[11px] text-brand-grey dark:text-slate-400">
            {stationName} · {when(photo.uploadedAt)}
          </span>
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => onHide(!photo.hidden)}
          title={photo.hidden ? "Show this photo again" : "Hide from the gallery and the downloads"}
          aria-label={photo.hidden ? "Show this photo again" : "Hide this photo"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-brand-lea/15 text-brand-grey transition hover:text-brand-lea hover:shadow-glow disabled:opacity-50 dark:border-white/10 dark:text-slate-400 dark:hover:text-slate-100"
        >
          {photo.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
      </figcaption>
    </figure>
  );
}

export function PartyPhotosTab({ storeId }: { storeId: string }) {
  const [summary, setSummary] = useState<PartyPhotosSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [showHidden, setShowHidden] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [newName, setNewName] = useState("");
  const [zipping, setZipping] = useState<Zipping>(null);
  const [moreParts, setMoreParts] = useState<{ key: string; volumes: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/store/${storeId}/photos`, { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as PartyPhotosSummary & { message?: string };
      if (!res.ok) throw new Error(body.message ?? "Party photos did not load.");
      setSummary(body);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Party photos did not load.");
    }
  }, [storeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeStation(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/events/store/${storeId}/photos/stations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const next = (await res.json().catch(() => ({}))) as PartyPhotosSummary & { message?: string };
      if (!res.ok) throw new Error(next.message ?? "That did not save.");
      setSummary(next);
      setMessage(done);
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That did not save.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function hide(photo: PartyPhotoView, hidden: boolean) {
    setSummary((s) => (s ? { ...s, photos: s.photos.map((p) => (p.id === photo.id ? { ...p, hidden } : p)) } : s));
    const res = await fetch(`/api/events/store/${storeId}/photos/hide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photoId: photo.id, hidden })
    }).catch(() => null);
    if (!res?.ok) {
      setSummary((s) => (s ? { ...s, photos: s.photos.map((p) => (p.id === photo.id ? { ...p, hidden: !hidden } : p)) } : s));
      setMessage("That did not save. Try again.");
    }
  }

  async function downloadZip(key: string, volume: number) {
    setZipping({ key, volume });
    setMessage(null);
    try {
      const qs = new URLSearchParams({ volume: String(volume) });
      if (key !== "all") qs.set("station", key);
      const res = await fetch(`/api/events/store/${storeId}/photos/zip?${qs}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message ?? "The zip did not build. Try again.");
      }
      if ((res.headers.get("Content-Type") ?? "").includes("application/json")) {
        const body = (await res.json()) as { url: string; filename: string; volumes: number };
        window.location.assign(body.url);
        setMoreParts(body.volumes > 1 ? { key, volumes: body.volumes } : null);
      } else {
        const blob = await res.blob();
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "party-photos.zip";
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "The zip did not build. Try again.");
    } finally {
      setZipping(null);
    }
  }

  const stationNames = useMemo(() => new Map((summary?.stations ?? []).map((s) => [s.slug, s.name])), [summary]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of summary?.photos ?? []) if (!p.hidden) map.set(p.station, (map.get(p.station) ?? 0) + 1);
    return map;
  }, [summary]);
  // Tables removed since their photos arrived still get a filter, so nothing is unreachable.
  const filters = useMemo(() => {
    const listed = (summary?.stations ?? []).map((s) => ({ slug: s.slug, name: s.name }));
    const orphans = [...new Set((summary?.photos ?? []).map((p) => p.station))]
      .filter((slug) => !stationNames.has(slug))
      .map((slug) => ({ slug, name: `${slug} (removed)` }));
    return [...listed, ...orphans];
  }, [summary, stationNames]);

  if (!summary) {
    return (
      <section className={R.panel}>
        <h2 className={R.title}>Party photos</h2>
        <p className={R.lede}>{error ?? "Loading…"}</p>
        {error ? (
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => void load()}>
            Try again
          </Button>
        ) : null}
      </section>
    );
  }

  const visible = summary.photos.filter((p) => !p.hidden);
  const hiddenCount = summary.photos.length - visible.length;
  const videos = visible.filter((p) => p.isVideo).length;
  const named = new Set(visible.map((p) => p.uploaderName?.toLowerCase()).filter(Boolean)).size;
  const inView = summary.photos.filter((p) => (showHidden || !p.hidden) && (filter === "all" || p.station === filter));
  const filterName = filter === "all" ? null : (stationNames.get(filter) ?? filter);
  const zipLabel = (key: string, volume: number) =>
    zipping?.key === key && zipping.volume === volume ? "Building the zip…" : volume > 0 ? `Part ${volume + 1}` : null;

  return (
    <section className={R.panel}>
      <div className={R.header}>
        <div>
          <p className={R.eyebrowPlain}>{summary.eventName ?? "Christmas party"}</p>
          <h2 className={R.title}>Party photos</h2>
          <p className={R.lede}>
            Each table has its own QR code. Guests scan it with their phone camera and send photos and short videos straight from their
            camera roll, with no login. Everything lands here, by table.
          </p>
        </div>
        <div className={R.controls}>
          <a href={`/api/events/store/${storeId}/photos/qr?kind=tents`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
            <FileText className="h-3.5 w-3.5" /> Table cards (PDF)
          </a>
          <Button size="sm" disabled={!visible.length || zipping !== null} onClick={() => void downloadZip("all", 0)}>
            <Download className="h-3.5 w-3.5" /> {zipLabel("all", 0) ?? "Download all"}
          </Button>
        </div>
      </div>

      <div className={R.tiles}>
        <div className={R.tile}>
          <p className={R.labelPlain}>Photos and videos</p>
          <p className={R.tileValue}>{visible.length}</p>
        </div>
        <div className={R.tile}>
          <p className={R.labelPlain}>Videos</p>
          <p className={R.tileValue}>{videos}</p>
        </div>
        <div className={R.tile}>
          <p className={R.labelPlain}>Guests who gave a name</p>
          <p className={R.tileValue}>{named}</p>
        </div>
        <div className={R.tile}>
          <p className={R.labelPlain}>Hidden</p>
          <p className={R.tileValue}>{hiddenCount}</p>
        </div>
      </div>

      {message ? <p className={R.note}>{message}</p> : null}
      {moreParts ? (
        <div className={clsx(R.note, "flex flex-wrap items-center gap-2")}>
          <span>That download is in {moreParts.volumes} parts so each zip stays a manageable size. Part 1 has started; get the rest here:</span>
          {Array.from({ length: moreParts.volumes - 1 }, (_, i) => i + 1).map((v) => (
            <Button key={v} size="sm" variant="secondary" disabled={zipping !== null} onClick={() => void downloadZip(moreParts.key, v)}>
              <Download className="h-3.5 w-3.5" /> {zipLabel(moreParts.key, v) ?? `Part ${v + 1}`}
            </Button>
          ))}
        </div>
      ) : null}

      <div className={R.box}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className={R.listTitle}>Tables</h3>
            <p className={R.labelPlain}>Print the table cards, or download one code. A new code retires the old one, so reprint that card.</p>
          </div>
          <form
            className="flex w-full gap-2 sm:w-auto"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              if (await changeStation({ action: "add", name: newName }, `${newName.trim()} added.`)) setNewName("");
            }}
          >
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New table name" className="min-w-0 flex-1 sm:w-48" disabled={busy} />
            <Button type="submit" size="sm" variant="secondary" disabled={busy || !newName.trim()}>
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </form>
        </div>
        {summary.stations.length ? (
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {summary.stations.map((s) => (
              <StationCard
                key={s.slug}
                storeId={storeId}
                station={s}
                count={counts.get(s.slug) ?? 0}
                busy={busy}
                onRename={(name) => void changeStation({ action: "rename", slug: s.slug, name }, `Renamed to ${name}.`)}
                onRegenerate={() => {
                  if (window.confirm(`Make a new code for ${s.name}? The printed code for this table stops working, so reprint its card.`)) {
                    void changeStation({ action: "regenerate", slug: s.slug }, `${s.name} has a new code. Reprint its card.`);
                  }
                }}
                onRemove={() => {
                  if (window.confirm(`Remove ${s.name}? Its code stops working. Photos already sent from it stay here.`)) {
                    void changeStation({ action: "remove", slug: s.slug }, `${s.name} removed. Its photos are still here.`);
                  }
                }}
              />
            ))}
          </div>
        ) : (
          <p className={R.note}>No tables yet. Add one above.</p>
        )}
      </div>

      <div className={R.box}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={R.listTitle}>
            <QrCode className="mr-1 inline h-4 w-4 align-[-2px] text-brand-gold" />
            Photos{filterName ? ` from ${filterName}` : ""}
          </h3>
          <div className={R.controls}>
            <label className={clsx(R.labelPlain, "inline-flex items-center gap-1.5")}>
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} className="h-4 w-4 accent-brand-gold" />
              Show hidden
            </label>
            {filter !== "all" ? (
              <Button size="sm" variant="secondary" disabled={!(counts.get(filter) ?? 0) || zipping !== null} onClick={() => void downloadZip(filter, 0)}>
                <Download className="h-3.5 w-3.5" /> {zipLabel(filter, 0) ?? "Download this continent"}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1 rounded border border-brand-lea/15 p-0.5 text-xs font-semibold dark:border-white/10">
          {[{ slug: "all", name: "All tables" }, ...filters].map((f) => {
            const n = f.slug === "all" ? visible.length : (counts.get(f.slug) ?? 0);
            return (
              <button
                key={f.slug}
                type="button"
                onClick={() => {
                  setFilter(f.slug);
                  setShown(PAGE);
                }}
                className={clsx(R.segment, filter === f.slug ? R.segmentOn : R.segmentOff)}
              >
                {f.name} <span className="tabular-nums opacity-80">{n}</span>
              </button>
            );
          })}
        </div>

        {inView.length ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {inView.slice(0, shown).map((p) => (
                <PhotoTile key={p.id} storeId={storeId} photo={p} stationName={stationNames.get(p.station) ?? p.station} busy={busy} onHide={(h) => void hide(p, h)} />
              ))}
            </div>
            {inView.length > shown ? (
              <div className="mt-3 text-center">
                <Button size="sm" variant="secondary" onClick={() => setShown((n) => n + PAGE)}>
                  Show more ({inView.length - shown} to go)
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <p className={R.note}>{filterName ? `No photos from ${filterName} yet.` : "No photos yet. They appear here as guests send them."}</p>
        )}
        <div className="mt-3 flex justify-end">
          <Button size="sm" variant="ghost" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>
    </section>
  );
}
