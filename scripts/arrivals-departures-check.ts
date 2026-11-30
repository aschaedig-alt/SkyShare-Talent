// ARRIVALS & DEPARTURES CHECK - READ ONLY. Run by a scheduled task (his ask, Nov 30 2026:
// "set up a scheduled task to check that google doc for updated arrivals, changes and
// departures").
//
//   node --env-file=.env --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/arrivals-departures-check.ts
//
// Reads the "Arrivals & Departures" Google Sheet (HR keeps it by hand) as the app's
// service account, compares each live section with the app, and prints what somebody
// should act on. It NEVER writes to the database or the sheet. The only file it
// writes is its own snapshot and report under scripts/_arrivals-departures/ (scratch,
// untracked), so the next run can say what changed in the sheet since this one.
//
// Sections read (Sheet1, top part only - "Archive ..." sections are history):
//   Arrivals, Changes, Departures, Onboarding Status, Offboarding Status.
//
// Names in the sheet and the app do not always agree ("Steven Cox" / "Steve Cox",
// "Nick Lembo" / "Nicholas Lembo", "Sameem Jaffari" / "Sam Jaffari"), so a name that
// does not match exactly is matched on last name plus first initial when that is
// unique, and the report says it matched loosely.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { google } from "googleapis";
import { prisma } from "../lib/prisma";

const SHEET_ID = "1igrUTMj9ESeLPGpvOTblLxl2Zpl_AH48fbZkub5lx-s";
const SECTIONS = ["arrivals", "changes", "departures", "onboarding status", "offboarding status"] as const;
type Section = (typeof SECTIONS)[number];
type Row = { section: Section; row: number; name: string; position: string; location: string; date: string; status: string };

const OUT_DIR = path.join(process.cwd(), "scripts", "_arrivals-departures");
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "none");

function parseDate(s: string): Date | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2])));
  return Number.isNaN(+d) ? null : d;
}

async function readSheet(): Promise<Row[]> {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"]
  });
  const res = await google.sheets({ version: "v4", auth }).spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "'Sheet1'!A1:H400" });
  const rows: Row[] = [];
  let section: Section | null = null;
  (res.data.values ?? []).forEach((r, i) => {
    const a = clean(r[0]);
    const lower = a.toLowerCase();
    if (lower.startsWith("archive")) section = null; // history below here
    else if ((SECTIONS as readonly string[]).includes(lower)) section = lower as Section;
    else if (section && a && lower !== "name")
      rows.push({ section, row: i + 1, name: a, position: clean(r[1]), location: clean(r[2]), date: clean(r[3]), status: clean(r[5]) });
  });
  return rows;
}

