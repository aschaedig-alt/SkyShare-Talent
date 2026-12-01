// When a start date is corrected on the profile, the employment period and the
// role that began on the OLD date have to move with it.
//
// Work anniversaries, tenure, Headcount & Tenure and Quality of Hire all read the
// employment periods (EmploymentStint), not the profile's startDate. A rehire
// round, and the first role, are written at the start date known AT THAT MOMENT,
// and editing the profile afterwards used to leave them behind. Found Dec 1 2026,
// three people at once:
//   - Jonathan Gleisberg: rehire round entered with 2026-11-23, profile later
//     corrected to 2026-11-30; his period and role stayed on the 23rd.
//   - Craig Rich: period said 2021-01-01, profile and role 2021-05-10.
//   - Brode Haynie: profile and role 2026-03-17, period 2026-03-16.
//
// Deliberately narrow, because the profile's startDate does not mean the same
// thing for everybody: for most rehires it is the ORIGINAL hire date, for some
// it is the return date. So only the CURRENT (open) period and the CURRENT
// (open) role are ever moved, and only when they start exactly on the date
// being replaced — i.e. when they were plainly written from it. An earlier stay,
// a promotion, or a period that already disagreed is left alone.
import type { Prisma } from "@/prisma/generated/client/client";

type Tx = Prisma.TransactionClient;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Move the open stint and open role that start on `oldStart` to `newStart`.
    Returns what moved, for the response and for tests. */
export async function alignOpenStartDate(
  tx: Tx,
  newHireId: string,
  oldStart: Date | null,
  newStart: Date | null
): Promise<{ stint: boolean; role: boolean }> {
  const none = { stint: false, role: false };
  if (!oldStart || !newStart || dayKey(oldStart) === dayKey(newStart)) return none;

  const [stints, roles] = await Promise.all([
    tx.employmentStint.findMany({ where: { newHireId, endDate: null }, select: { id: true, startDate: true } }),
    tx.roleAssignment.findMany({ where: { newHireId, endDate: null }, select: { id: true, startDate: true } })
  ]);
  const stint = stints.length === 1 && dayKey(stints[0].startDate) === dayKey(oldStart) ? stints[0] : null;
  const role = roles.length === 1 && dayKey(roles[0].startDate) === dayKey(oldStart) ? roles[0] : null;

  if (stint) await tx.employmentStint.update({ where: { id: stint.id }, data: { startDate: newStart } });
  if (role) await tx.roleAssignment.update({ where: { id: role.id }, data: { startDate: newStart } });
  return { stint: !!stint, role: !!role };
}
