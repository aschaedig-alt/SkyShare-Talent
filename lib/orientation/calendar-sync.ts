import { prisma } from "@/lib/prisma";
import { getSessionHosts, type SessionHost } from "@/lib/orientation/session-hosts";
import { addInviteAttendees, createInviteEvent, getInviteEvent, removeInviteAttendees, updateInviteEvent } from "@/lib/google/calendar";
import { getUserCalendar } from "@/lib/google/user-calendar";
import { resolveSupervisors } from "@/lib/front/orientation-email";
import { buildOrientationEvent, type OrientationEventDraft, type SessionForCalendar } from "./calendar-event";
import { mountainClock, resolveSessionPlace } from "./places";

// Creating the orientation calendar invite from the app, and adding the session's
// attendees to it as guests.
//
// Two SEPARATE steps on purpose, mirroring how the user actually works: create the
// event first and look at it, then invite people once it is right. Creating is
// silent (sendUpdates none, no attendees); adding guests is the irreversible one
// that emails seven real new hires, so it is never a side effect of the first.
//
// The event id is kept in a WorkspaceSetting rather than a new column, following
// lib/front/orientation-email.ts — no migration against the shared live database
// for what is essentially a pointer.

const SCOPE = "orientation";
const KEY = "calendar-events";

/** The calendar to create on. "primary" is the SIGNED-IN USER'S own calendar,
    which is where an orientation invite belongs — it should come from the person
    running it, not from a robot account. Consequence worth stating: the event
    belongs to whoever clicks, so if two people use the button you get two
    different organizers. Set ORIENTATION_CALENDAR_ID to force one shared target
    (everyone using it then needs edit rights on that calendar). */
function targetCalendarId(): string {
  return process.env.ORIENTATION_CALENDAR_ID?.trim() || "primary";
}

export type OrientationCalendarRecord = {
  eventId: string;
  calendarId: string;
  htmlLink: string | null;
  hangoutLink: string | null;
  createdAt: string;
  createdBy?: string | null;
  /** When the event was last built from the session, and from WHAT.
   *
   *  Both optional, and the absence is meaningful rather than a default: an event
   *  created before this shipped has no baseline, so the app cannot say whether it
   *  is in step. It says "unknown" instead of "in step".
   *
   *  CORRECTED Sep 22: this used to say Google's events.get does not return the
   *  start, end or location. It does — the Calendar API returns the whole event.
   *  What is true is narrower: getInviteEvent in lib/google/calendar.ts only
   *  reads back the title and the guests, so the app compares against what it
   *  last PUSHED rather than what Google holds now. A consequence worth knowing:
   *  an edit made by hand in Google is invisible here, and "Update the invite"
   *  overwrites it. Fingerprinting what we pushed needs no schema change, and
   *  this record already lives in a WorkspaceSetting. */
  syncedAt?: string;
  syncedFingerprint?: string;
  syncedBy?: string | null;
};

/** Everything on a session that the invite renders: the TITLE and DESCRIPTION are
    built from the date, the LOCATION field from the address. Change any of these
    and the event in Google is stale. Deliberately not `location` alone — the
    standing rule is that a change has to reach all four places at once.

    The place half is the RESOLVED place (lib/orientation/places.ts), not the raw
    columns. A session with no address has always been invited to HQ, so saving
    HQ's address onto it explicitly — which the time-and-place editor does — must
    not mark a correct invite stale with nothing on it changed. For a session
    whose address is already on the row the two are identical, which is why the
    one fingerprint recorded before this (Sep 29) still reads as in step. */
function sessionFingerprint(s: { date: string; endsAt: string | null; location: string | null; address?: string | null }): string {
  const place = resolveSessionPlace(s);
  return [s.date, s.endsAt ?? "", place.name, place.address ?? ""].join("|");
}

/** Which of those fields moved, in words a person can act on. Empty means the
    event matches the session. */
export function describeCalendarDrift(before: string, after: string): string[] {
  const LABELS = ["the date and start time", "the end time", "the location name", "the address"];
  const a = before.split("|");
  const b = after.split("|");
  return LABELS.filter((_, i) => (a[i] ?? "") !== (b[i] ?? ""));
}

