import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { execHuntOrigin } from "@/lib/exec-hunt/server";
import {
  DEFAULT_STATIONS,
  PHOTO_NAME_MAX,
  STATION_NAME_MAX,
  partyPhotosGuestPath,
  planVolumes,
  type PartyPhotoView,
  type PartyPhotosSummary,
  type PhotoStation
} from "@/lib/party-photos/shared";

// PARTY PHOTO UPLOADS - stations, tokens and photo records. No schema of its own:
//
//   WorkspaceSetting scope "party-photos", key "stations:<eventId>"
//       { stations: [{ slug, name, token }] } - one row per event, edited by HR.
//   WorkspaceSetting scope "party-photos", key "<eventId>:<photoId>"
//       one row PER PHOTO, so two phones finishing at the same moment create two
//       rows and never read-modify-write a shared list.
//
// The slug is permanent (it is in every stored file's path); renaming a station
// changes only its name. The token is what the printed QR carries, so the upload
// URL cannot be guessed from the continent name; a new token retires the old code.

export const PHOTO_SCOPE = "party-photos";

export class PhotoError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{16,64}$/;
const ID_SHAPE = /^[A-Za-z0-9_-]{1,80}$/;

export function isPhotoToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_SHAPE.test(value);
}

export function isSafePhotoId(value: unknown): value is string {
  return typeof value === "string" && ID_SHAPE.test(value);
}

function newToken() {
  return randomBytes(18).toString("base64url");
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "station"
  );
}

function uniqueSlug(name: string, taken: Set<string>) {
  const base = slugify(name);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

function cleanName(raw: unknown, max: number) {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

// ---------------------------------------------------------------------------
// Stations
// ---------------------------------------------------------------------------

const stationsKey = (eventId: string) => `stations:${eventId}`;

function parseStations(valueJson: string | null | undefined): PhotoStation[] {
  if (!valueJson) return [];
  try {
    const parsed = JSON.parse(valueJson) as { stations?: unknown };
    if (!Array.isArray(parsed.stations)) return [];
    return parsed.stations.flatMap((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return typeof o.slug === "string" && typeof o.name === "string" && isPhotoToken(o.token)
        ? [{ slug: o.slug, name: o.name, token: o.token }]
        : [];
    });
  } catch {
    return [];
  }
}

/**
 * The event's stations. With seed, a missing row is created with the seven
 * continents (two HR tabs opening at once: the second create loses the unique
 * race and simply reads the first one's row).
 */
export async function getStations(eventId: string, { seed = false } = {}): Promise<PhotoStation[]> {
  const row = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: PHOTO_SCOPE, key: stationsKey(eventId) } } });
  if (row || !seed) return parseStations(row?.valueJson);
  const taken = new Set<string>();
  const stations = DEFAULT_STATIONS.map((name) => {
    const slug = uniqueSlug(name, taken);
    taken.add(slug);
    return { slug, name, token: newToken() };
  });
  try {
    await prisma.workspaceSetting.create({ data: { scope: PHOTO_SCOPE, key: stationsKey(eventId), valueJson: JSON.stringify({ stations }) } });
    return stations;
  } catch {
    const again = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: PHOTO_SCOPE, key: stationsKey(eventId) } } });
    return parseStations(again?.valueJson);
  }
}

async function saveStations(eventId: string, stations: PhotoStation[]) {
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: PHOTO_SCOPE, key: stationsKey(eventId) } },
    create: { scope: PHOTO_SCOPE, key: stationsKey(eventId), valueJson: JSON.stringify({ stations }) },
    update: { valueJson: JSON.stringify({ stations }) }
  });
  tokenCache.clear();
}

export type StationAction =
  | { action: "add"; name: unknown }
  | { action: "rename"; slug: unknown; name: unknown }
  | { action: "remove"; slug: unknown }
  | { action: "regenerate"; slug: unknown };

