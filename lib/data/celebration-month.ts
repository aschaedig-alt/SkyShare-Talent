import { prisma } from "@/lib/prisma";
import { initialsFromName } from "@/lib/compliments/format";
import { officeDayKey } from "@/lib/dates/display";
import { CURRENT_EMPLOYEE_WHERE } from "@/lib/data/current-employee";
import { computeTenure } from "@/lib/data/tenure";

/**
 * Everyone with a birthday or a work anniversary in ONE calendar month — the
 * list behind the monthly "Happy Birthday / Happy Anniversary" company email
 * that HR used to build by hand.
 *
 * Same roster and same anniversary rule as getUpcomingCelebrations
 * (lib/data/compliments.ts): current employees only (contractors excluded —
 * a decision, see current-employee.ts), anniversary counted with the 3-month
 * rehire rule (anniversaryAnchor, below), and a person only gets an
 * anniversary from their first full year.
 *
 * Birthdays carry the day only. The year is never returned, so an age can
 * never end up in a company-wide email.
 */

export type MonthCelebrant = {
  personId: string;
  name: string;
  firstName: string;
  initials: string;
  position: string | null;
  department: string | null;
  day: number;
};

export type MonthAnniversary = MonthCelebrant & { years: number };

export type CelebrationMonth = {
  year: number;
  /** 1-12 */
  month: number;
  monthName: string;
  birthdays: MonthCelebrant[];
  anniversaries: MonthAnniversary[];
  /** Data health: current employees the app cannot celebrate a birthday for. */
  roster: number;
  missingBirthday: { personId: string; name: string; department: string | null }[];
  missingStart: { personId: string; name: string; department: string | null }[];
};

/**
 * The date a work anniversary counts from. ONE definition, used by the
 * Celebrations tab, the dashboard card and the monthly email.
 *
 * It is the 3-month rehire rule in lib/data/tenure.ts — the same rule the
 * Employees pages and reports already use. Back within 3 months: tenure
 * continues from the original start. Longer gap: it starts over at the rehire.
 *
 * Celebrations used to count from the FIRST stint instead, so the time a
 * rehire was away counted as service. On 2026-12-01 that showed Jonathan
 * Gleisberg (one year, Dec 2022 - Dec 2023, back Nov 23 2026) as "4 years with
 * SkyShare", and had given Shad Guffey (gone May - Sep 2023) a 5-year milestone
 * in November he had not reached. The user confirmed the rule that day,
 * person by person, for all eight current rehires.
 */
export function anniversaryAnchor(
  stints: { startDate: Date; endDate: Date | null }[],
  fallbackStart: Date | null
): Date | null {
  const list = stints.length ? stints : fallbackStart ? [{ startDate: fallbackStart, endDate: null }] : [];
  return computeTenure(list, Date.now()).serviceStart;
}

export function currentOfficeMonth(): { year: number; month: number } {
  const [y, m] = officeDayKey(new Date()).split("-").map(Number);
  return { year: y, month: m };
}

export async function getCelebrationMonth(year: number, month: number): Promise<CelebrationMonth> {
  const hires = await prisma.newHire.findMany({
    where: CURRENT_EMPLOYEE_WHERE,
    select: {
      id: true,
      name: true,
      position: true,
      department: true,
      avatarInitials: true,
      birthday: true,
      startDate: true,
      employmentStints: { select: { startDate: true, endDate: true }, orderBy: { startDate: "asc" } }
    }
  });

  const birthdays: MonthCelebrant[] = [];
  const anniversaries: MonthAnniversary[] = [];
  const missingBirthday: CelebrationMonth["missingBirthday"] = [];
  const missingStart: CelebrationMonth["missingStart"] = [];

  for (const h of hires) {
    const base = {
      personId: h.id,
      name: h.name,
      firstName: h.name.split(/\s+/)[0] ?? h.name,
      initials: h.avatarInitials ?? initialsFromName(h.name),
      position: h.position,
      department: h.department
    };
    if (h.birthday) {
      if (h.birthday.getUTCMonth() + 1 === month) birthdays.push({ ...base, day: h.birthday.getUTCDate() });
    } else {
      missingBirthday.push({ personId: h.id, name: h.name, department: h.department });
    }
    const start = anniversaryAnchor(h.employmentStints, h.startDate);
    if (start) {
      const years = year - start.getUTCFullYear();
      if (start.getUTCMonth() + 1 === month && years >= 1) anniversaries.push({ ...base, day: start.getUTCDate(), years });
    } else {
      missingStart.push({ personId: h.id, name: h.name, department: h.department });
    }
  }

  const byDay = <T extends MonthCelebrant>(a: T, b: T) => a.day - b.day || a.name.localeCompare(b.name);
  birthdays.sort(byDay);
  anniversaries.sort(byDay);
  missingBirthday.sort((a, b) => a.name.localeCompare(b.name));
  missingStart.sort((a, b) => a.name.localeCompare(b.name));

  return {
    year,
    month,
    monthName: new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1))),
    birthdays,
    anniversaries,
    roster: hires.length,
    missingBirthday,
    missingStart
  };
}
