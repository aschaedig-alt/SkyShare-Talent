import "server-only";
import { randomBytes } from "node:crypto";
import { google } from "googleapis";
import { prisma } from "@/lib/prisma";
import { CURRENT_EMPLOYEE_WHERE } from "@/lib/data/current-employee";
import { StoreError } from "@/lib/party-store/server";

// ---------------------------------------------------------------------------
// THE PARTY RAFFLE (his ask, Nov 30 2026): "Let's have raffle prizes listed
// somewhere and give us the ability to mark who won what for later."
//
// STORAGE - no schema change against the shared live database: one
// WorkspaceSetting per party store (scope "events", key "raffle:<storeId>")
// holding the prize list and one undo snapshot. Every write takes a per-raffle
// advisory lock and reads, changes and writes inside one transaction, so two
// iPads marking winners at once cannot overwrite each other.
//
// UNDO: every write first saves the whole prize list as it was; "Undo last
// change" puts it back. One level - the same trade the guest list makes.
//
// THE PLANNING SHEET: the party planners already keep a "Raffle Items" tab in
// "2026 Christmas Planning Party". The app reads it as its Google service account,
// read-only (the approach lib/events/guest-list.ts uses), and only after a preview.
// Bringing it in adds prizes the app does not have, takes the sheet's cost, ticks
// Received when the sheet says TRUE (never unticks), fills notes the app has none
// for, and NEVER replaces a winner the app already has. A winner typed in the
// sheet becomes a current employee (CURRENT_EMPLOYEE_WHERE) when exactly one has
// that name; otherwise it is kept as typed ("Ren & Devon Carter").
// ---------------------------------------------------------------------------

export const RAFFLE_SHEET_ID = "1mqJ_kAqitrH5KQh2NfKwG0AYdp9bAVeXu41eGINUOgo";
export const RAFFLE_SHEET_TAB = "Raffle Items";
export const RAFFLE_SHEET_URL = `https://docs.google.com/spreadsheets/d/${RAFFLE_SHEET_ID}/edit`;

const SCOPE = "events";
const keyFor = (storeId: string) => `raffle:${storeId}`;

export type Prize = {
  id: string;
  name: string;
  /** Dollars. */
  cost: number | null;
  received: boolean;
  winnerNewHireId: string | null;
  /** Free text: a guest, or someone not on the roster. Null when winnerNewHireId is set. */
  winnerName: string | null;
  drawnAt: string | null;
  handedOut: boolean;
  notes: string | null;
  /** The planning sheet row it came from (1-based), if any. */
  sheetRow: number | null;
};

type Store = { prizes: Prize[]; undo: { note: string; at: string; prizes: Prize[] } | null };

export type RafflePrizeView = Prize & {
  /** Who won, as shown: the employee's name, or the free text. */
  winnerLabel: string | null;
  /** The winner's role, when they are an employee. */
  winnerRole: string | null;
};

export type RaffleEmployee = { id: string; name: string; position: string | null };

export type RaffleView = {
  storeId: string;
  storeName: string;
  prizes: RafflePrizeView[];
  employees: RaffleEmployee[];
  canUndo: boolean;
  undoNote: string | null;
  sheetsConfigured: boolean;
  sheetUrl: string;
  sheetTab: string;
};

export type RaffleImportPreview = {
  /** Prize rows found in the sheet (rows with an item name). */
  rows: number;
  add: Array<{ name: string; cost: number | null; received: boolean; winner: string | null; notes: string | null; sheetRow: number }>;
  update: Array<{ name: string; changes: string[] }>;
  unchanged: number;
};

const empty = (): Store => ({ prizes: [], undo: null });

function parseStore(valueJson: string | null | undefined): Store {
  if (!valueJson) return empty();
  try {
    const raw = JSON.parse(valueJson) as Partial<Store>;
    return { prizes: Array.isArray(raw.prizes) ? raw.prizes : [], undo: raw.undo ?? null };
  } catch {
    return empty();
  }
}

