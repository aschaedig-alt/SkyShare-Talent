"use client";

// Boarding pass lab, set 3: ten baggage-carousel ideas for the month's BIRTHDAYS,
// everyone at once (his ask, Dec 1 2026: "birthdays only... anniversaries will
// probably be more set in place"). Preview only. Each shows name, role and date;
// no ages, ever. Today's birthday, when the month shown is this month, glows.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import s from "./BoardingPassLabSet3.module.css";
import { ReplayCard, seeded, type P } from "./pass-lab-kit";

const COLORS = ["#0d2c43", "#466481", "#c2252b", "#1d7a74", "#8a6fd1", "#b8860b", "#e4607a", "#2b5fb3"];
const color = (i: number) => COLORS[i % COLORS.length];

function Tag({ p, compact = false, first = false }: { p: P; compact?: boolean; first?: boolean }) {
  return (
    <div className={s.tag}>
      <div className={s.tagName}>{first ? p.firstName : p.name}</div>
      {!compact && <div className={s.tagRole}>{p.roleText}</div>}
      <div className={s.tagDate}>
        🎂 {p.mon} {p.day}
      </div>
    </div>
  );
}

function TodayBadge() {
  return <span className={s.todayBadge}>TODAY</span>;
}

/** Scales a fixed-size drawing down to fit a narrow screen (phones). */
function Fit({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={ref} className={s.fit} style={{ height: height * scale }}>
      <div className={s.fitInner} style={{ width, height, transform: `scale(${scale})`, margin: scale === 1 ? "0 auto" : undefined }}>
        {children}
      </div>
    </div>
  );
}

type Props = { people: P[]; todayDay: number | null };
const isToday = (p: P, todayDay: number | null) => todayDay !== null && p.day === todayDay;

