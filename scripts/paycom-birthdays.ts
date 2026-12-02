// PAYCOM BIRTHDAYS -> NewHire.birthday
//
// Loads birth dates from Paycom's "Employee Dates" report into the app, so the
// Celebrations tab and the monthly birthday email have everyone. First run was
// 2026-12-01 (his ask: "load the paycom birthdays into the app"): 108 filled,
// 3 corrected, 0 read-back mismatches. The checklist for getting the file is
// docs/data-sources/paycom-employee-dates.md.
//
//   node --env-file=.env ./node_modules/tsx/dist/cli.mjs scripts/paycom-birthdays.ts <file>                 dry run
//   node --env-file=.env ./node_modules/tsx/dist/cli.mjs scripts/paycom-birthdays.ts <file> --apply --limit 5  small batch
//   node --env-file=.env ./node_modules/tsx/dist/cli.mjs scripts/paycom-birthdays.ts <file> --apply            the rest
//   node --env-file=.env ./node_modules/tsx/dist/cli.mjs scripts/paycom-birthdays.ts --undo <undo.json>        put it back
//
// <file> is the report as Paycom exports it (.xlsx) or the Google Sheet copy
// downloaded as .csv. Columns are found by HEADER NAME ("EE Name", "Birth Date"),
// so a sheet with columns removed still works. A CSV is parsed by hand: never
// open one with a spreadsheet library (it turned dates into year 45754 once).
//
// Writes ONLY NewHire.birthday. Paycom wins where the app disagrees. Every
// change is recorded in an undo file before it is written. Review and undo
// files go to scripts/_paycom-birthdays/ (scratch, untracked).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import * as XLSX from "xlsx";
import { PrismaClient } from "../prisma/generated/client/client";
import { PrismaPg } from "@prisma/adapter-pg";

const OUT = path.join(process.cwd(), "scripts", "_paycom-birthdays");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

// ---- reading the report ------------------------------------------------------------

function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n") {
      row.push(cur);
      out.push(row);
      row = [];
      cur = "";
    } else if (c !== "\r") cur += c;
  }
  if (cur || row.length) {
    row.push(cur);
    out.push(row);
  }
  return out;
}

function readReport(file: string): Record<string, string>[] {
  let rows: string[][];
  if (file.toLowerCase().endsWith(".csv")) {
    rows = parseCsv(readFileSync(file, "utf8"));
  } else {
    // raw:false = the text Paycom wrote, so a date can never become a serial number.
    const wb = XLSX.read(readFileSync(file), { type: "buffer", cellDates: false, cellText: true });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" }) as string[][];
  }
  const H = rows[0].map((h) => String(h).trim());
  for (const need of ["EE Name", "Birth Date"]) if (!H.includes(need)) throw new Error(`column "${need}" not found; headers: ${H.join(" | ")}`);
  return rows
    .slice(1)
    .filter((r) => String(r[H.indexOf("EE Name")] ?? "").trim())
    .map((r) => Object.fromEntries(H.map((h, i) => [h, String(r[i] ?? "").trim()])));
}

// ---- matching Paycom "LAST, FIRST MIDDLE" to app names ----------------------------------

