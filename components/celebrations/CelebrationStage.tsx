"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import { BirthdayCarousel } from "@/components/celebrations/BirthdayCarousel";
import type { BirthdayPerson } from "@/lib/celebrations/birthday-design";

// The live birthday page's stage (his asks, Dec 2 2026): the moving tickets fill
// the screen instead of sitting in a small box, and the reader can change how
// fast the names travel.
//
// FILLING THE SCREEN: the carousel is laid out at a fixed design width and then
// enlarged with CSS zoom to the largest size that fits the window, width and
// height. zoom (not transform: scale) because it lays the page out again at the
// bigger size, so text stays sharp while it moves; a scaled layer is drawn small
// and stretched. On a phone the design width is the screen width, so nothing is
// shrunk below its normal size.

const DESIGN_W = 1100; // px the carousel is laid out at before zooming
const STAGE_H = 360; // the carousel's own height (BirthdayCarousel.module.css .v5Stage)
const CHROME_H = 190; // the month line above and the speed + closing lines below

const SPEEDS = [
  { value: 0.5, label: "0.5×" },
  { value: 0.75, label: "0.75×" },
  { value: 1, label: "1×" },
  { value: 1.5, label: "1.5×" },
  { value: 2, label: "2×" }
];
const SPEED_KEY = "skyshare-celebrate-speed";

export function CelebrationStage({
  month,
  monthName,
  people,
  todayDay,
  ink
}: {
  month: number;
  monthName: string;
  people: BirthdayPerson[];
  todayDay: number | null;
  ink: string;
}) {
  const [win, setWin] = useState<{ w: number; h: number } | null>(null);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    const measure = () => setWin({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    try {
      const saved = Number(window.localStorage.getItem(SPEED_KEY));
      if (SPEEDS.some((sp) => sp.value === saved)) setSpeed(saved);
    } catch {
      // storage blocked (Safari "Block all cookies", some in-app browsers): start at 1x
    }
    return () => window.removeEventListener("resize", measure);
  }, []);

  const pick = (value: number) => {
    setSpeed(value);
    try {
      window.localStorage.setItem(SPEED_KEY, String(value));
    } catch {
      // private mode: the choice just isn't remembered
    }
  };

  const gutter = win && win.w < 640 ? 12 : 32;
  const designW = win ? Math.min(DESIGN_W, win.w - gutter * 2) : DESIGN_W;
  const zoom = win ? Math.max(0.6, Math.min((win.w - gutter * 2) / designW, (win.h - CHROME_H) / STAGE_H)) : 1;

  return (
    // Hidden until the window is measured, so it never flashes small and then jumps.
    <div className={clsx("flex flex-col items-center", !win && "invisible")}>
      <div style={{ width: designW * zoom }}>
        <div style={{ width: designW, zoom }}>
          <BirthdayCarousel month={month} monthName={monthName} people={people} todayDay={todayDay} speed={speed} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="How fast the names move">
        <span className="mr-1 text-xs font-bold uppercase tracking-[0.18em] opacity-80" style={{ color: ink }}>
          Speed
        </span>
        {SPEEDS.map((sp) => (
          <button
            key={sp.value}
            type="button"
            onClick={() => pick(sp.value)}
            aria-pressed={speed === sp.value}
            className={clsx(
              "rounded border px-2.5 py-1 text-xs font-bold transition hover:shadow-glow sm:px-3 sm:py-1.5 sm:text-sm",
              speed === sp.value ? "border-brand-gold bg-brand-lea text-brand-gold" : "bg-white/10 hover:bg-white/20"
            )}
            style={speed === sp.value ? undefined : { color: ink, borderColor: `color-mix(in srgb, ${ink} 40%, transparent)` }}
          >
            {sp.label}
          </button>
        ))}
      </div>
    </div>
  );
}
