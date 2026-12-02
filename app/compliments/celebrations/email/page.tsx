import { getCelebrationMonth, currentOfficeMonth } from "@/lib/data/celebration-month";
import { CelebrationEmailStudio } from "@/components/compliments/CelebrationEmailStudio";

export const dynamic = "force-dynamic";

/**
 * Monthly birthdays + anniversaries email — design studio.
 *
 * PREVIEW ONLY: this page reads the roster and renders the email. It sends
 * nothing and writes nothing. ?month=YYYY-MM picks the month (default: this
 * month in Mountain time).
 */
export default async function CelebrationEmailPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: param } = await searchParams;
  const now = currentOfficeMonth();
  const m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  const year = m ? Number(m[1]) : now.year;
  const month = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? Number(m[2]) : now.month;
  const data = await getCelebrationMonth(year, month);
  return <CelebrationEmailStudio data={data} />;
}
