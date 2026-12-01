import { normalizeFieldsNotNeeded } from "@/lib/onboarding/optional-fields";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cleanRichInput, richNoteTooLong } from "@/lib/richtext/stored";
import { requireApiUser } from "@/lib/auth/route-auth";
import { canWriteModule } from "@/lib/auth/module-write-access";
import { isCardStatus } from "@/lib/business-cards/card";
import { normalizeTags } from "@/lib/employees/columns";
import { ensureInitialRole } from "@/lib/data/ensure-initial-role";
import { alignClosedStintEnd } from "@/lib/employees/align-stint-end";
import { alignOpenStartDate } from "@/lib/employees/align-stint-start";
import { carryPreHireTicksToHire } from "@/lib/onboarding/prehire";
import { syncCandidateFromHire } from "@/lib/candidates/hire-lifecycle";
import { applyPilotSupervisorDefault, followRoleData, isLeadershipRoleKey } from "@/lib/people/leadership-roles";

type RouteContext = { params: Promise<{ id: string }> };

const STAGES = ["ACTIVE", "POST_ONBOARD", "ARCHIVED"] as const;

function parseDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function strOrNull(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const t = String(value).trim();
  return t.length ? t : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireApiUser();
  if (!auth.ok) {
    return (auth as { ok: false; response: NextResponse }).response;
  }
  if (!(await canWriteModule(auth.user, "people", "edit"))) {
    return NextResponse.json({ message: "You do not have permission to edit employees." }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const data: Record<string, unknown> = {};

    // candidateId links this hire back to its Candidate record (set when moving a
    // candidate into pre-onboarding, or linking to an already-typed hire).
    for (const field of ["name", "legalName", "position", "department", "location", "managedAircraft", "phone", "ssEmail", "personalEmail", "supervisorName", "supervisorEmail", "supervisorHireId", "supervisor2Name", "supervisor2Email", "supervisor2HireId", "birthCountry", "citizenshipCountry", "travelStatus", "trainingLocation", "notes", "candidateId"]) {
      const v = strOrNull(body[field]);
      if (v !== undefined) data[field] = v;
    }
    // Notes are rich text since feedback cmwcjtm5k: sanitize editor HTML before it is stored.
    if (data.notes !== undefined) data.notes = cleanRichInput(data.notes);
    const notesTooLong = richNoteTooLong(data.notes as string | null | undefined);
    if (notesTooLong) return NextResponse.json({ message: `Notes: ${notesTooLong}` }, { status: 400 });
    if (body.name !== undefined && (!data.name || String(data.name).trim().length === 0)) {
      return NextResponse.json({ message: "Name cannot be empty." }, { status: 400 });
    }

    // Supervisors by ROLE (lib/people/leadership-roles.ts). A slot either follows
    // a role — its link is set to the role's holder and kept there — or names a
    // person. Linking or unlinking a DIFFERENT person by hand stops the follow,
    // otherwise the next holder change would silently overwrite a choice made on
    // purpose. "Different" matters: the classic layout's Save sends every field,
    // including the unchanged link, and that must not quietly end the follow.
    let currentLinks: { supervisorHireId: string | null; supervisor2HireId: string | null } | null = null;
    for (const slot of [1, 2] as const) {
      const roleField = slot === 1 ? "supervisorRoleKey" : "supervisor2RoleKey";
      const linkField = slot === 1 ? "supervisorHireId" : "supervisor2HireId";
      if (roleField in body) {
        const key = body[roleField];
        if (key === null || key === "") {
          // Stop following; the link is whatever else this request says.
          data[roleField] = null;
        } else if (isLeadershipRoleKey(key)) {
          const follow = await followRoleData(slot, key);
          if (follow.holderId === id) {
            return NextResponse.json({ message: "They hold that role themselves, so they cannot report to it." }, { status: 400 });
          }
          Object.assign(data, follow.data);
        } else {
          return NextResponse.json({ message: "Unknown role." }, { status: 400 });
        }
      } else if (linkField in body) {
        currentLinks ??= await prisma.newHire.findUnique({ where: { id }, select: { supervisorHireId: true, supervisor2HireId: true } });
        if ((data[linkField] ?? null) !== (currentLinks?.[linkField] ?? null)) data[roleField] = null;
      }
    }

    if (isCardStatus(body.businessCardStatus)) {
      data.businessCardStatus = body.businessCardStatus;
    }
    if ("businessCardTitle" in body) {
      const t = typeof body.businessCardTitle === "string" ? body.businessCardTitle.trim() : "";
      data.businessCardTitle = t.length ? t : null;
    }
    // Seniority NUMBER, typed by hand from the Paycom pilot list. Empty string
    // clears it back to null rather than storing 0 — "not recorded" and
    // "number zero" are different answers.
    if ("seniorityNumber" in body) {
      const raw = body.seniorityNumber;
      if (raw === null || raw === "") {
        data.seniorityNumber = null;
      } else {
        const n = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
        if (Number.isFinite(n) && n >= 0) data.seniorityNumber = n;
      }
    }
    // Unknown keys are dropped rather than stored, so a typo or a key from an
    // older build cannot sit in the row greying nothing. Sent as a whole list, so
    // unticking is just a shorter list.
    if (Array.isArray(body.fieldsNotNeeded)) {
      data.fieldsNotNeeded = normalizeFieldsNotNeeded(body.fieldsNotNeeded);
    }

    if (typeof body.orientationNotNeeded === "boolean") {
      data.orientationNotNeeded = body.orientationNotNeeded;
    }
    if (typeof body.managedPilot === "boolean") {
      data.managedPilot = body.managedPilot;
    }
    if (Array.isArray(body.tags)) {
      data.tags = normalizeTags(body.tags);
    }

    // birthday was on the model but never in this list, so the column existed and
    // nothing could write to it. indoc*/training* are the onboarding page's
    // Dates & training row: indoc overrides the travel booking when set, training
    // has no other source at all.
    //
    // noticeDate is DELIBERATELY in this plain list and nowhere near the
    // employmentStatus branch below. It is the day somebody gave notice, not
    // their last day: it saves like any other date, changes no status, and
    // closes no role or employment stint. terminationDate remains the only date
    // that ends an employment, and only through that branch.
    for (const field of [
      "offerSentDate",
      "offerSignedDate",
      "startDate",
      "orientationDate",
      "aircraftServiceDate",
      "seniorityDate",
      "birthday",
      "noticeDate",
      "indocStartDate",
      "indocEndDate",
      "trainingDate"
    ]) {
      const d = parseDate(body[field]);
      if (d !== undefined) data[field] = d;
    }

    if (typeof body.stage === "string" && STAGES.includes(body.stage as (typeof STAGES)[number])) {
      data.stage = body.stage;
      if (body.stage === "POST_ONBOARD") {
        data.onboardedAt = new Date();
      }
      if (body.stage === "ACTIVE") {
        data.employmentStatus = "ACTIVE"; // reactivating clears a prior termination
      }
    }
    if (typeof body.canceled === "boolean") {
      data.canceled = body.canceled;
    }
    // Terminating moves an employee to Archived (Past); re-activating returns them
    // to Post-onboard (Current). We also reconcile the role journey so it stays
    // consistent: closing the open role/stint at the last day, or reopening them.
    const empChange =
      body.employmentStatus === "TERMINATED" ? "TERMINATED" : body.employmentStatus === "ACTIVE" ? "ACTIVE" : body.employmentStatus === "CONTRACT" ? "CONTRACT" : null;
    let termDate: Date | null = null;
    if (empChange === "TERMINATED") {
      data.employmentStatus = "TERMINATED";
      data.stage = "ARCHIVED";
      const parsed = parseDate(body.terminationDate);
      termDate = parsed instanceof Date ? parsed : new Date();
      data.terminationDate = termDate;
    } else if (empChange === "ACTIVE") {
      data.employmentStatus = "ACTIVE";
      data.stage = "POST_ONBOARD";
      data.terminationDate = null;
    } else if (empChange === "CONTRACT") {
      // Contract worker: no longer an active employee, but not a hard termination —
      // leave the role journey intact and keep them in the roster (badged "Contract").
      data.employmentStatus = "CONTRACT";
      data.terminationDate = null;
    }

    // A corrected start date carries the current employment period and current
    // role with it when they began on the old date (see align-stint-start.ts).
    // Read the old date first; the update below replaces it.
    const startChanging = data.startDate !== undefined;
    const before = startChanging ? await prisma.newHire.findUnique({ where: { id }, select: { startDate: true } }) : null;
    const newStart = data.startDate instanceof Date ? data.startDate : null;

    if (empChange) {
      await prisma.$transaction(async (tx) => {
        await tx.newHire.update({ where: { id }, data });
        if (startChanging) await alignOpenStartDate(tx, id, before?.startDate ?? null, newStart);
        if (empChange === "TERMINATED" && termDate) {
          // Close the open role + stint at the last day.
          await tx.roleAssignment.updateMany({ where: { newHireId: id, endDate: null, startDate: { lte: termDate } }, data: { endDate: termDate } });
          await tx.employmentStint.updateMany({ where: { newHireId: id, endDate: null, startDate: { lte: termDate } }, data: { endDate: termDate } });
          // Already closed (a corrected date on someone who left): move its end too -
          // only for a date actually given, never the "today" fallback above.
          if (parseDate(body.terminationDate) instanceof Date) await alignClosedStintEnd(tx, id, termDate);
        } else if (empChange === "ACTIVE") {
          // Reopen the latest stint + role so they have a current role again.
          const latestStint = await tx.employmentStint.findFirst({ where: { newHireId: id }, orderBy: { startDate: "desc" }, select: { id: true, endDate: true } });
          if (latestStint?.endDate) await tx.employmentStint.update({ where: { id: latestStint.id }, data: { endDate: null } });
          const latestRole = await tx.roleAssignment.findFirst({ where: { newHireId: id }, orderBy: { startDate: "desc" }, select: { id: true, endDate: true } });
          if (latestRole?.endDate) await tx.roleAssignment.update({ where: { id: latestRole.id }, data: { endDate: null } });
        }
      });
      // Their candidate record follows (Aimee, 2026-11-11): terminated -> Former
      // employee; back to active or on contract -> Hired. Never throws.
      await syncCandidateFromHire(
        id,
        empChange === "TERMINATED"
          ? "Marked terminated on their employee record."
          : empChange === "CONTRACT"
            ? "Marked as a contract worker on their employee record."
            : "Returned to active employment on their employee record."
      );
      return NextResponse.json({ ok: true, id });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.newHire.update({ where: { id }, data });
      if (startChanging) await alignOpenStartDate(tx, id, before?.startDate ?? null, newStart);
      return u;
    });
    // If this update just supplied a position + start date, seed the first
    // role-journey entry (no-op if they already have one).
    await ensureInitialRole(updated.id);
    // A position that just became a pilot title, on somebody with no supervisor
    // at all, gets the Chief Pilot / Assistant Chief Pilot default. Never
    // overwrites a supervisor already set.
    if (typeof data.position === "string") await applyPilotSupervisorDefault(updated.id);
    // LINKING a candidate to a hire typed in by hand is the other way somebody
    // "moves to onboarding", so the pre-offer steps worked on the candidate (the
    // PRD section) come across here too. Only To do rows are filled — a hire that
    // already exists may have been worked on its own checklist. Never throws.
    if (typeof data.candidateId === "string") await carryPreHireTicksToHire(data.candidateId, updated.id);
    // A link, a cancel/un-cancel, or a move back into onboarding each change what
    // the candidate record should say. Never throws; a no-op when nothing differs.
    if (typeof data.candidateId === "string" || typeof data.canceled === "boolean" || data.employmentStatus !== undefined) {
      await syncCandidateFromHire(
        updated.id,
        typeof data.candidateId === "string"
          ? "Linked to their employee record."
          : data.canceled === true
            ? "Hire canceled on their employee record."
            : data.canceled === false
              ? "Hire un-canceled on their employee record."
              : "Moved back into onboarding on their employee record."
      );
    }
    return NextResponse.json({ ok: true, id: updated.id });
  } catch (error) {
    console.error("New hire update error:", error);
    return NextResponse.json({ message: "Unable to update new hire." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireApiUser();
  if (!auth.ok) {
    return (auth as { ok: false; response: NextResponse }).response;
  }
  if (!(await canWriteModule(auth.user, "people", "delete"))) {
    return NextResponse.json({ message: "You do not have permission to delete employees." }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    await prisma.newHire.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("New hire delete error:", error);
    return NextResponse.json({ message: "Unable to delete new hire." }, { status: 500 });
  }
}