async function readStore(storeId: string): Promise<Store> {
  const row = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: SCOPE, key: keyFor(storeId) } }, select: { valueJson: true } });
  return parseStore(row?.valueJson);
}

async function storeOrThrow(storeId: string) {
  const store = await prisma.partyStore.findUnique({ where: { id: storeId }, select: { id: true, name: true, eventId: true } });
  if (!store) throw new StoreError("That store no longer exists.", 404);
  return store;
}

/**
 * The one way the raffle changes: lock, read, let `change` edit the prizes,
 * save the old list as the undo, write. `change` returns the undo note, or null
 * for "nothing changed" (then nothing is written and the old undo stays).
 */
async function mutate(storeId: string, change: (prizes: Prize[]) => string | null): Promise<void> {
  await storeOrThrow(storeId);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`party-raffle:${storeId}`}))::text`;
    const where = { scope_key: { scope: SCOPE, key: keyFor(storeId) } };
    const row = await tx.workspaceSetting.findUnique({ where, select: { valueJson: true } });
    const store = parseStore(row?.valueJson);
    const before = JSON.parse(JSON.stringify(store.prizes)) as Prize[];
    const note = change(store.prizes);
    if (note === null) return;
    const next: Store = { prizes: store.prizes, undo: { note, at: new Date().toISOString(), prizes: before } };
    const valueJson = JSON.stringify(next);
    await tx.workspaceSetting.upsert({ where, create: { scope: SCOPE, key: keyFor(storeId), valueJson }, update: { valueJson } });
  });
}

const newId = () => randomBytes(8).toString("hex");
const tidy = (v: unknown, max: number): string | null => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) || null : null);
const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function money(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v < 0 ? null : Math.round(v * 100) / 100;
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[$,\s]/g, "");
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100) / 100;
}

function find(prizes: Prize[], prizeId: string): Prize {
  const p = prizes.find((x) => x.id === prizeId);
  if (!p) throw new StoreError("That prize is no longer on the list. Refresh and try again.", 404);
  return p;
}

async function employees(): Promise<RaffleEmployee[]> {
  return prisma.newHire.findMany({ where: CURRENT_EMPLOYEE_WHERE, select: { id: true, name: true, position: true }, orderBy: { name: "asc" } });
}

export function isSheetsConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
}

// ---------------------------------------------------------------------------
// Reading.

export async function getRaffle(storeId: string): Promise<RaffleView> {
  const [store, data, staff] = await Promise.all([storeOrThrow(storeId), readStore(storeId), employees()]);
  const byId = new Map(staff.map((e) => [e.id, e]));
  // A winner who has since left is still the winner: look them up by id.
  const missing = [...new Set(data.prizes.map((p) => p.winnerNewHireId).filter((id): id is string => Boolean(id) && !byId.has(id as string)))];
  if (missing.length) {
    const former = await prisma.newHire.findMany({ where: { id: { in: missing } }, select: { id: true, name: true, position: true } });
    for (const f of former) byId.set(f.id, f);
  }
  return {
    storeId,
    storeName: store.name,
    prizes: data.prizes.map((p) => {
      const e = p.winnerNewHireId ? byId.get(p.winnerNewHireId) : undefined;
      return { ...p, winnerLabel: e?.name ?? p.winnerName ?? (p.winnerNewHireId ? "A former employee" : null), winnerRole: e?.position ?? null };
    }),
    employees: staff,
    canUndo: Boolean(data.undo),
    undoNote: data.undo?.note ?? null,
    sheetsConfigured: isSheetsConfigured(),
    sheetUrl: RAFFLE_SHEET_URL,
    sheetTab: RAFFLE_SHEET_TAB
  };
}

// ---------------------------------------------------------------------------
// By hand.

export async function addPrize(storeId: string, input: { name?: unknown; cost?: unknown; notes?: unknown; received?: unknown }): Promise<void> {
  const name = tidy(input.name, 160);
  if (!name) throw new StoreError("Give the prize a name.");
  await mutate(storeId, (prizes) => {
    prizes.push({
      id: newId(),
      name,
      cost: money(input.cost),
      received: input.received === true,
      winnerNewHireId: null,
      winnerName: null,
      drawnAt: null,
      handedOut: false,
      notes: tidy(input.notes, 500),
      sheetRow: null
    });
    return `Added ${name}`;
  });
}

export async function updatePrize(
  storeId: string,
  prizeId: string,
  patch: { name?: unknown; cost?: unknown; notes?: unknown; received?: unknown }
): Promise<void> {
  if (patch.name !== undefined && !tidy(patch.name, 160)) throw new StoreError("Give the prize a name.");
  if (patch.cost !== undefined && patch.cost !== null && patch.cost !== "" && money(patch.cost) === null) throw new StoreError("That cost is not a dollar amount.");
  await mutate(storeId, (prizes) => {
    const p = find(prizes, prizeId);
    if (patch.name !== undefined) p.name = tidy(patch.name, 160) as string;
    if (patch.cost !== undefined) p.cost = money(patch.cost);
    if (patch.notes !== undefined) p.notes = tidy(patch.notes, 500);
    if (typeof patch.received === "boolean") p.received = patch.received;
    const given = Object.values(patch).filter((v) => v !== undefined).length;
    if (typeof patch.received === "boolean" && given === 1) return `Marked ${p.name} ${p.received ? "received" : "not received"}`;
    return `Edited ${p.name}`;
  });
}

export async function removePrize(storeId: string, prizeId: string): Promise<void> {
  await mutate(storeId, (prizes) => {
    const p = find(prizes, prizeId);
    prizes.splice(prizes.indexOf(p), 1);
    return `Removed ${p.name}`;
  });
}

/** Mark who won: a current employee, someone else by name, or clear it. */
export async function setWinner(storeId: string, prizeId: string, who: { newHireId?: unknown; name?: unknown; clear?: unknown }): Promise<void> {
  let newHireId: string | null = null;
  let name: string | null = null;
  if (who.clear !== true) {
    if (typeof who.newHireId === "string" && who.newHireId) {
      const e = await prisma.newHire.findFirst({ where: { id: who.newHireId, ...CURRENT_EMPLOYEE_WHERE }, select: { id: true } });
      if (!e) throw new StoreError("That person is not a current employee. Type their name under Someone else.");
      newHireId = e.id;
    } else {
      name = tidy(who.name, 160);
      if (!name) throw new StoreError("Pick who won, or type their name.");
    }
  }
  await mutate(storeId, (prizes) => {
    const p = find(prizes, prizeId);
    if (who.clear === true) {
      if (!p.winnerNewHireId && !p.winnerName) return null;
      p.winnerNewHireId = null;
      p.winnerName = null;
      p.drawnAt = null;
      p.handedOut = false;
      return `Cleared the winner of ${p.name}`;
    }
    p.winnerNewHireId = newHireId;
    p.winnerName = name;
    p.drawnAt = new Date().toISOString();
    return `Marked the winner of ${p.name}`;
  });
}

export async function setHandedOut(storeId: string, prizeId: string, handedOut: boolean): Promise<void> {
  await mutate(storeId, (prizes) => {
    const p = find(prizes, prizeId);
    if (handedOut && !p.winnerNewHireId && !p.winnerName) throw new StoreError("Mark who won it first.");
    if (p.handedOut === handedOut) return null;
    p.handedOut = handedOut;
    return `Marked ${p.name} ${handedOut ? "handed out" : "not handed out"}`;
  });
}

/** Put the prize list back as it was before the last change. */
export async function undoLast(storeId: string): Promise<string | null> {
  await storeOrThrow(storeId);
  let undone: string | null = null;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`party-raffle:${storeId}`}))::text`;
    const where = { scope_key: { scope: SCOPE, key: keyFor(storeId) } };
    const row = await tx.workspaceSetting.findUnique({ where, select: { valueJson: true } });
    const store = parseStore(row?.valueJson);
    if (!store.undo) return;
    undone = store.undo.note;
    await tx.workspaceSetting.update({ where, data: { valueJson: JSON.stringify({ prizes: store.undo.prizes, undo: null } satisfies Store) } });
  });
  return undone;
}