const NICK: Record<string, string[]> = {
  robert: ["robbie", "rob", "bob", "bobby"], richard: ["rich", "rick", "ricky"], christopher: ["chris"], joseph: ["joe", "joey"],
  nicholas: ["nick", "nic"], michael: ["mike"], benjamin: ["ben", "benji"], thomas: ["tommy", "tom"], alexander: ["alex"], jeffrey: ["jeff"],
  matthew: ["matt"], zachery: ["zach", "zack"], zachary: ["zach", "zack"], samuel: ["sam"], daniel: ["dan", "danny"], william: ["will", "bill"],
  james: ["jim", "jamie"], charles: ["chuck", "charlie"], gabriel: ["gabe"], kathleen: ["kathy", "katie", "kat"], andrew: ["drew", "andy"],
  jonathan: ["jon"], david: ["dave"], steven: ["steve"], stephen: ["steve"], patrick: ["pat"], aleksandar: ["alex", "aleks"], russell: ["russ"]
};
// Paycom names that do not match the app's by rule, confirmed by identical hire dates on 2026-12-01.
const BY_HAND: Record<string, string> = { "MARTINEZ-PAGAN, ANGEL": "Angel Martinez", "RACKHAM, NATE": "Nathan Rackham" };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z\s-]/g, "").trim();
const SUFFIX = /\s+(ii|iii|iv|jr|sr)$/;
const firstOk = (a: string, ps: string[]) =>
  ps.some((p) => a === p || (NICK[p] ?? []).includes(a) || (a.length >= 3 && p.length >= 3 && (p.startsWith(a) || a.startsWith(p))));

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--undo") {
    const u: { id: string; old: string | null }[] = JSON.parse(readFileSync(args[1], "utf8"));
    for (const x of u) await prisma.newHire.update({ where: { id: x.id }, data: { birthday: x.old ? new Date(x.old) : null } });
    console.log(`undone: ${u.length}`);
    return;
  }
  const file = args[0];
  if (!file || !existsSync(file)) throw new Error("usage: paycom-birthdays.ts <report.xlsx|.csv> [--apply] [--limit N]  |  --undo <undo.json>");
  const apply = args.includes("--apply");
  const li = args.indexOf("--limit");
  const limit = li >= 0 ? Number(args[li + 1]) : Infinity;

  const records = readReport(file);
  const fp = createHash("sha256")
    .update(records.map((r) => `${r["EE Code"] ?? ""}|${r["Birth Date"]}`).sort().join("\n"))
    .digest("hex")
    .slice(0, 12);

  const hires = await prisma.newHire.findMany({ where: { canceled: false }, select: { id: true, name: true, legalName: true, employmentStatus: true, birthday: true } });
  type Change = { id: string; name: string; paycomName: string; from: string; to: string };
  const changes: Change[] = [];
  const skipped: string[] = [];
  const pairs: string[] = [];
  for (const r of records) {
    const pname = r["EE Name"];
    const birth = r["Birth Date"];
    if (/^TEST,/.test(pname)) { skipped.push(`${pname}: Paycom test account`); continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || birth === "0000-00-00") { skipped.push(`${pname}: no usable birth date ("${birth}")`); continue; }
    let cands = BY_HAND[pname]
      ? hires.filter((h) => h.name === BY_HAND[pname])
      : hires.filter((h) => {
          const [lastRaw, rest = ""] = pname.split(",");
          const last = norm(lastRaw).replace(SUFFIX, "");
          const ps = norm(rest).split(/\s+/).filter(Boolean);
          return [h.name, h.legalName].filter(Boolean).some((nm) => {
            const parts = norm(nm as string).replace(SUFFIX, "").split(/\s+/);
            const appLast = parts.slice(1).join(" ");
            return (appLast === last || parts[parts.length - 1] === last.split(/\s+/).pop()) && firstOk(parts[0], ps);
          });
        });
    if (cands.length > 1) cands = cands.filter((c) => c.employmentStatus === "ACTIVE");
    if (cands.length !== 1) { skipped.push(`${pname}: ${cands.length} matches in the app — check by hand`); continue; }
    const h = cands[0];
    const pFirst = norm(pname.split(",")[1] ?? "").split(/\s+/)[0];
    if (norm(h.name).split(/\s+/)[0] !== pFirst) pairs.push(`${h.name}  <=  ${pname}`);
    if (iso(h.birthday) === birth) continue;
    changes.push({ id: h.id, name: h.name, paycomName: pname, from: iso(h.birthday), to: birth });
  }

  mkdirSync(OUT, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const review = path.join(OUT, `review-${stamp}.md`);
  const fills = changes.filter((c) => !c.from);
  const fixes = changes.filter((c) => c.from);
  writeFileSync(
    review,
    [
      `# Paycom birthdays — review ${stamp}`,
      "",
      `File: ${file} · rows ${records.length} · fingerprint ${fp}`,
      `Fill (app has none): ${fills.length} · Correct (app differs, Paycom wins): ${fixes.length} · Skipped: ${skipped.length}`,
      "",
      "## Corrections",
      ...fixes.map((c) => `- ${c.name}: ${c.from} -> ${c.to}`),
      "",
      "## Fills",
      ...fills.map((c) => `- ${c.name}: ${c.to}`),
      "",
      "## Matched under a different first name (check these are the same person)",
      ...pairs.map((x) => `- ${x}`),
      "",
      "## Skipped",
      ...skipped.map((x) => `- ${x}`)
    ].join("\n") + "\n"
  );
  console.log(`rows ${records.length}, fill ${fills.length}, correct ${fixes.length}, skipped ${skipped.length}, name pairs to eyeball ${pairs.length}`);
  console.log(`review file: ${review}`);
  if (!apply) { console.log("DRY RUN - nothing written"); return; }

  const undoFile = path.join(OUT, `undo-${stamp}.json`);
  const undo: { id: string; old: string | null }[] = [];
  const batch = changes.slice(0, limit);
  for (const c of batch) {
    undo.push({ id: c.id, old: c.from ? `${c.from}T00:00:00.000Z` : null });
    writeFileSync(undoFile, JSON.stringify(undo, null, 1));
    await prisma.newHire.update({ where: { id: c.id }, data: { birthday: new Date(`${c.to}T00:00:00.000Z`) } });
  }
  const back = await prisma.newHire.findMany({ where: { id: { in: batch.map((c) => c.id) } }, select: { id: true, birthday: true } });
  const bad = batch.filter((c) => iso(back.find((b) => b.id === c.id)?.birthday) !== c.to);
  console.log(`APPLIED ${batch.length}; read-back mismatches: ${bad.length}`);
  console.log(`undo file: ${undoFile}`);
}

main().finally(() => prisma.$disconnect());
