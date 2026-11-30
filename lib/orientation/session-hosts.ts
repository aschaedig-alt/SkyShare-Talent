import { prisma } from "@/lib/prisma";

// Who HOSTS an orientation session - the people who run the day, as opposed to the
// new hires attending it (Aimee, Nov 30 2026): "there are some people who should
// always be added to the invite. not as attendees but as hosts ... i want to be
// able to remove them individually if needed but they should always be there
// without needing to remember to invite them ... let me edit the section as things
// change over time."
//
// TWO lists:
//   - the STANDING list: who hosts by default. Every session starts with it.
//     Editable, because people change roles.
//   - each SESSION's own list, once anybody edits it. Until then a session simply
//     follows the standing list, so changing the standing list reaches every
//     session nobody has customised - and leaves alone the ones somebody has.
//
// Hosts go on the Google invite as guests (lib/orientation/calendar-sync.ts) and
// are never reported as "on the invite, but not on this session".
//
// Stored as WorkspaceSetting JSON, like the orientation cc list and the calendar
// record map, rather than as columns: no schema change on the shared live database
// for what is a short list of names.

const SCOPE = "orientation";
const STANDING_KEY = "standing-hosts";
const SESSION_KEY = "session-hosts";

export type SessionHost = { name: string; email: string };

/** The four Aimee named on Nov 30 2026 - the fallback until the standing list is edited. */
const SEED_STANDING_HOSTS: SessionHost[] = [
  { name: "Aimee Schaedig", email: "aschaedig@skyshare.com" },
  { name: "Kevin Sherman", email: "ksherman@skyshare.com" },
  { name: "Morgan Langholf", email: "mlangholf@skyshare.com" },
  { name: "Hannah Byers", email: "hbyers@skyshare.com" }
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Coerce posted or stored input into a clean, de-duplicated host list. */
export function normalizeHosts(input: unknown): SessionHost[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: SessionHost[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as { name?: unknown; email?: unknown };
    const email = typeof r.email === "string" ? r.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email) || seen.has(email)) continue;
    const name = typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 120) : email;
    seen.add(email);
    out.push({ name, email });
  }
  return out;
}

async function readSetting(key: string): Promise<unknown | undefined> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key }, select: { valueJson: true } });
  if (!row?.valueJson) return undefined;
  try {
    return JSON.parse(row.valueJson) as unknown;
  } catch {
    return undefined;
  }
}

async function writeSetting(key: string, value: unknown): Promise<void> {
  const valueJson = JSON.stringify(value);
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: SCOPE, key } },
    create: { scope: SCOPE, key, valueJson },
    update: { valueJson }
  });
}

export async function getStandingHosts(): Promise<{ hosts: SessionHost[]; customized: boolean }> {
  const raw = await readSetting(STANDING_KEY);
  // An empty saved list is a legitimate choice (nobody by default), so honour it.
  if (raw === undefined) return { hosts: [...SEED_STANDING_HOSTS], customized: false };
  return { hosts: normalizeHosts(raw), customized: true };
}

export async function saveStandingHosts(input: unknown): Promise<SessionHost[]> {
  const hosts = normalizeHosts(input);
  await writeSetting(STANDING_KEY, hosts);
  return hosts;
}

type SessionMap = Record<string, SessionHost[]>;

async function readSessionMap(): Promise<SessionMap> {
  const raw = await readSetting(SESSION_KEY);
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as SessionMap) : {};
}

/** This session's hosts: its own list once edited, otherwise the standing list. */
export async function getSessionHosts(sessionId: string): Promise<{ hosts: SessionHost[]; followsStanding: boolean }> {
  const map = await readSessionMap();
  if (Object.prototype.hasOwnProperty.call(map, sessionId)) {
    return { hosts: normalizeHosts(map[sessionId]), followsStanding: false };
  }
  return { hosts: (await getStandingHosts()).hosts, followsStanding: true };
}

export async function saveSessionHosts(sessionId: string, input: unknown): Promise<SessionHost[]> {
  const hosts = normalizeHosts(input);
  const map = await readSessionMap();
  map[sessionId] = hosts;
  await writeSetting(SESSION_KEY, map);
  return hosts;
}

/** Put a session back to following the standing list. */
export async function resetSessionHosts(sessionId: string): Promise<SessionHost[]> {
  const map = await readSessionMap();
  if (Object.prototype.hasOwnProperty.call(map, sessionId)) {
    delete map[sessionId];
    await writeSetting(SESSION_KEY, map);
  }
  return (await getStandingHosts()).hosts;
}