/** The session as it stood when the event was last pushed, read back out of the
    fingerprint. Null if the fingerprint does not split cleanly — a "|" typed
    into a place name would do it — and the panel then falls back to naming the
    fields that moved without their old values. */
function sessionFromFingerprint(fingerprint: string): SessionForCalendar | null {
  const parts = fingerprint.split("|");
  if (parts.length !== 4 || !parts[0] || Number.isNaN(new Date(parts[0]).getTime())) return null;
  return { date: parts[0], endsAt: parts[1] || null, location: parts[2] || null, address: parts[3] || null };
}

/** "Tue, Sep 29 · 9:30 AM – 3:00 PM MT" — the WHEN of an event draft. */
function whenLabel(draft: OrientationEventDraft): string {
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: draft.timeZone,
    weekday: "short",
    month: "short",
    day: "numeric"
  }).format(new Date(draft.startTime));
  return `${day} · ${mountainClock(draft.startTime)} – ${mountainClock(draft.endTime)} MT`;
}

export type CalendarFieldChange = {
  field: "Title" | "When" | "Where";
  /** As the app last pushed it. */
  was: string;
  /** As "Update the invite" would write it. */
  willBe: string;
};

/**
 * WHAT pressing "Update the invite" would change, field by field.
 *
 * The panel used to say only WHICH session fields had moved ("the date and
 * start time changed"), which left the person deciding whether to email every
 * guest without seeing what those guests would be told. The old values come
 * from rebuilding the event from the fingerprint of what was last pushed — the
 * same pure builder, so an HQ session's title, description and location come out
 * exactly as they were sent. The description is not diffed line by line; it is
 * rebuilt whole from the session, which is what the flag says.
 *
 * Exported because it is pure and worth exercising on its own: the only other
 * way to reach the stale path is to write a stale record into the live database.
 */
export function describeEventChanges(
  fingerprint: string,
  draft: OrientationEventDraft
): { changes: CalendarFieldChange[]; descriptionChanges: boolean } | null {
  const before = sessionFromFingerprint(fingerprint);
  if (!before) return null;
  const was = buildOrientationEvent(before);
  const changes: CalendarFieldChange[] = [];
  if (was.summary !== draft.summary) changes.push({ field: "Title", was: was.summary, willBe: draft.summary });
  const wasWhen = whenLabel(was);
  const willWhen = whenLabel(draft);
  if (wasWhen !== willWhen) changes.push({ field: "When", was: wasWhen, willBe: willWhen });
  if (was.location !== draft.location) changes.push({ field: "Where", was: was.location, willBe: draft.location });
  return { changes, descriptionChanges: was.description !== draft.description };
}

type CalendarMap = Record<string, OrientationCalendarRecord>;

async function readMap(): Promise<CalendarMap> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: KEY }, select: { valueJson: true } });
  if (!row?.valueJson) return {};
  try {
    const parsed = JSON.parse(row.valueJson) as CalendarMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeRecord(sessionId: string, record: OrientationCalendarRecord): Promise<void> {
  const map = await readMap();
  map[sessionId] = record;
  const value = JSON.stringify(map);
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: SCOPE, key: KEY } },
    create: { scope: SCOPE, key: KEY, valueJson: value },
    update: { valueJson: value }
  });
}

export async function getOrientationCalendarRecord(sessionId: string): Promise<OrientationCalendarRecord | null> {
  return (await readMap())[sessionId] ?? null;
}

// --- attendees --------------------------------------------------------------

export type AttendeeEmail = {
  name: string;
  email: string | null;
  /** Which field it came from, so the UI can warn about personal addresses. */
  source: "company" | "personal" | "none";
};

async function sessionAttendeeEmails(sessionId: string): Promise<AttendeeEmail[]> {
  const rows = await prisma.orientationAttendee.findMany({
    where: { sessionId },
    select: { newHire: { select: { name: true, ssEmail: true, personalEmail: true } } }
  });
  return rows.map((r) => {
    const ss = r.newHire.ssEmail?.trim();
    const personal = r.newHire.personalEmail?.trim();
    if (ss) return { name: r.newHire.name, email: ss, source: "company" as const };
    if (personal) return { name: r.newHire.name, email: personal, source: "personal" as const };
    return { name: r.newHire.name, email: null, source: "none" as const };
  });
}