// ---- C1. Classic belt, gift-wrapped ------------------------------------------------
function C1({ people, todayDay }: Props) {
  const loop = [...people, ...people];
  return (
    <div className={clsx(s.stage, s.c1)}>
      <div className={s.head}>
        <span className={s.headTitle}>Belt 12 · {people[0]?.monthName} birthdays</span>
        <span className={s.label}>{people.length} on the belt</span>
      </div>
      <div className={s.c1Belt}>
        <div className={s.track} style={{ animationDuration: `${Math.max(20, people.length * 3)}s` }}>
          {loop.map((p, i) => (
            <div key={`${p.key}-${i}`} className={clsx(s.c1Bag, isToday(p, todayDay) && s.today)} style={{ background: color(i), animationDelay: `${(i % 5) * -0.4}s` }}>
              {isToday(p, todayDay) && <TodayBadge />}
              <span className={s.c1Handle} />
              <span className={s.c1Ribbon} />
              <div style={{ position: "relative", fontSize: 20 }}>🎁</div>
              <div style={{ position: "relative", marginTop: 6 }}>
                <Tag p={p} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={s.rail} />
    </div>
  );
}

// ---- C2. Oval carousel from above ----------------------------------------------------
function C2({ people, todayDay }: Props) {
  const dur = Math.max(24, people.length * 2.4);
  return (
    <div className={s.stage}>
      <Fit width={900} height={320}>
        <div className={s.c2}>
          <div className={s.c2Track} />
          <div className={s.c2Island}>🎂 {people[0]?.monthName.toUpperCase()} BIRTHDAYS 🎂</div>
          {people.map((p, i) => (
            <div key={p.key} className={clsx(s.c2Item, s.pausable)} style={{ animationDuration: `${dur}s`, animationDelay: `${-(i / people.length) * dur}s` }}>
              <div style={{ position: "relative", borderRadius: 4, padding: 4, background: color(i) }} className={clsx(isToday(p, todayDay) && s.today)}>
                {isToday(p, todayDay) && <TodayBadge />}
                <Tag p={p} compact first />
              </div>
            </div>
          ))}
        </div>
      </Fit>
    </div>
  );
}

// ---- C3. Present conveyor --------------------------------------------------------------
function C3({ people, todayDay }: Props) {
  const loop = [...people, ...people];
  const wraps = ["#e4607a", "#2b5fb3", "#eaaa00", "#1d7a74", "#8a6fd1"];
  return (
    <div className={clsx(s.stage, s.c3)}>
      <div className={s.track} style={{ animationDuration: `${Math.max(22, people.length * 3)}s` }}>
        {loop.map((p, i) => {
          const w = wraps[i % wraps.length];
          return (
            <div key={`${p.key}-${i}`} className={s.c3Gift}>
              <div className={s.c3Lid} style={{ background: w, animationDelay: `${(i % 6) * 0.5}s` }}>
                <span className={s.c3Bow}>🎀</span>
              </div>
              <div className={clsx(s.c3Box, isToday(p, todayDay) && s.today)} style={{ background: w }}>
                {isToday(p, todayDay) && <TodayBadge />}
                <span className={s.c3RibbonV} />
                <div style={{ position: "relative" }}>
                  <Tag p={p} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className={s.rail} style={{ background: "repeating-linear-gradient(90deg, #c9a0b4 0 18px, #b98aa1 18px 20px)" }} />
    </div>
  );
}

// ---- C4. Balloon release ------------------------------------------------------------------
function C4({ people, todayDay }: Props) {
  const rnd = seeded(`balloons-${people.length}`);
  const tints = ["#e4607a", "#eaaa00", "#2b5fb3", "#1d7a74", "#8a6fd1", "#f08a3c"];
  return (
    <div className={clsx(s.stage, s.c4)}>
      <div className={s.head} style={{ position: "relative", zIndex: 1 }}>
        <span className={s.headTitle}>Up, up and away</span>
        <span className={s.label}>{people.length} birthdays</span>
      </div>
      {people.map((p, i) => {
        const dur = 10 + rnd() * 5;
        return (
          <div
            key={p.key}
            className={clsx(s.c4Balloon, s.pausable)}
            style={{ left: `${2 + ((i * 37) % 86)}%`, animationDuration: `${dur}s`, animationDelay: `${-((i / people.length) * dur + rnd() * 2)}s` }}
          >
            <div className={clsx(s.c4Shape, isToday(p, todayDay) && s.today)} style={{ background: tints[i % tints.length] }}>
              {p.day}
            </div>
            <div className={s.c4String} />
            <div style={{ position: "relative", width: 96 }}>
              {isToday(p, todayDay) && <TodayBadge />}
              <Tag p={p} compact first />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- C5. Chute drop ---------------------------------------------------------------------------
function C5({ people, todayDay }: Props) {
  const dur = Math.max(30, people.length * 3);
  const travel = `${people.length * 170}px`;
  return (
    <div className={clsx(s.stage, s.c5)}>
      <div className={s.c5Chute}>🎂 ARRIVING NOW</div>
      {people.map((p, i) => (
        <div key={p.key} className={clsx(s.c5Item, s.pausable)} style={{ animationDuration: `${dur}s`, animationDelay: `${-(i / people.length) * dur}s`, ["--travel" as string]: travel }}>
          <div style={{ position: "relative", padding: 6, borderRadius: 4, background: color(i) }} className={clsx(isToday(p, todayDay) && s.today)}>
            {isToday(p, todayDay) && <TodayBadge />}
            <Tag p={p} />
          </div>
        </div>
      ))}
      <div className={s.rail} />
    </div>
  );
}

// ---- C6. Calendar belt ------------------------------------------------------------------------
function C6({ people, todayDay }: Props) {
  const first = people[0];
  if (!first) return null;
  const monthIdx = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].indexOf(first.monthName);
  const days = new Date(Date.UTC(first.year, monthIdx + 1, 0)).getUTCDate();
  const dayList = Array.from({ length: days }, (_, i) => i + 1);
  const loop = [...dayList, ...dayList];
  return (
    <div className={clsx(s.stage, s.c6)}>
      <div className={s.track} style={{ animationDuration: `${days * 2.2}s` }}>
        {loop.map((d, i) => {
          const wd = new Date(Date.UTC(first.year, monthIdx, d)).getUTCDay();
          const here = people.filter((p) => p.day === d);
          return (
            <div key={i} className={s.c6Day}>
              {todayDay === d && <span className={s.c6TodayFlag} />}
              <div className={s.c6Slot}>
                {here.slice(0, 3).map((p, j) => (
                  <div key={p.key} style={{ position: "relative", padding: 3, borderRadius: 4, background: color(d + j) }} className={clsx(isToday(p, todayDay) && s.today)}>
                    <div className={s.tag} style={{ padding: "4px 6px" }}>
                      <div className={s.tagName} style={{ fontSize: 11 }}>
                        {p.firstName}
                      </div>
                      <div className={s.tagRole} style={{ fontSize: 9 }}>
                        {p.roleText}
                      </div>
                    </div>
                  </div>
                ))}
                {here.length > 3 && <div className={s.label}>+{here.length - 3} more</div>}
              </div>
              <div className={clsx(s.c6Ruler, (wd === 0 || wd === 6) && s.c6Weekend)}>
                {first.mon} {d}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---- C7. 3D carousel ring ------------------------------------------------------------------------
function C7({ people, todayDay }: Props) {
  const n = Math.max(people.length, 1);
  const radius = Math.max(220, (n * 150) / (2 * Math.PI));
  return (
    <div className={clsx(s.stage, s.c7)}>
      <div className={clsx(s.c7Ring, s.pausable)} style={{ animationDuration: `${Math.max(24, n * 2)}s` }}>
        {people.map((p, i) => (
          <div
            key={p.key}
            className={clsx(s.c7Card, isToday(p, todayDay) && s.today)}
            style={{ background: color(i), transform: `rotateY(${(i * 360) / n}deg) translateZ(${radius}px)` }}
          >
            <div style={{ fontSize: 20 }}>🎂</div>
            <div style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>{p.name}</div>
            <div style={{ fontSize: 10, opacity: 0.85 }}>{p.roleText}</div>
            <div style={{ fontWeight: 800, fontSize: 12, marginTop: 4, color: "#ffe28a" }}>
              {p.mon} {p.day}
            </div>
          </div>
        ))}
      </div>
      <div className={s.c7Title}>{people[0]?.monthName.toUpperCase()} BIRTHDAY CAROUSEL</div>
    </div>
  );
}

// ---- C8. Vertical tag ticker -------------------------------------------------------------------------
function C8({ people, todayDay }: Props) {
  const loop = [...people, ...people];
  const next = todayDay === null ? null : people.find((p) => p.day >= todayDay);
  return (
    <div className={clsx(s.stage, s.c8)}>
      <div className={s.c8Side}>
        <div className={s.label} style={{ color: "#eaaa00", opacity: 1 }}>
          Baggage claim
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{people[0]?.monthName}</div>
        <div style={{ fontSize: 13, color: "#a6c9e7" }}>{people.length} birthdays</div>
        {next && (
          <div style={{ marginTop: 16 }}>
            <div className={s.label}>Next up</div>
            <div style={{ fontWeight: 700 }}>{next.name}</div>
            <div style={{ fontSize: 12, color: "#ffd23f" }}>
              {next.mon} {next.day}
            </div>
          </div>
        )}
      </div>
      <div className={s.c8Window}>
        <div className={clsx(s.c8Track, s.pausable)} style={{ animationDuration: `${Math.max(16, people.length * 2.2)}s` }}>
          {loop.map((p, i) => (
            <div key={`${p.key}-${i}`} className={clsx(s.c8Row, isToday(p, todayDay) && s.today)}>
              <span className={s.c8Date}>
                {p.mon} {String(p.day).padStart(2, "0")}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
                <span style={{ display: "block", fontSize: 11, color: "#a6c9e7", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.roleText}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---- C9. X-ray scanner ------------------------------------------------------------------------------------
function C9({ people, todayDay }: Props) {
  const loop = [...people, ...people];
  const dur = `${Math.max(22, people.length * 3)}s`;
  return (
    <div className={clsx(s.stage, s.c9)}>
      <div className={s.c9Layer}>
        <div className={s.track} style={{ animationDuration: dur }}>
          {loop.map((p, i) => (
            <div key={`n-${p.key}-${i}`} className={clsx(s.c9Bag, isToday(p, todayDay) && s.today)} style={{ background: color(i) }}>
              <div style={{ fontSize: 16 }}>🧳</div>
              <Tag p={p} />
            </div>
          ))}
        </div>
      </div>
      {/* Same belt again in x-ray colours, visible only inside the scanner window. */}
      <div className={clsx(s.c9Layer, s.c9Xray)} aria-hidden>
        <div className={s.track} style={{ animationDuration: dur }}>
          {loop.map((p, i) => (
            <div key={`x-${p.key}-${i}`} className={s.c9XBag}>
              <div style={{ fontSize: 16, filter: "grayscale(1) brightness(2.2)" }}>🎂</div>
              <Tag p={p} />
            </div>
          ))}
        </div>
      </div>
      <div className={s.c9Scanner}>
        <span className={s.c9Light} />
      </div>
      <div className={s.rail} style={{ bottom: 20 }} />
      <div className={s.c9Caption}>SCREENING COMPLETE · CONTENTS: ONE BIRTHDAY EACH</div>
    </div>
  );
}

// ---- C10. Tug train on the tarmac --------------------------------------------------------------------------
function Tug() {
  return (
    <svg viewBox="0 0 92 60" className={s.c10Tug} aria-hidden>
      <rect x="4" y="22" width="84" height="22" rx="4" fill="#eaaa00" />
      <rect x="44" y="4" width="36" height="22" rx="4" fill="#0d2c43" />
      <rect x="50" y="9" width="24" height="11" rx="2" fill="#a6c9e7" />
      <circle cx="20" cy="48" r="9" fill="#111" stroke="#888" strokeWidth="3" />
      <circle cx="72" cy="48" r="9" fill="#111" stroke="#888" strokeWidth="3" />
      <text x="24" y="38" fontSize="10" fontWeight="800" fill="#0d2c43">
        SKY
      </text>
    </svg>
  );
}

function C10({ people, todayDay }: Props) {
  // Earliest birthday at the back (left), so the train reads left to right in date order.
  const carts = (list: P[], k: string) =>
    list.map((p, i) => (
      <div key={`${k}-${p.key}`} className={s.c10Cart}>
        <div style={{ position: "relative", padding: 6, borderRadius: 4, background: color(i) }} className={clsx(isToday(p, todayDay) && s.today)}>
          {isToday(p, todayDay) && <TodayBadge />}
          <Tag p={p} />
        </div>
        <div className={s.c10Bed}>
          <span className={s.c10Hitch} />
          <span className={s.c10Wheel} style={{ left: 14 }} />
          <span className={s.c10Wheel} style={{ right: 14 }} />
        </div>
      </div>
    ));
  return (
    <div className={clsx(s.stage, s.c10)}>
      <div className={s.c10Lines} />
      <div className={s.c10TrainRow}>
        <div className={clsx(s.c10Train, s.pausable)} style={{ animationDuration: `${Math.max(24, people.length * 3)}s`, animationDirection: "reverse" }}>
          {carts(people, "a")}
          <Tug />
          {carts(people, "b")}
          <Tug />
        </div>
      </div>
    </div>
  );
}

const CAROUSELS: { n: string; name: string; motion: string; C: (props: Props) => ReactNode }[] = [
  { n: "C1", name: "Gift-wrapped belt", motion: "The classic claim belt, every bag gift-wrapped with a ribbon; today's birthday glows gold.", C: C1 },
  { n: "C2", name: "Oval carousel from above", motion: "A real carousel loop seen from overhead; tags travel around the oval.", C: C2 },
  { n: "C3", name: "Present conveyor", motion: "Wrapped presents ride the belt and their lids hop open one after another.", C: C3 },
  { n: "C4", name: "Balloon release", motion: "Each birthday is a balloon (the day on it) floating up with their tag on the string.", C: C4 },
  { n: "C5", name: "Chute drop", motion: "Bags drop out of the arrivals chute, bounce onto the belt and ride off.", C: C5 },
  { n: "C6", name: "Calendar belt", motion: "The belt is the month itself: every day passes by, birthdays parked on their date.", C: C6 },
  { n: "C7", name: "3D carousel ring", motion: "A spinning ring of cards in 3D, like a carousel at the fair.", C: C7 },
  { n: "C8", name: "Baggage claim board", motion: "A vertical arrivals ticker that scrolls through the month; 'Next up' on the side.", C: C8 },
  { n: "C9", name: "X-ray scanner", motion: "Bags pass through security; inside the scanner each one shows a cake.", C: C9 },
  { n: "C10", name: "Tug train", motion: "A baggage tug pulls a train of carts across the tarmac, one birthday per cart.", C: C10 }
];

export function BirthdayCarousels({ people, todayDay }: Props) {
  if (people.length === 0) {
    return <p className="text-sm text-brand-grey">Nobody has a birthday on file this month.</p>;
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      {CAROUSELS.map(({ n, name, motion, C }) => (
        <ReplayCard key={n} n={n} title={name} motion={`${motion} Hover to pause.`}>
          {() => <C people={people} todayDay={todayDay} />}
        </ReplayCard>
      ))}
    </div>
  );
}

