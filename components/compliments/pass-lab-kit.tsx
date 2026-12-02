"use client";

// Shared pieces for the boarding pass lab (set 1 in BoardingPassLab.tsx, set 2 in
// BoardingPassLabSet2.tsx). Kept apart so the two sets never import each other.
import { useState, type CSSProperties, type ReactNode } from "react";
import { clsx } from "clsx";
import { RotateCcw } from "lucide-react";
import { Card } from "@/components/compliments/Card";
import s from "./BoardingPassLab.module.css";

export type LabPerson = {
  key: string;
  name: string;
  firstName: string;
  initials: string;
  role: string | null;
  kind: "birthday" | "anniversary";
  day: number;
  years: number;
  /** As recorded on the profile, e.g. "FlightOps | Pilots". */
  department?: string | null;
};

/** The primary department: the part before " | " ("FlightOps | Pilots" -> "FlightOps"). */
export function primaryDepartment(d: string | null | undefined): string | null {
  const first = d?.split("|")[0]?.trim();
  return first ? first : null;
}

export type P = LabPerson & { mon: string; monthName: string; year: number; roleText: string; isBday: boolean };

export function enrichPerson(x: LabPerson, monthName: string, year: number): P {
  return { ...x, mon: monthName.slice(0, 3).toUpperCase(), monthName, year, roleText: x.role?.trim() || "SkyShare team", isBday: x.kind === "birthday" };
}

/** Same person = same barcode, stars, QR. */
export function seeded(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export const flightNo = (p: P) => `SKY${String(p.day).padStart(2, "0")}${p.isBday ? "B" : String(p.years).padStart(2, "0")}`;
export const occasion = (p: P) => (p.isBday ? "Birthday" : `${p.years} year${p.years === 1 ? "" : "s"} with SkyShare`);
export const seat = (p: P) => (p.isBday ? "🎂" : `${p.years}A`);

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={clsx("min-w-0", className)}>
      <div className={s.label}>{label}</div>
      <div className={s.mid} style={{ fontWeight: 700 }}>
        {children}
      </div>
    </div>
  );
}

export function ReplayCard({ title, n, motion, children, wide = false }: { title: string; n: string; motion: string; children: () => ReactNode; wide?: boolean }) {
  const [k, setK] = useState(0);
  return (
    <Card padding="md" className={clsx("min-w-0", wide && "xl:col-span-2")}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand-lea dark:text-slate-100">
            <span className="mr-1.5 inline-block rounded bg-brand-lea px-1.5 text-xs text-brand-gold">{n}</span>
            {title}
          </p>
          <p className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">{motion}</p>
        </div>
        <button
          type="button"
          onClick={() => setK((x) => x + 1)}
          className="flex shrink-0 items-center gap-1 rounded border border-brand-lea/15 px-2 py-1 text-xs font-medium text-brand-lea transition hover:shadow-glow dark:border-white/10 dark:text-slate-200"
        >
          <RotateCcw className="h-3 w-3" /> Replay
        </button>
      </div>
      <div key={k} className={clsx(s.stage, "rounded bg-brand-page p-1.5 dark:bg-white/5 sm:p-4")} style={{ "--notch": "#eaf0f7" } as CSSProperties}>
        {children()}
      </div>
    </Card>
  );
}