// ---------------------------------------------------------------------------
// The planning sheet.

async function readSheetTable(spreadsheetId: string, tab: string): Promise<unknown[][]> {
  if (!isSheetsConfigured()) throw new StoreError("This server has no Google service account, so it cannot read the planning sheet.");
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"]
  });
  const sheets = google.sheets({ version: "v4", auth });
  try {
    const res = await sheets.spreadsheets.values.get({ spreadsheetId, range: `'${tab.replace(/'/g, "''")}'!A1:Z500` });
    return (res.data.values ?? []) as unknown[][];
  } catch (err) {
    const code = (err as { code?: number }).code;
    if (code === 403) throw new StoreError(`The app cannot open the planning sheet. Share it as Viewer with ${process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL} and try again.`);
    if (code === 404) throw new StoreError("The planning sheet was not found.");
    if (code === 400) throw new StoreError(`The planning sheet has no tab called "${tab}".`);
    throw new StoreError("Could not read the planning sheet just now. Try again in a minute.", 502);
  }
}

type SheetPrize = { row: number; name: string; cost: number | null; received: boolean; winner: string | null; notes: string | null };

/** The Raffle Items tab into prize rows. The heading row is the first one with an "Item" column. */
function sheetPrizes(table: unknown[][]): SheetPrize[] {
  const cell = (r: unknown[] | undefined, i: number) => (i >= 0 && r ? String(r[i] ?? "").trim() : "");
  const head = (s: unknown) => String(s ?? "").trim().toLowerCase();
  const headIdx = table.findIndex((r) => r.some((c) => head(c).startsWith("item")));
  if (headIdx < 0) throw new StoreError('The Raffle Items tab has no heading row with an "Item(s)" column.');
  const header = table[headIdx].map(head);
  const col = (pred: (h: string) => boolean) => header.findIndex(pred);
  const iName = col((h) => h.startsWith("item"));
  const iCost = col((h) => h === "cost" || h.startsWith("cost"));
  const iRec = col((h) => h.startsWith("received"));
  const iWin = col((h) => h.startsWith("winner"));
  const iNotes = col((h) => h === "notes" || h.startsWith("note"));
  const out: SheetPrize[] = [];
  for (let r = headIdx + 1; r < table.length; r++) {
    const row = table[r];
    const name = tidy(cell(row, iName), 160);
    if (!name) continue;
    out.push({
      row: r + 1,
      name,
      cost: money(cell(row, iCost)),
      received: /^(true|yes|y|x|✓|✔)$/i.test(cell(row, iRec)),
      winner: tidy(cell(row, iWin), 160),
      notes: tidy(cell(row, iNotes), 500)
    });
  }
  return out;
}

