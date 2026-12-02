import { getCelebrationMonth, currentOfficeMonth } from "@/lib/data/celebration-month";
import { officeDayKey } from "@/lib/dates/display";
import { BoardingPassLab, type LabPerson } from "@/components/compliments/BoardingPassLab";
import type { ThemeMonth } from "@/components/compliments/BoardingPassLabSet4";

export const dynamic = "force-dynamic";

/**
 * Boarding pass design lab — ten pass concepts and six milestone concepts,
 * with motion. PREVIEW ONLY: reads this month's celebrants, sends nothing,
 * writes nothing.
 */
export default async function BoardingPassLabPage({ searchParams }: { searchParams: Promise<{ month?: string; set?: string }> }) {
  const { month: param, set: setParam } = await searchParams;
  const now = currentOfficeMonth();
  const m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  const year = m ? Number(m[1]) : now.year;
  const month = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? Number(m[2]) : now.month;
  const data = await getCelebrationMonth(year, month);
  // Today in Mountain time, only when the month shown is this month (for "today" highlights).
  const [ty, tm, td] = officeDayKey(new Date()).split("-").map(Number);
  const todayDay = ty === year && tm === month ? td : null;

  const people: LabPerson[] = [
    ...data.birthdays.map((p) => ({
      key: `b-${p.personId}`,
      name: p.name,
      firstName: p.firstName,
      initials: p.initials,
      role: p.position,
      kind: "birthday" as const,
      day: p.day,
      years: 0
    })),
    ...data.anniversaries.map((p) => ({
      key: `a-${p.personId}`,
      name: p.name,
      firstName: p.firstName,
      initials: p.initials,
      role: p.position,
      kind: "anniversary" as const,
      day: p.day,
      years: p.years
    }))
  ].sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));

  const set = setParam === "4" ? 4 : setParam === "3" ? 3 : setParam === "2" ? 2 : 1;

  // Set 4 shows every month's real birthdays, each in that month's theme.
  let themeMonths: ThemeMonth[] = [];
  if (set === 4) {
    const all = await Promise.all(Array.from({ length: 12 }, (_, i) => getCelebrationMonth(year, i + 1)));
    themeMonths = all.map((d) => ({
      month: d.month,
      monthName: d.monthName,
      people: d.birthdays.map((p) => ({
        key: `b-${p.personId}`,
        name: p.name,
        firstName: p.firstName,
        initials: p.initials,
        role: p.position,
        kind: "birthday" as const,
        day: p.day,
        years: 0,
        department: p.department
      }))
    }));
  }

  return (
    <BoardingPassLab
      people={people}
      monthName={data.monthName}
      month={data.month}
      year={data.year}
      set={set}
      todayDay={todayDay}
      themeMonths={themeMonths}
      todayMonth={ty === year ? tm : null}
    />
  );
}
