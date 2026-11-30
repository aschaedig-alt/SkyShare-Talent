// PARTY PHOTO UPLOADS (his ask, Nov 30 2026): "We need to create a QR code people
// can scan at each continent to upload their phone photos to a shared place."
//
// Client-safe constants and types only. Server logic is in ./server.ts.

/** Every upload travels in parts of this size: Vercel refuses a request body near
 *  4.5 MB and the bucket has no CORS, so nothing goes straight to S3. */
export const PHOTO_PART_BYTES = 3 * 1024 * 1024;
/** A ceiling so a bad request cannot name a million keys (6 GB per file). Not a size anyone meets. */
export const PHOTO_MAX_PARTS = 2000;
/** The small preview the phone makes for HR's gallery is one part, never more. */
export const PHOTO_THUMB_MAX_BYTES = PHOTO_PART_BYTES;

export const PHOTO_NAME_MAX = 60;
export const STATION_NAME_MAX = 60;

/** The seven continents - the party's tables. HR can rename, add and remove. */
// Six, to match the invitation ("a journey across six continents", Nov 30 2026) - no Antarctica.
export const DEFAULT_STATIONS = ["Africa", "Asia", "Australia", "Europe", "North America", "South America"];

/** The 2026 Christmas Holiday Party. */
export const PARTY_PHOTOS_2026_EVENT_ID = "cmwv18nih000008lc0nas85im";

/** The public page a printed code opens. */
export function partyPhotosGuestPath(token: string) {
  return `/christmas/photos/${encodeURIComponent(token)}`;
}

/** localStorage key holding what the guest typed as their name. */
export const PARTY_PHOTOS_NAME_KEY = "skyshare-party-photos-name";

export type PhotoStation = {
  slug: string;
  name: string;
  /** Random and unguessable - the QR's URL. Regenerating it retires the old code. */
  token: string;
};

/** One photo, as HR's tab sees it. */
export type PartyPhotoView = {
  id: string;
  station: string;
  contentType: string;
  bytes: number;
  originalName: string;
  uploadedAt: string;
  uploaderName: string | null;
  hidden: boolean;
  isVideo: boolean;
  hasThumb: boolean;
};

export type PartyPhotosSummary = {
  eventId: string;
  eventName: string | null;
  stations: (PhotoStation & { url: string })[];
  photos: PartyPhotoView[];
  /** How many zip files "Download" makes: key "all" or a station slug. Hidden photos are left out. */
  zipVolumes: Record<string, number>;
};

/** Zip downloads are split so no single zip outgrows a function run or the 4 GB plain-zip limit. */
export const ZIP_VOLUME_BYTES = 1024 * 1024 * 1024;

export function planVolumes<T extends { bytes: number }>(records: T[]): T[][] {
  const volumes: T[][] = [];
  let current: T[] = [];
  let total = 0;
  for (const r of records) {
    if (current.length && total + r.bytes > ZIP_VOLUME_BYTES) {
      volumes.push(current);
      current = [];
      total = 0;
    }
    current.push(r);
    total += r.bytes;
  }
  if (current.length || volumes.length === 0) volumes.push(current);
  return volumes;
}