export async function changeStations(eventId: string, change: StationAction): Promise<PhotoStation[]> {
  const stations = await getStations(eventId, { seed: true });
  const find = (slug: unknown) => {
    const station = stations.find((s) => s.slug === slug);
    if (!station) throw new PhotoError("That table is not in the list any more. Reload and try again.", 404);
    return station;
  };
  switch (change.action) {
    case "add": {
      const name = cleanName(change.name, STATION_NAME_MAX);
      if (!name) throw new PhotoError("Give the table a name.");
      const slug = uniqueSlug(name, new Set(stations.map((s) => s.slug)));
      stations.push({ slug, name, token: newToken() });
      break;
    }
    case "rename": {
      const name = cleanName(change.name, STATION_NAME_MAX);
      if (!name) throw new PhotoError("Give the table a name.");
      find(change.slug).name = name;
      break;
    }
    case "remove": {
      const station = find(change.slug);
      stations.splice(stations.indexOf(station), 1);
      break;
    }
    case "regenerate": {
      find(change.slug).token = newToken();
      break;
    }
    default:
      throw new PhotoError("Unknown change.");
  }
  await saveStations(eventId, stations);
  return stations;
}

// A token is looked up on every upload part, so the answer is kept for a few
// seconds per warm instance. A regenerated token stops working within that window
// on other instances (and at once on this one).
const TOKEN_TTL_MS = 15_000;
const tokenCache = new Map<string, { at: number; hit: { eventId: string; station: PhotoStation } | null }>();

export async function findStationByToken(token: unknown): Promise<{ eventId: string; station: PhotoStation } | null> {
  if (!isPhotoToken(token)) return null;
  const cached = tokenCache.get(token);
  if (cached && Date.now() - cached.at < TOKEN_TTL_MS) return cached.hit;
  const rows = await prisma.workspaceSetting.findMany({
    where: { scope: PHOTO_SCOPE, key: { startsWith: "stations:" } },
    select: { key: true, valueJson: true }
  });
  let hit: { eventId: string; station: PhotoStation } | null = null;
  for (const row of rows) {
    const station = parseStations(row.valueJson).find((s) => s.token === token);
    if (station) {
      hit = { eventId: row.key.slice("stations:".length), station };
      break;
    }
  }
  if (tokenCache.size > 500) tokenCache.clear();
  tokenCache.set(token, { at: Date.now(), hit });
  return hit;
}

export function stationUrl(token: string) {
  return `${execHuntOrigin()}${partyPhotosGuestPath(token)}`;
}

export async function eventName(eventId: string) {
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true } }).catch(() => null);
  return event?.name ?? null;
}

// ---------------------------------------------------------------------------
// Photo records
// ---------------------------------------------------------------------------

export type PhotoRecord = {
  station: string;
  key: string;
  thumbKey?: string | null;
  contentType: string;
  bytes: number;
  originalName: string;
  uploadedAt: string;
  uploaderName?: string | null;
  hidden: boolean;
};

const photoKey = (eventId: string, photoId: string) => `${eventId}:${photoId}`;

const VIDEO_EXT = /\.(mov|mp4|m4v|3gp|3g2|webm|avi|mkv|hevc|mts)$/i;

export function isVideoRecord(r: Pick<PhotoRecord, "contentType" | "originalName" | "key">) {
  return r.contentType.startsWith("video/") || VIDEO_EXT.test(r.originalName) || VIDEO_EXT.test(r.key);
}

function parseRecord(valueJson: string): PhotoRecord | null {
  try {
    const o = JSON.parse(valueJson) as Partial<PhotoRecord>;
    if (typeof o.key !== "string" || typeof o.station !== "string") return null;
    return {
      station: o.station,
      key: o.key,
      thumbKey: typeof o.thumbKey === "string" ? o.thumbKey : null,
      contentType: typeof o.contentType === "string" ? o.contentType : "application/octet-stream",
      bytes: typeof o.bytes === "number" ? o.bytes : 0,
      originalName: typeof o.originalName === "string" ? o.originalName : "",
      uploadedAt: typeof o.uploadedAt === "string" ? o.uploadedAt : new Date(0).toISOString(),
      uploaderName: typeof o.uploaderName === "string" ? o.uploaderName : null,
      hidden: o.hidden === true
    };
  } catch {
    return null;
  }
}