(async () => {
  const today = new Date(new Date().toISOString().slice(0, 10));
  const sheet = await readSheet();

  const people = await prisma.newHire.findMany({
    where: { canceled: false },
    select: { id: true, name: true, position: true, stage: true, employmentStatus: true, startDate: true, terminationDate: true }
  });
  const exact = new Map(people.map((p) => [norm(p.name), p]));
  function find(name: string) {
    const hit = exact.get(norm(name));
    if (hit) return { p: hit, loose: false };
    const parts = name.split(" ").filter(Boolean);
    const last = norm(parts[parts.length - 1] ?? "");
    const initial = norm(parts[0] ?? "").slice(0, 1);
    const cands = people.filter((p) => {
      const pp = p.name.split(" ").filter(Boolean);
      return norm(pp[pp.length - 1] ?? "") === last && norm(pp[0] ?? "").startsWith(initial);
    });
    return cands.length === 1 ? { p: cands[0], loose: true } : { p: null, loose: false };
  }

  // Upcoming company events and who was taken off each one's guest list by hand.
  const events = await prisma.event.findMany({ where: { audience: "INTERNAL", startsAt: { gte: today } }, select: { id: true, name: true, startsAt: true }, orderBy: { startsAt: "asc" } });
  const removedBy = new Map<string, Set<string>>();
  for (const e of events) {
    const s = await prisma.workspaceSetting.findUnique({ where: { scope_key: { scope: "events", key: `guests:${e.id}` } }, select: { valueJson: true } });
    const removed = (JSON.parse(s?.valueJson ?? "{}") as { removed?: Record<string, unknown> }).removed ?? {};
    removedBy.set(e.id, new Set(Object.keys(removed)));
  }
  const onGuestList = (p: (typeof people)[number]) => p.employmentStatus === "ACTIVE" && ["ACTIVE", "POST_ONBOARD", "ARCHIVED"].includes(p.stage);

  const act: string[] = [];
  const ok: string[] = [];
  for (const r of sheet) {
    const { p, loose } = find(r.name);
    const when = parseDate(r.date);
    const who = `${r.name} (${r.position || "no position"}, ${r.location || "no location"}, ${r.date || "no date"})`;
    const match = p ? `app: ${p.name}${loose ? " (matched loosely)" : ""}, ${p.employmentStatus}/${p.stage}` : "not in the app";
    if (r.section === "arrivals" || r.section === "onboarding status") {
      if (!p) act.push(`ARRIVAL NOT IN THE APP - ${who}. Add them (Paycom roster import, or New hire).`);
      else if (p.employmentStatus === "TERMINATED") act.push(`ARRIVAL MARKED GONE IN THE APP - ${who}; ${match}.`);
      else {
        if (when && p.startDate && day(when) !== day(p.startDate)) act.push(`START DATE DIFFERS - ${who}; app start ${day(p.startDate)}.`);
        for (const e of events) {
          if (onGuestList(p) && removedBy.get(e.id)?.has(p.id)) act.push(`ARRIVAL IS OFF THE ${e.name} GUEST LIST - ${who}. Put them back on the Guests tab if they should come.`);
        }
        ok.push(`${r.section}: ${r.name} - ${match}`);
      }
    } else if (r.section === "changes") {
      if (!p) act.push(`CHANGE FOR SOMEONE NOT IN THE APP - ${who}.`);
      else if (norm(r.position) && !norm(p.position ?? "").includes(norm(r.position)) && !norm(r.position).includes(norm(p.position ?? "")))
        act.push(`ROLE CHANGE TO CHECK - ${who}; app position is "${p.position ?? "none"}". Record the role change on their profile if it is not there.`);
      else ok.push(`change: ${r.name} - ${match}, position "${p.position ?? ""}"`);
    } else {
      // departures and offboarding
      if (!p) act.push(`DEPARTURE FOR SOMEONE NOT IN THE APP - ${who}.`);
      else if (p.employmentStatus === "TERMINATED") ok.push(`${r.section}: ${r.name} - already gone in the app (${day(p.terminationDate)})`);
      else if (when && when <= today) act.push(`LEFT BUT STILL ACTIVE IN THE APP - ${who}; ${match}. Run the Paycom roster import, or mark them terminated on their profile.`);
      else {
        for (const e of events) {
          const leavesFirst = when && e.startsAt && when < e.startsAt;
          if (leavesFirst && onGuestList(p) && !removedBy.get(e.id)?.has(p.id))
            act.push(`LEAVES BEFORE ${e.name} (${day(e.startsAt)}) BUT IS STILL ON ITS GUEST LIST - ${who}. Take them off on the Guests tab.`);
        }
        ok.push(`${r.section}: ${r.name} - leaving ${r.date || "date TBD"}; ${match}`);
      }
    }
  }

  // What changed in the sheet since the last run.
  mkdirSync(OUT_DIR, { recursive: true });
  const snapPath = path.join(OUT_DIR, "last-snapshot.json");
  const key = (r: Row) => `${r.section}|${norm(r.name)}`;
  const line = (r: Row) => `${r.section}: ${r.name}, ${r.position}, ${r.location}, ${r.date}${r.status ? `, ${r.status}` : ""}`;
  const before: Row[] = existsSync(snapPath) ? (JSON.parse(readFileSync(snapPath, "utf8")) as Row[]) : [];
  const beforeBy = new Map(before.map((r) => [key(r), r]));
  const nowBy = new Map(sheet.map((r) => [key(r), r]));
  const added = sheet.filter((r) => !beforeBy.has(key(r))).map(line);
  const gone = before.filter((r) => !nowBy.has(key(r))).map(line);
  const edited = sheet.filter((r) => beforeBy.has(key(r)) && line(beforeBy.get(key(r))!) !== line(r)).map((r) => `${line(beforeBy.get(key(r))!)}  ->  ${line(r)}`);
  writeFileSync(snapPath, JSON.stringify(sheet, null, 1));

  const report = [
    `# Arrivals & Departures check - ${new Date().toLocaleString("en-US", { timeZone: "America/Denver" })} MT`,
    ``,
    `Sheet rows read: ${sheet.length} (${SECTIONS.map((s) => `${s} ${sheet.filter((r) => r.section === s).length}`).join(", ")})`,
    before.length ? `Since the last run: ${added.length} added, ${edited.length} edited, ${gone.length} removed.` : `First run - no earlier snapshot to compare with.`,
    ...added.map((x) => `  + ${x}`),
    ...edited.map((x) => `  ~ ${x}`),
    ...gone.map((x) => `  - ${x}`),
    ``,
    `## To act on (${act.length})`,
    ...(act.length ? act.map((x) => `- ${x}`) : ["- Nothing. The app matches the sheet."]),
    ``,
    `## Matched (${ok.length})`,
    ...ok.map((x) => `- ${x}`)
  ].join("\n");
  writeFileSync(path.join(OUT_DIR, "latest-report.md"), report + "\n");
  console.log(report);
  process.exit(0);
})().catch((e) => {
  console.error("CHECK FAILED:", (e as Error).message);
  process.exit(1);
});