type Plan = {
  preview: RaffleImportPreview;
  apply: (prizes: Prize[]) => void;
};

/** Match the sheet to the prize list. Writes nothing; importFromSheet applies `apply`. */
async function plan(storeId: string): Promise<Plan> {
  await storeOrThrow(storeId);
  const [table, data, staff] = await Promise.all([readSheetTable(RAFFLE_SHEET_ID, RAFFLE_SHEET_TAB), readStore(storeId), employees()]);
  const rows = sheetPrizes(table);

  // A typed winner becomes an employee only when exactly one current employee has that name.
  const byName = new Map<string, RaffleEmployee[]>();
  for (const e of staff) byName.set(nameKey(e.name), [...(byName.get(nameKey(e.name)) ?? []), e]);
  const winnerOf = (typed: string) => {
    const hits = byName.get(nameKey(typed)) ?? [];
    return hits.length === 1 ? { newHireId: hits[0].id, name: null, label: hits[0].name } : { newHireId: null, name: typed, label: typed };
  };

  // Each sheet row claims one prize: the one from the same row with the same name first, then any unclaimed one with the same name.
  const claimed = new Set<string>();
  const pairs: Array<{ s: SheetPrize; p: Prize | null }> = rows.map((s) => {
    const same = data.prizes.filter((p) => !claimed.has(p.id) && nameKey(p.name) === nameKey(s.name));
    const p = same.find((x) => x.sheetRow === s.row) ?? same[0] ?? null;
    if (p) claimed.add(p.id);
    return { s, p };
  });

  const preview: RaffleImportPreview = { rows: rows.length, add: [], update: [], unchanged: 0 };
  type Patch = { id: string; cost?: number; received?: true; notes?: string; sheetRow?: number; winner?: { newHireId: string | null; name: string | null } };
  const patches: Patch[] = [];
  const adds: Prize[] = [];
  for (const { s, p } of pairs) {
    const w = s.winner ? winnerOf(s.winner) : null;
    if (!p) {
      adds.push({
        id: newId(),
        name: s.name,
        cost: s.cost,
        received: s.received,
        winnerNewHireId: w?.newHireId ?? null,
        winnerName: w?.name ?? null,
        drawnAt: null,
        handedOut: false,
        notes: s.notes,
        sheetRow: s.row
      });
      preview.add.push({ name: s.name, cost: s.cost, received: s.received, winner: w?.label ?? null, notes: s.notes, sheetRow: s.row });
      continue;
    }
    const patch: Patch = { id: p.id };
    const changes: string[] = [];
    if (s.cost !== null && s.cost !== p.cost) {
      patch.cost = s.cost;
      changes.push(`cost ${p.cost === null ? "none" : `$${p.cost}`} -> $${s.cost}`);
    }
    if (s.received && !p.received) {
      patch.received = true;
      changes.push("marked received");
    }
    if (s.notes && !p.notes) {
      patch.notes = s.notes;
      changes.push(`notes "${s.notes}"`);
    }
    if (w && !p.winnerNewHireId && !p.winnerName) {
      patch.winner = { newHireId: w.newHireId, name: w.name };
      changes.push(`winner ${w.label}`);
    }
    if (p.sheetRow !== s.row) patch.sheetRow = s.row; // bookkeeping only, not shown
    if (changes.length) preview.update.push({ name: p.name, changes });
    else preview.unchanged++;
    if (changes.length || patch.sheetRow !== undefined) patches.push(patch);
  }

  return {
    preview,
    apply: (prizes) => {
      for (const patch of patches) {
        const p = prizes.find((x) => x.id === patch.id);
        if (!p) continue;
        if (patch.cost !== undefined) p.cost = patch.cost;
        if (patch.received) p.received = true;
        if (patch.notes !== undefined && !p.notes) p.notes = patch.notes;
        if (patch.sheetRow !== undefined) p.sheetRow = patch.sheetRow;
        // Re-checked at write time: a winner marked in the app since the preview still wins.
        if (patch.winner && !p.winnerNewHireId && !p.winnerName) {
          p.winnerNewHireId = patch.winner.newHireId;
          p.winnerName = patch.winner.name;
        }
      }
      prizes.push(...adds);
    }
  };
}

/** What bringing in the sheet would do. Writes nothing. */
export async function previewSheetImport(storeId: string): Promise<RaffleImportPreview> {
  return (await plan(storeId)).preview;
}

/** Bring in the sheet (after the preview), with an undo. */
export async function importFromSheet(storeId: string): Promise<RaffleImportPreview> {
  const { preview, apply } = await plan(storeId);
  if (!preview.add.length && !preview.update.length) return preview;
  await mutate(storeId, (prizes) => {
    apply(prizes);
    return `Brought in the planning sheet (${preview.add.length} added, ${preview.update.length} updated)`;
  });
  return preview;
}
