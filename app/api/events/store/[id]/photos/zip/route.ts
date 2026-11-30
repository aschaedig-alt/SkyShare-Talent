import { NextResponse } from "next/server";
import { photoAdminRoute } from "@/lib/party-photos/http";
import { PhotoError, eventName, getStations, listPhotoRecords } from "@/lib/party-photos/server";
import { planVolumes } from "@/lib/party-photos/shared";
import { buildPhotoZip } from "@/lib/party-photos/exports";

// ADMIN - "Download all" / "Download this continent". GET ?station=<slug>
// (omit for every table) &volume=<0-based>. Hidden photos are left out. The zip is
// streamed into storage and the answer is { url, filename, volumes } - a
// short-lived signed link - because a Vercel response cannot carry it (see
// lib/party-photos/exports.ts). Without S3 (local disk) the zip itself is the answer.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return photoAdminRoute("zip", id, async ({ eventId }) => {
    const url = new URL(request.url);
    const slug = url.searchParams.get("station");
    const [stations, all, title] = await Promise.all([getStations(eventId), listPhotoRecords(eventId), eventName(eventId)]);
    const visible = all
      .filter((r) => !r.hidden)
      .sort((a, b) => a.station.localeCompare(b.station) || a.uploadedAt.localeCompare(b.uploadedAt));
    const records = slug ? visible.filter((r) => r.station === slug) : visible;
    if (records.length === 0) throw new PhotoError("No photos to download yet.", 404);
    const volumes = planVolumes(records);
    const volume = Math.max(0, Math.min(volumes.length - 1, Number(url.searchParams.get("volume")) || 0));
    const stationNames = new Map(stations.map((s) => [s.slug, s.name]));
    const base = `${title ?? "Party"} photos${slug ? ` - ${stationNames.get(slug) ?? slug}` : ""}`.replace(/[^\w .-]+/g, "").trim();

    const result = await buildPhotoZip({
      eventId,
      label: slug ?? "all",
      filenameBase: base || "party-photos",
      records: volumes[volume],
      stationNames,
      volume,
      volumes: volumes.length,
      includeManifest: volume === 0,
      manifestRecords: records
    });
    if (result.url) return NextResponse.json({ url: result.url, filename: result.filename, volumes: volumes.length });
    return new NextResponse(new Uint8Array(result.bytes!), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "private, no-store"
      }
    });
  });
}