export async function createPhotoRecord(eventId: string, photoId: string, record: PhotoRecord) {
  await prisma.workspaceSetting.create({
    data: { scope: PHOTO_SCOPE, key: photoKey(eventId, photoId), valueJson: JSON.stringify(record) }
  });
}

/** A finished upload with this client upload id, if one exists (a retried "finish"). */
export async function findPhotoByUploadId(eventId: string, uploadId: string) {
  const row = await prisma.workspaceSetting.findFirst({
    where: { scope: PHOTO_SCOPE, key: { startsWith: `${eventId}:`, endsWith: `-${uploadId}` } },
    select: { key: true }
  });
  return row ? row.key.slice(eventId.length + 1) : null;
}

export async function listPhotoRecords(eventId: string): Promise<(PhotoRecord & { id: string })[]> {
  const rows = await prisma.workspaceSetting.findMany({
    where: { scope: PHOTO_SCOPE, key: { startsWith: `${eventId}:` } },
    select: { key: true, valueJson: true }
  });
  return rows
    .flatMap((row) => {
      const record = parseRecord(row.valueJson);
      return record ? [{ ...record, id: row.key.slice(eventId.length + 1) }] : [];
    })
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getPhotoRecord(eventId: string, photoId: string) {
  if (!isSafePhotoId(photoId)) return null;
  const row = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: PHOTO_SCOPE, key: photoKey(eventId, photoId) } } });
  return row ? parseRecord(row.valueJson) : null;
}

export async function setPhotoHidden(eventId: string, photoId: string, hidden: boolean) {
  if (!isSafePhotoId(photoId)) throw new PhotoError("No such photo.", 404);
  const row = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: PHOTO_SCOPE, key: photoKey(eventId, photoId) } } });
  const record = row ? parseRecord(row.valueJson) : null;
  if (!row || !record) throw new PhotoError("No such photo.", 404);
  await prisma.workspaceSetting.update({ where: { id: row.id }, data: { valueJson: JSON.stringify({ ...record, hidden }) } });
}

export function toView(r: PhotoRecord & { id: string }): PartyPhotoView {
  return {
    id: r.id,
    station: r.station,
    contentType: r.contentType,
    bytes: r.bytes,
    originalName: r.originalName,
    uploadedAt: r.uploadedAt,
    uploaderName: r.uploaderName ?? null,
    hidden: r.hidden,
    isVideo: isVideoRecord(r),
    hasThumb: Boolean(r.thumbKey)
  };
}

/** Hidden photos are left out of every zip. */
export function zipVolumeCounts(records: (PhotoRecord & { id: string })[]) {
  const visible = records.filter((r) => !r.hidden);
  const counts: Record<string, number> = { all: planVolumes(visible).length };
  for (const slug of new Set(visible.map((r) => r.station))) counts[slug] = planVolumes(visible.filter((r) => r.station === slug)).length;
  return counts;
}

export async function photosSummary(eventId: string): Promise<PartyPhotosSummary> {
  const [stations, records, name] = await Promise.all([getStations(eventId, { seed: true }), listPhotoRecords(eventId), eventName(eventId)]);
  return {
    eventId,
    eventName: name,
    stations: stations.map((s) => ({ ...s, url: stationUrl(s.token) })),
    photos: records.map(toView),
    zipVolumes: zipVolumeCounts(records)
  };
}

export function cleanUploaderName(raw: unknown) {
  return cleanName(raw, PHOTO_NAME_MAX) || null;
}