/**
 * The attendees' supervisors, deduped across the session.
 *
 * Reuses resolveSupervisors from the email path rather than re-deriving it, so
 * "who is X's supervisor" can never mean one thing on the invite and another on
 * the email — a linked record beats a typed address, and its email is read live.
 */
export type SupervisorGuest = { name: string; email: string; forWhom: string[] };

async function sessionSupervisors(sessionId: string): Promise<SupervisorGuest[]> {
  const rows = await prisma.orientationAttendee.findMany({
    where: { sessionId },
    select: {
      newHire: {
        select: {
          name: true,
          supervisorName: true,
          supervisorEmail: true,
          supervisorHire: { select: { name: true, ssEmail: true, personalEmail: true } },
          supervisor2Name: true,
          supervisor2Email: true,
          supervisor2Hire: { select: { name: true, ssEmail: true, personalEmail: true } }
        }
      }
    }
  });

  // One supervisor usually covers several new hires — collapse to one guest and
  // remember who they cover, so the UI can say why they are being suggested.
  const byEmail = new Map<string, SupervisorGuest>();
  for (const r of rows) {
    for (const s of resolveSupervisors(r.newHire)) {
      if (!s.email) continue;
      const key = s.email.toLowerCase();
      const found = byEmail.get(key);
      if (found) {
        if (!found.forWhom.includes(r.newHire.name)) found.forWhom.push(r.newHire.name);
      } else {
        byEmail.set(key, { name: s.name ?? s.email, email: s.email, forWhom: [r.newHire.name] });
      }
    }
  }
  return [...byEmail.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// --- preview ----------------------------------------------------------------

export type OrientationCalendarPreview = {
  draft: OrientationEventDraft;
  attendees: AttendeeEmail[];
  /** The attendees' own supervisors, offered as one-click guests. */
  supervisors: SupervisorGuest[];
  /** Who runs the day (lib/orientation/session-hosts.ts). Go on the invite as guests. */
  hosts: SessionHost[];
  /** True while this session still follows the standing host list. */
  hostsFollowStanding: boolean;
  /** Already created? Then this holds what is really on the event in Google. */
  existing:
    | (OrientationCalendarRecord & {
        liveAttendees: string[];
        /** New hires on the invite who are not on this session (and not a
            supervisor of anyone who is) - left behind by a removal. */
        noLongerAttending: Array<{ name: string; email: string }>;
        missingInGoogle: boolean;
        /** true = matches the session, false = stale, NULL = no baseline recorded
            so we genuinely cannot tell. The UI must not render null as either. */
        inStep: boolean | null;
        /** What moved since the last push. Empty when in step or unknown. */
        drifted: string[];
        /** Title / When / Where as last pushed versus as an update would write
            them. Null when there is no baseline, or it would not parse. */
        changes: CalendarFieldChange[] | null;
        /** Whether the rebuilt description differs from the one last pushed. */
        descriptionChanges: boolean | null;
      })
    | null;
  /** Non-null when the app cannot talk to Google at all — shown instead of a dead button. */
  blocker: string | null;
};

async function loadSession(sessionId: string) {
  const s = await prisma.orientationSession.findUnique({
    where: { id: sessionId },
    select: { date: true, endsAt: true, location: true, address: true }
  });
  if (!s) throw new Error("Session not found.");
  return {
    date: s.date.toISOString(),
    endsAt: s.endsAt?.toISOString() ?? null,
    location: s.location,
    address: s.address
  };
}

export async function previewOrientationCalendar(
  sessionId: string,
  actingUserEmail: string | null
): Promise<OrientationCalendarPreview> {
  const session = await loadSession(sessionId);
  const draft = buildOrientationEvent(session);
  const attendees = await sessionAttendeeEmails(sessionId);

  const noEmail = attendees.filter((a) => !a.email).map((a) => a.name);
  if (noEmail.length) {
    draft.warnings.push(`No email on file for ${noEmail.join(", ")} — they cannot be invited until one is added.`);
  }
  const personal = attendees.filter((a) => a.source === "personal").map((a) => a.name);
  if (personal.length) {
    draft.warnings.push(
      `${personal.join(", ")} have no SkyShare address, so the invite would go to a personal one. The invitation email tells them it went to their company email.`
    );
  }

  const access = await getUserCalendar(actingUserEmail);
  const record = await getOrientationCalendarRecord(sessionId);
  const hostInfo = await getSessionHosts(sessionId);
  let existing: OrientationCalendarPreview["existing"] = null;
  if (record) {
    let live: Awaited<ReturnType<typeof getInviteEvent>> = null;
    let reachable = false;
    if (access.client) {
      reachable = true;
      try {
        live = await getInviteEvent(access.client, record.calendarId, record.eventId);
      } catch {
        // A read failure is not proof the event is gone — don't claim it is.
        reachable = false;
      }
    }
    const now = sessionFingerprint(session);
    // No baseline is NOT "in step". An event created before fingerprinting
    // existed has nothing to compare against, and claiming it matches would be
    // exactly the kind of unfounded assertion that sends nobody to fix a real
    // stale invite.
    const inStep = record.syncedFingerprint === undefined ? null : record.syncedFingerprint === now;
    const diff = inStep === false ? describeEventChanges(record.syncedFingerprint!, draft) : null;
    existing = {
      ...record,
      liveAttendees: live?.attendees ?? [],
      noLongerAttending: live ? await hiresOnInviteNotAttending(sessionId, live.attendees, hostInfo.hosts) : [],
      // Only assert "deleted in Google" when we actually got an answer back.
      missingInGoogle: reachable && live === null,
      inStep,
      drifted: inStep === false ? describeCalendarDrift(record.syncedFingerprint!, now) : [],
      changes: diff?.changes ?? null,
      descriptionChanges: diff?.descriptionChanges ?? null
    };
  }

  return {
    draft,
    attendees,
    supervisors: await sessionSupervisors(sessionId),
    hosts: hostInfo.hosts,
    hostsFollowStanding: hostInfo.followsStanding,
    existing,
    blocker: access.blocker
  };
}

// --- the two actions --------------------------------------------------------

/** Create the event with NO guests. Silent: nobody is emailed. */
export async function createOrientationCalendarEvent(
  sessionId: string,
  actingUserEmail: string | null
): Promise<OrientationCalendarRecord> {
  const access = await getUserCalendar(actingUserEmail);
  if (!access.client) throw new Error(access.blocker ?? "Google Calendar is unavailable.");

  const existing = await getOrientationCalendarRecord(sessionId);
  if (existing) {
    throw new Error("This session already has a calendar event. Open it in Google, or remove the link first.");
  }

  const session = await loadSession(sessionId);
  const draft = buildOrientationEvent(session);
  const calendarId = targetCalendarId();

  const created = await createInviteEvent(
    access.client,
    calendarId,
    {
      summary: draft.summary,
      description: draft.description,
      location: draft.location,
      startTime: draft.startTime,
      endTime: draft.endTime,
      timeZone: draft.timeZone,
      colorId: draft.colorId,
      addMeet: true
    },
    "none"
  );

  const record: OrientationCalendarRecord = {
    eventId: created.id,
    calendarId,
    htmlLink: created.htmlLink,
    hangoutLink: created.hangoutLink,
    createdAt: new Date().toISOString(),
    // Who owns it, which matters here: with per-user OAuth the organizer is
    // whoever clicked, so the record has to say who that was.
    createdBy: access.email,
    // The baseline. Creating IS a push, so the event is in step from this moment
    // and any later divergence is a real reschedule rather than an artefact of
    // never having recorded anything.
    syncedAt: new Date().toISOString(),
    syncedFingerprint: sessionFingerprint(session),
    syncedBy: access.email
  };
  await writeRecord(sessionId, record);
  return record;
}

/**
 * Push the session's current details onto the event that already exists.
 *
 * The gap this closes: rescheduling a session goes through a PATCH that writes the
 * database and nothing else, so the Google event kept its old TITLE, DESCRIPTION,
 * LOCATION and times. Nothing in this file could update an event — only create one
 * and add people to it — so a moved orientation left every guest holding an invite
 * for the old time.
 *
 * Pairs with the session overrides in the orientation email. Shipping those alone
 * would have made the email right and the invite wrong, which is precisely the
 * inconsistency the standing propagation rule exists to prevent.
 *
 * SILENT BY DEFAULT. notify must be passed explicitly to email the guests, matching
 * how creating and inviting are kept apart everywhere else here: "the invite now
 * says the right time" and "seven new hires were just emailed" are different
 * outcomes. A caller fixing a typo in the address should not spam anybody; a caller
 * moving the date almost certainly should pass notify.
 */
export async function updateOrientationCalendarEvent(
  sessionId: string,
  actingUserEmail: string | null,
  options?: { notify?: boolean }
): Promise<{ record: OrientationCalendarRecord; notified: boolean; draft: OrientationEventDraft }> {
  const access = await getUserCalendar(actingUserEmail);
  if (!access.client) throw new Error(access.blocker ?? "Google Calendar is unavailable.");

  const record = await getOrientationCalendarRecord(sessionId);
  if (!record) {
    throw new Error("This session has no calendar event yet. Create it first, then it can be kept in step.");
  }

  const session = await loadSession(sessionId);
  const draft = buildOrientationEvent(session);
  const notify = Boolean(options?.notify);

  await updateInviteEvent(
    access.client,
    record.calendarId,
    record.eventId,
    {
      summary: draft.summary,
      description: draft.description,
      location: draft.location,
      startTime: draft.startTime,
      endTime: draft.endTime,
      timeZone: draft.timeZone,
      colorId: draft.colorId
    },
    notify ? "all" : "none"
  );

  // Only AFTER Google accepted it. Writing the fingerprint before the patch would
  // mark the event in step even when the call failed, which is the failure mode
  // worth avoiding here: a stale invite that the app insists is fine gets nobody
  // to look at it, whereas a "still out of step" after a failed update is at
  // worst an extra click.
  const updated: OrientationCalendarRecord = {
    ...record,
    syncedAt: new Date().toISOString(),
    syncedFingerprint: sessionFingerprint(session),
    syncedBy: access.email
  };
  await writeRecord(sessionId, updated);

  return { record: updated, notified: notify, draft };
}

/**
 * Add the session's attendees as guests. THIS EMAILS REAL PEOPLE — sendUpdates
 * is "all" deliberately, because a guest who is never told is worse than not
 * being invited.
 */
export async function addOrientationAttendeesToEvent(
  sessionId: string,
  actingUserEmail: string | null
): Promise<{ added: string[]; alreadyThere: string[]; skipped: string[]; total: number }> {
  const access = await getUserCalendar(actingUserEmail);
  if (!access.client) throw new Error(access.blocker ?? "Google Calendar is unavailable.");

  const record = await getOrientationCalendarRecord(sessionId);
  if (!record) throw new Error("No calendar event for this session yet — create the invite first.");

  const attendees = await sessionAttendeeEmails(sessionId);
  const attendeeEmails = attendees.map((a) => a.email).filter((e): e is string => Boolean(e));
  const skipped = attendees.filter((a) => !a.email).map((a) => a.name);

  if (attendeeEmails.length === 0) {
    throw new Error("None of this session's attendees have an email address on file.");
  }
  // The session's hosts ride along, so nobody has to remember to invite them
  // (Aimee, Nov 30 2026). The confirm dialog in the panel names them too.
  const { hosts } = await getSessionHosts(sessionId);
  const seen = new Set(attendeeEmails.map((e) => e.toLowerCase()));
  const emails = [...attendeeEmails, ...hosts.map((h) => h.email).filter((e) => !seen.has(e.toLowerCase()))];

  const res = await addInviteAttendees(access.client, record.calendarId, record.eventId, emails, "all");
  return { ...res, skipped };
}

/** Looks like an address. Deliberately loose — Google is the real validator, this
    only stops obvious typos becoming a silent non-invite. */
function looksLikeEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/**
 * Add ANY guests to the invite — supervisors, or whoever else needs to be in the
 * room. Same irreversible send as the attendee path; the caller confirms first.
 *
 * Addresses are taken as given rather than restricted to a roster: the people who
 * belong at orientation are not always employees (a vendor, an exec's assistant),
 * and refusing them would just push the work back into Google by hand.
 */
export async function addGuestsToOrientationEvent(
  sessionId: string,
  actingUserEmail: string | null,
  emails: string[]
): Promise<{ added: string[]; alreadyThere: string[]; rejected: string[]; total: number }> {
  const access = await getUserCalendar(actingUserEmail);
  if (!access.client) throw new Error(access.blocker ?? "Google Calendar is unavailable.");

  const record = await getOrientationCalendarRecord(sessionId);
  if (!record) throw new Error("No calendar event for this session yet — create the invite first.");

  const cleaned: string[] = [];
  const rejected: string[] = [];
  for (const raw of emails) {
    const e = String(raw ?? "").trim();
    if (!e) continue;
    if (looksLikeEmail(e)) cleaned.push(e);
    else rejected.push(e);
  }
  if (cleaned.length === 0) {
    throw new Error(rejected.length ? `Not a valid email address: ${rejected.join(", ")}` : "No addresses given.");
  }

  const res = await addInviteAttendees(access.client, record.calendarId, record.eventId, cleaned, "all");
  return { ...res, rejected };
}

// --- taking people off the invite -------------------------------------------
//
// Asked for Sep 29: "i moved Sam off of todays orientation. i need that to remove
// him from the google calendar invite. also it should ask us if we want to remove
// any supervisors associated with the employee and let us decide who to remove or
// keep incase that supervisor has another team member in orientation".
//
// Removing or moving an attendee never touched the invite. Now the page asks
// first (invitePlanForAttendee says who is on the invite and which supervisors
// still have somebody else at the session), and takes off only what the person
// ticks (removeGuestsFromOrientationEvent). A removal made before this existed
// shows on the calendar panel through hiresOnInviteNotAttending.

const supervisorSelect = {
  supervisorName: true,
  supervisorEmail: true,
  supervisorHire: { select: { name: true, ssEmail: true, personalEmail: true } },
  supervisor2Name: true,
  supervisor2Email: true,
  supervisor2Hire: { select: { name: true, ssEmail: true, personalEmail: true } }
} as const;

/** Lower-cased and trimmed, empties dropped. */
function lowerEmails(list: Array<string | null | undefined>): string[] {
  return list.map((e) => (e ?? "").trim().toLowerCase()).filter(Boolean);
}

/**
 * New hires whose address is on the invite but who are not on the session - the
 * people a removal left behind. A supervisor of somebody still attending is left
 * out even when they are a new hire themselves (a new base manager invited for
 * their own team member): they are on the invite on purpose.
 */
async function hiresOnInviteNotAttending(
  sessionId: string,
  liveAttendees: string[],
  hosts: SessionHost[]
): Promise<Array<{ name: string; email: string }>> {
  // Hosts are on the invite on purpose. Aimee, Kevin and Morgan were being listed
  // here with a "Take off the invite" button (Nov 30 2026) because they also have
  // NewHire records and are not attendees.
  const hostEmails = new Set(lowerEmails(hosts.map((h) => h.email)));
  const live = lowerEmails(liveAttendees).filter((e) => !hostEmails.has(e));
  if (live.length === 0) return [];
  const [hires, attending] = await Promise.all([
    prisma.$queryRawUnsafe<Array<{ id: string; name: string; ssEmail: string | null; personalEmail: string | null }>>(
      `SELECT id, name, "ssEmail", "personalEmail" FROM "NewHire"
       WHERE lower(trim("ssEmail")) = ANY($1::text[]) OR lower(trim("personalEmail")) = ANY($1::text[])`,
      live
    ),
    prisma.orientationAttendee.findMany({
      where: { sessionId },
      select: { newHireId: true, newHire: { select: supervisorSelect } }
    })
  ]);
  const onSession = new Set(attending.map((a) => a.newHireId));
  const supervising = new Set(
    lowerEmails(attending.flatMap((a) => resolveSupervisors(a.newHire).map((x) => x.email)))
  );
  const liveSet = new Set(live);
  const out: Array<{ name: string; email: string }> = [];
  for (const h of hires) {
    if (onSession.has(h.id)) continue;
    for (const email of [h.ssEmail, h.personalEmail]) {
      const e = email?.trim();
      if (e && liveSet.has(e.toLowerCase()) && !supervising.has(e.toLowerCase()) && !out.some((o) => o.email.toLowerCase() === e.toLowerCase())) {
        out.push({ name: h.name, email: e });
      }
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export type InviteRemovalPlan = {
  /** False when the session has no invite - nothing to ask. */
  hasInvite: boolean;
  /** Set when there is an invite but Google cannot be reached to read it. */
  blocker: string | null;
  hire: { name: string; onInvite: string[] };
  supervisors: Array<{
    name: string;
    email: string;
    onInvite: boolean;
    /** Other people on this session they also supervise. Non-empty = suggest keeping them. */
    alsoFor: string[];
  }>;
};

/** What taking this attendee off the session would leave behind on the invite. */
export async function invitePlanForAttendee(attendeeId: string, actingUserEmail: string | null): Promise<InviteRemovalPlan> {
  const attendee = await prisma.orientationAttendee.findUnique({
    where: { id: attendeeId },
    select: { sessionId: true, newHire: { select: { name: true, ssEmail: true, personalEmail: true, ...supervisorSelect } } }
  });
  if (!attendee) throw new Error("That attendee is no longer on this session.");
  const nothing: InviteRemovalPlan = { hasInvite: false, blocker: null, hire: { name: attendee.newHire.name, onInvite: [] }, supervisors: [] };

  const record = await getOrientationCalendarRecord(attendee.sessionId);
  if (!record) return nothing;
  const access = await getUserCalendar(actingUserEmail);
  if (!access.client) return { ...nothing, hasInvite: true, blocker: access.blocker ?? "Google Calendar is unavailable." };
  let live: Awaited<ReturnType<typeof getInviteEvent>>;
  try {
    live = await getInviteEvent(access.client, record.calendarId, record.eventId);
  } catch (error) {
    return { ...nothing, hasInvite: true, blocker: error instanceof Error ? error.message : "Couldn't read the invite." };
  }
  if (!live) return nothing;
  const onInvite = new Set(lowerEmails(live.attendees));

  const others = await prisma.orientationAttendee.findMany({
    where: { sessionId: attendee.sessionId, id: { not: attendeeId } },
    select: { newHire: { select: { name: true, ...supervisorSelect } } }
  });
  const hireEmails = [attendee.newHire.ssEmail, attendee.newHire.personalEmail]
    .map((e) => e?.trim())
    .filter((e): e is string => Boolean(e));
  const supervisors: InviteRemovalPlan["supervisors"] = [];
  for (const sup of resolveSupervisors(attendee.newHire)) {
    const email = sup.email?.trim();
    if (!email || supervisors.some((x) => x.email.toLowerCase() === email.toLowerCase())) continue;
    const key = email.toLowerCase();
    const alsoFor = others
      .filter((o) => resolveSupervisors(o.newHire).some((x) => x.email?.trim().toLowerCase() === key))
      .map((o) => o.newHire.name);
    supervisors.push({ name: sup.name ?? email, email, onInvite: onInvite.has(key), alsoFor });
  }
  return {
    hasInvite: true,
    blocker: null,
    hire: { name: attendee.newHire.name, onInvite: hireEmails.filter((e) => onInvite.has(e.toLowerCase())) },
    supervisors
  };
}

/**
 * Take the named addresses off the session's invite, SILENTLY: sendUpdates
 * "none", so Google emails nobody - the event just leaves their calendar. His
 * answer on Sep 29 when asked whether a removed guest should get Google's notice:
 * "remove them silently". Adding guests still emails them; that is the invite.
 */
export async function removeGuestsFromOrientationEvent(
  sessionId: string,
  actingUserEmail: string | null,
  emails: string[]
): Promise<{ removed: string[]; notThere: string[]; total: number }> {
  const access = await getUserCalendar(actingUserEmail);
  if (!access.client) throw new Error(access.blocker ?? "Google Calendar is unavailable.");
  const record = await getOrientationCalendarRecord(sessionId);
  if (!record) throw new Error("This session has no calendar invite.");
  const cleaned = emails.map((e) => String(e ?? "").trim()).filter(looksLikeEmail);
  if (cleaned.length === 0) throw new Error("No addresses given.");
  return removeInviteAttendees(access.client, record.calendarId, record.eventId, cleaned, "none");
}
