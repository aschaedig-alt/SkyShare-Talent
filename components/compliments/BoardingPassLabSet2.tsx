"use client";

// Boarding pass lab, set 2: passes 11-19, the whole-month baggage carousel (20),
// and milestones M7-M10. Preview only.
import type { CSSProperties, ReactNode } from "react";
import { clsx } from "clsx";
import s from "./BoardingPassLabSet2.module.css";
import { seeded, flightNo, Field, ReplayCard, type P } from "./pass-lab-kit";

const what = (p: P) =>
  p.isBday ? "Birthday" : `${p.years} year${p.years === 1 ? "" : "s"}`;

// ---- 11. Luggage tag ----------------------------------------------------------
function P11({ p }: { p: P }) {
  return (
    <div className={clsx(s.wrap, s.tagStage)}>
      <div className={s.tagSwing}>
        <div className={s.tagString} />
        <div className={s.tag}>
          <span className={s.tagHole} />
          <div className={s.label}>SkyShare priority</div>
          <div className={s.big}>{p.name}</div>
          <div style={{ fontSize: 12 }}>{p.roleText}</div>
          <div className={s.tagStripe}>
            {p.isBday ? "DEST · BIRTHDAY" : `DEST · YEAR ${p.years}`}
          </div>
          <div
            style={{ display: "flex", justifyContent: "space-between", gap: 8 }}
          >
            <Field label="Date">
              {p.mon} {p.day}
            </Field>
            <Field label="Flight">{flightNo(p)}</Field>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- 12. Cockpit HUD ----------------------------------------------------------
function P12({ p }: { p: P }) {
  return (
    <div className={s.wrap}>
      <div className={s.hud}>
        <div className={s.horizon} />
        {[30, 70].map((t) => (
          <span key={t} className={s.ladder} style={{ top: `${t}%` }} />
        ))}
        <span className={s.hudCorner} style={{ left: 10, top: 8 }}>
          HDG {String((p.day * 11) % 360).padStart(3, "0")}
        </span>
        <span className={s.hudCorner} style={{ right: 10, top: 8 }}>
          {p.isBday ? "ALT CAKE" : `FL ${p.years * 10}`}
        </span>
        <span
          className={clsx(s.hudCorner, s.blinkSlow)}
          style={{ left: 10, bottom: 8 }}
        >
          ● TARGET LOCKED
        </span>
        <span className={s.hudCorner} style={{ right: 10, bottom: 8 }}>
          {p.mon} {String(p.day).padStart(2, "0")}
        </span>
        <div className={s.hudCenter}>
          <div style={{ fontSize: 11, letterSpacing: 3 }}>
            {p.isBday ? "BIRTHDAY APPROACH" : "ANNIVERSARY APPROACH"}
          </div>
          <div className={s.hudName}>{p.name.toUpperCase()}</div>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            {p.roleText.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- 13. Window seat ----------------------------------------------------------
function P13({ p }: { p: P }) {
  return (
    <div className={s.wrap}>
      <div className={s.cabin}>
        <svg viewBox="0 0 120 160" className={s.windowSvg} aria-hidden>
          <defs>
            <clipPath id={`win-${p.key}`}>
              <rect x="14" y="14" width="92" height="132" rx="40" />
            </clipPath>
          </defs>
          <rect x="4" y="4" width="112" height="152" rx="50" fill="#d8d2c4" />
          <g clipPath={`url(#win-${p.key})`}>
            <rect x="0" y="0" width="120" height="160" fill="#7fb6e6" />
            <rect x="0" y="105" width="120" height="60" fill="#cfe6f7" />
            <g className={s.cloud}>
              <ellipse cx="60" cy="70" rx="30" ry="10" fill="#fff" />
              <ellipse cx="100" cy="110" rx="22" ry="8" fill="#fff" />
            </g>
            <rect
              className={s.shade}
              x="0"
              y="0"
              width="120"
              height="150"
              fill="#ece7dc"
            />
          </g>
          <rect
            x="14"
            y="14"
            width="92"
            height="132"
            rx="40"
            fill="none"
            stroke="#b9b1a0"
            strokeWidth="3"
          />
        </svg>
        <div style={{ minWidth: 0 }}>
          <div className={s.label}>
            Window seat · {p.isBday ? "🎂" : `${p.years}A`}
          </div>
          <div className={s.big}>{p.name}</div>
          <div style={{ fontSize: 13, color: "#466481" }}>{p.roleText}</div>
          <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
            <Field label="Date">
              {p.monthName} {p.day}
            </Field>
            <Field label="Occasion">{what(p)}</Field>
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: "#466481" }}>
            The shade lifts on the best view of the month.
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- 14. Neon sign ------------------------------------------------------------
function P14({ p }: { p: P }) {
  const line = p.isBday
    ? `Happy birthday ${p.firstName}`
    : `${p.years} years ${p.firstName}`;
  return (
    <div className={s.wrap}>
      <div className={s.neon}>
        <div className={clsx(s.neonLine, s.neonPink)}>
          {line.split("").map((ch, i) => (
            <span
              key={i}
              className={clsx(s.neonChar, i === 3 && s.buzz)}
              style={{ animationDelay: `${0.2 + i * 0.06}s` }}
            >
              {ch === " " ? " " : ch}
            </span>
          ))}
        </div>
        <div className={s.neonBlue} style={{ marginTop: 10 }}>
          {p.name.toUpperCase()} · {p.roleText.toUpperCase()}
        </div>
        <div className={s.neonBlue} style={{ marginTop: 4, fontSize: 12 }}>
          {p.mon} {p.day} · NOW BOARDING
        </div>
      </div>
    </div>
  );
}

// ---- 15. Airmail postcard -----------------------------------------------------
function P15({ p }: { p: P }) {
  return (
    <div className={s.wrap}>
      <div className={s.airmail}>
        <div className={s.card}>
          <div className={s.cardText}>
            <div className={s.label}>Par avion · SkyShare</div>
            <div className={s.script} style={{ marginTop: 8 }}>
              Dear {p.firstName},
              <br />
              {p.isBday
                ? "Wishing you the happiest of birthdays from all of us!"
                : `Thank you for ${p.years} wonderful year${p.years === 1 ? "" : "s"} with us.`}
            </div>
            <div style={{ marginTop: 12 }}>
              <div className={s.big} style={{ fontSize: 16 }}>
                {p.name}
              </div>
              <div style={{ fontSize: 12, color: "#466481" }}>
                {p.roleText} · {p.monthName} {p.day}
              </div>
            </div>
          </div>
          <div className={s.stamp}>
            <div className={s.stampInner}>✈</div>
          </div>
          <div className={s.postmark}>
            SKYSHARE
            <br />
            {p.mon} {p.day}
            <br />
            {p.year}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- 16. Radar ----------------------------------------------------------------
function P16({ p }: { p: P }) {
  const rnd = seeded(`${p.key}-radar`);
  const a = rnd() * Math.PI * 2;
  const r = 30 + rnd() * 45;
  return (
    <div className={clsx(s.wrap, s.radarRow)}>
      <div className={s.radar}>
        {[40, 80, 120, 160].map((d) => (
          <span
            key={d}
            className={s.ring}
            style={{ width: d, height: d, left: 90 - d / 2, top: 90 - d / 2 }}
          />
        ))}
        <span className={s.sweep} />
        <span
          className={s.blip}
          style={{ left: 90 + Math.cos(a) * r, top: 90 + Math.sin(a) * r }}
        />
      </div>
      <div className={s.radarCard}>
        <div className={s.label}>Contact acquired</div>
        <div className={s.big}>{p.name}</div>
        <div style={{ fontSize: 13, color: "#466481" }}>{p.roleText}</div>
        <div style={{ display: "flex", gap: 14, marginTop: 8 }}>
          <Field label="Date">
            {p.mon} {p.day}
          </Field>
          <Field label="Squawk">{p.isBday ? "CAKE" : `${p.years}YR`}</Field>
        </div>
      </div>
    </div>
  );
}

// ---- 17. Runway ---------------------------------------------------------------
function P17({ p }: { p: P }) {
  const lights = Array.from({ length: 7 }, (_, i) => i);
  return (
    <div className={s.wrap}>
      <div className={s.runwayStage}>
        <div className={s.runwayHead}>
          <div className={s.label} style={{ color: "#eaaa00", opacity: 1 }}>
            Cleared to land · {p.mon} {p.day}
          </div>
          <div className={s.big}>{p.name}</div>
          <div style={{ fontSize: 12, color: "#a6c9e7" }}>{p.roleText}</div>
        </div>
        <div className={s.runway}>
          <div className={s.centerline} />
          <div className={s.runwayText}>
            {p.isBday ? "B-DAY" : `${p.years}YR`}
          </div>
        </div>
        {lights.map((i) => (
          <span
            key={`l${i}`}
            className={s.light}
            style={{
              left: `calc(50% - ${60 + i * 14}px)`,
              bottom: 10 + i * 12,
              animationDelay: `${-i * 0.15}s`,
            }}
          />
        ))}
        {lights.map((i) => (
          <span
            key={`r${i}`}
            className={s.light}
            style={{
              left: `calc(50% + ${54 + i * 14}px)`,
              bottom: 10 + i * 12,
              animationDelay: `${-i * 0.15}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ---- 18. Constellation --------------------------------------------------------
function P18({ p }: { p: P }) {
  // A small plane traced in stars.
  const pts: [number, number][] = [
    [60, 100],
    [150, 92],
    [250, 90],
    [360, 95],
    [440, 100],
    [360, 105],
    [250, 110],
    [150, 108],
    [60, 100],
    [250, 90],
    [210, 40],
    [250, 90],
    [250, 110],
    [210, 160],
    [250, 110],
    [150, 100],
    [130, 70],
    [150, 100],
    [130, 130],
  ];
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const rnd = seeded(`${p.key}-sky`);
  const bg = Array.from(
    { length: 40 },
    () => [rnd() * 520, rnd() * 220, rnd() * 2.2] as const,
  );
  return (
    <div className={s.wrap}>
      <svg
        viewBox="0 0 520 220"
        className={s.sky}
        style={{ width: "100%", height: "auto", display: "block" }}
        aria-hidden
      >
        {bg.map(([x, y, delay], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="1.2"
            fill="#fff"
            className={s.twinkle}
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
        <path
          d={d}
          fill="none"
          stroke="#a6c9e7"
          strokeWidth="1.5"
          className={s.draw}
        />
        {pts.map(([x, y], i) => (
          <circle key={`s${i}`} cx={x} cy={y} r="3.2" fill="#ffe28a" />
        ))}
        <g className={s.fadeIn}>
          <text
            x="260"
            y="195"
            textAnchor="middle"
            fill="#fff"
            fontSize="20"
            fontWeight="700"
          >
            {p.name}
          </text>
          <text
            x="260"
            y="213"
            textAnchor="middle"
            fill="#a6c9e7"
            fontSize="11"
            letterSpacing="2"
          >
            {`${p.roleText.toUpperCase()} · ${p.mon} ${p.day} · ${p.isBday ? "A STAR IS BORN" : `${p.years} YEARS IN OUR SKY`}`}
          </text>
        </g>
      </svg>
    </div>
  );
}

// ---- 19. Tri-fold -------------------------------------------------------------
function P19({ p }: { p: P }) {
  return (
    <div className={s.wrap}>
      <div className={s.fold}>
        <div className={clsx(s.panel, s.panelLeft)}>
          <div className={s.label} style={{ color: "#eaaa00", opacity: 1 }}>
            SkyShare
          </div>
          <div style={{ fontSize: 26, marginTop: 10 }}>
            {p.isBday ? "🎂" : "✈"}
          </div>
          <div style={{ fontSize: 12, marginTop: 8, color: "#a6c9e7" }}>
            Open me
          </div>
        </div>
        <div className={s.panel}>
          <div className={s.label}>Passenger</div>
          <div className={s.big} style={{ fontSize: 17 }}>
            {p.name}
          </div>
          <div style={{ fontSize: 12, color: "#466481" }}>{p.roleText}</div>
        </div>
        <div className={clsx(s.panel, s.panelRight)}>
          <Field label="Date">
            {p.mon} {p.day}
          </Field>
          <div style={{ height: 10 }} />
          <Field label="Occasion">{what(p)}</Field>
        </div>
      </div>
    </div>
  );
}

// ---- 20. Baggage carousel (everyone this month) ---------------------------------
const BAG_COLORS = [
  "#0d2c43",
  "#466481",
  "#c2252b",
  "#1d7a74",
  "#8a6fd1",
  "#b8860b",
];

export function PassSet2({ people }: { people: P[] }) {
  const loop = [...people, ...people];
  return (
    <ReplayCard
      n="20"
      title="Baggage carousel: the whole month at once"
      motion="Every celebrant this month rides the belt as a bag with a tag. Hover to stop it. This could be the email's opening strip."
      wide
    >
      {() => (
        <div className={s.belt}>
          <div
            className={s.beltTrack}
            style={{ animationDuration: `${Math.max(18, people.length * 3)}s` }}
          >
            {loop.map((p, i) => (
              <div
                key={`${p.key}-${i}`}
                className={s.bag}
                style={{
                  background: BAG_COLORS[i % BAG_COLORS.length],
                  animationDelay: `${(i % 5) * -0.4}s`,
                }}
              >
                <span className={s.bagHandle} />
                <div style={{ fontSize: 22 }}>{p.isBday ? "🎂" : "🎉"}</div>
                <div className={s.bagTag}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {p.name}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "#466481",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {p.roleText}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, marginTop: 2 }}>
                    {p.mon} {p.day} · {p.isBday ? "B-day" : `${p.years} yr`}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className={s.beltRail} />
        </div>
      )}
    </ReplayCard>
  );
}

// ---- milestones M7-M10 -----------------------------------------------------------
function M7({ p }: { p: P }) {
  return (
    <div
      className={s.wrap}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
      }}
    >
      <svg viewBox="0 0 220 170" width="200" height="155" aria-hidden>
        <g className={s.sparkStar}>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={110 + Math.cos(a) * 8}
                y1={40 + Math.sin(a) * 8}
                x2={110 + Math.cos(a) * 20}
                y2={40 + Math.sin(a) * 20}
                stroke="#eaaa00"
                strokeWidth="3"
                strokeLinecap="round"
              />
            );
          })}
        </g>
        {[
          { cls: s.glassL, x: 70 },
          { cls: s.glassR, x: 150 },
        ].map(({ cls, x }) => (
          <g key={x} className={cls}>
            <path
              d={`M${x - 20} 60 L${x + 20} 60 L${x + 8} 110 L${x - 8} 110 Z`}
              fill="#fff6cf"
              stroke="#c9a23a"
              strokeWidth="2"
            />
            <path
              d={`M${x - 16} 72 L${x + 16} 72 L${x + 7} 108 L${x - 7} 108 Z`}
              fill="#f3d46b"
            />
            <line
              x1={x}
              y1="110"
              x2={x}
              y2="145"
              stroke="#c9a23a"
              strokeWidth="3"
            />
            <line
              x1={x - 14}
              y1="148"
              x2={x + 14}
              y2="148"
              stroke="#c9a23a"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {[0, 1, 2].map((b) => (
              <circle
                key={b}
                cx={x - 6 + b * 6}
                cy="100"
                r="2"
                fill="#fff"
                className={s.bubble}
                style={{ animationDelay: `${b * 0.6}s` }}
              />
            ))}
          </g>
        ))}
      </svg>
      <div style={{ minWidth: 0 }}>
        <div className={s.label}>Cheers to</div>
        <div className={s.big} style={{ fontSize: 30 }}>
          {p.years} years
        </div>
        <div className={s.big}>{p.name}</div>
        <div style={{ fontSize: 13, color: "#466481" }}>
          {p.roleText} · {p.monthName} {p.day}
        </div>
      </div>
    </div>
  );
}

function M8({ p }: { p: P }) {
  return (
    <div className={s.wrap}>
      <div className={s.plaque}>
        <div className={s.label}>SkyShare · in recognition of</div>
        <div
          style={{
            fontFamily: "Georgia, serif",
            fontSize: 26,
            fontWeight: 700,
            marginTop: 6,
          }}
        >
          <span className={s.engrave}>{p.name}</span>
        </div>
        <div
          style={{ fontFamily: "Georgia, serif", fontSize: 15, marginTop: 6 }}
        >
          <span className={clsx(s.engrave, s.engrave2)}>
            {p.years} years of service · {p.roleText}
          </span>
        </div>
        <div className={s.label} style={{ marginTop: 10 }}>
          {p.monthName} {p.day}, {p.year}
        </div>
        <span className={s.plaqueShine} />
      </div>
    </div>
  );
}

function M9({ p }: { p: P }) {
  const colors = ["#eaaa00", "#ff7ab8", "#a6c9e7", "#7ee07e"];
  const bursts = [
    { x: "22%", y: 60, delay: 0, c: colors[0] },
    { x: "50%", y: 40, delay: 0.7, c: colors[1] },
    { x: "78%", y: 65, delay: 1.3, c: colors[2] },
  ];
  return (
    <div className={s.wrap}>
      <div className={s.night}>
        {bursts.map((b, bi) => (
          <div key={bi} className={s.burst} style={{ left: b.x, top: b.y }}>
            {Array.from({ length: 16 }, (_, i) => {
              const a = (i / 16) * Math.PI * 2;
              return (
                <span
                  key={i}
                  className={s.spark}
                  style={
                    {
                      background: b.c,
                      animationDelay: `${b.delay}s`,
                      "--dx": `${Math.cos(a) * 55}px`,
                      "--dy": `${Math.sin(a) * 55}px`,
                    } as CSSProperties
                  }
                />
              );
            })}
          </div>
        ))}
        <div className={s.nightText}>
          <div className={s.label} style={{ color: "#eaaa00", opacity: 1 }}>
            {p.years} years · {p.monthName} {p.day}
          </div>
          <div className={s.big}>{p.name}</div>
          <div style={{ fontSize: 12, color: "#a6c9e7" }}>{p.roleText}</div>
        </div>
      </div>
    </div>
  );
}

function M10({ p }: { p: P }) {
  return (
    <div className={s.wrap} style={{ textAlign: "center" }}>
      <svg
        viewBox="0 0 220 200"
        width="200"
        height="182"
        aria-hidden
        style={{ overflow: "visible", display: "block", margin: "0 auto" }}
      >
        <defs>
          <linearGradient id={`medal-${p.key}`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#ffe28a" />
            <stop offset="0.5" stopColor="#eaaa00" />
            <stop offset="1" stopColor="#a87800" />
          </linearGradient>
          <clipPath id={`medalClip-${p.key}`}>
            <circle cx="110" cy="130" r="52" />
          </clipPath>
        </defs>
        <g className={s.medalDrop}>
          <path d="M80 0 L100 0 L118 80 L98 80 Z" fill="#0d2c43" />
          <path d="M140 0 L120 0 L102 80 L122 80 Z" fill="#466481" />
          <circle
            cx="110"
            cy="130"
            r="54"
            fill={`url(#medal-${p.key})`}
            stroke="#8a6a1f"
            strokeWidth="3"
          />
          <circle
            cx="110"
            cy="130"
            r="42"
            fill="none"
            stroke="#fff3c4"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <text
            x="110"
            y="142"
            textAnchor="middle"
            fontSize="38"
            fontWeight="800"
            fill="#0d2c43"
          >
            {p.years}
          </text>
          <text
            x="110"
            y="160"
            textAnchor="middle"
            fontSize="9"
            letterSpacing="2"
            fill="#0d2c43"
          >
            YEARS
          </text>
          <g clipPath={`url(#medalClip-${p.key})`}>
            <rect
              x="80"
              y="70"
              width="40"
              height="130"
              fill="#fff"
              opacity="0.55"
              transform="rotate(20 110 130)"
              className={s.medalShine}
            />
          </g>
        </g>
      </svg>
      <div className={s.big}>{p.name}</div>
      <div style={{ fontSize: 13, color: "#466481" }}>
        {p.roleText} · {p.monthName} {p.day}
      </div>
    </div>
  );
}

export const PASSES_2: {
  n: number;
  name: string;
  motion: string;
  C: (props: { p: P }) => ReactNode;
}[] = [
  {
    n: 11,
    name: "Luggage tag",
    motion: "A gold priority tag swinging gently on its string.",
    C: P11,
  },
  {
    n: 12,
    name: "Cockpit heads-up display",
    motion:
      "Green HUD: the horizon banks, scanlines roll, the target is locked on them.",
    C: P12,
  },
  {
    n: 13,
    name: "Window seat",
    motion: "The window shade lifts and clouds drift past outside.",
    C: P13,
  },
  {
    n: 14,
    name: "Neon sign",
    motion:
      "Their name flickers on letter by letter in pink neon, with a buzz.",
    C: P14,
  },
  {
    n: 15,
    name: "Airmail postcard",
    motion: "Red-and-blue airmail border marches; a postmark stamps on.",
    C: P15,
  },
  {
    n: 16,
    name: "Radar contact",
    motion:
      "The radar sweep circles; their blip lights up each time it passes.",
    C: P16,
  },
  {
    n: 17,
    name: "Runway lights",
    motion: "Approach lights chase toward their name painted on the runway.",
    C: P17,
  },
  {
    n: 18,
    name: "Constellation",
    motion: "Stars join up into a plane, then their name appears beneath it.",
    C: P18,
  },
  {
    n: 19,
    name: "Tri-fold reveal",
    motion: "The pass is folded in three and opens up, panel by panel.",
    C: P19,
  },
];

export const MILESTONES_2: {
  n: string;
  name: string;
  motion: string;
  C: (props: { p: P }) => ReactNode;
}[] = [
  {
    n: "M7",
    name: "Champagne toast",
    motion: "Two glasses clink, bubbles rise, a spark pops between them.",
    C: M7,
  },
  {
    n: "M8",
    name: "Engraved plaque",
    motion:
      "Their name engraves itself into a brass plaque, then a shine sweeps across.",
    C: M8,
  },
  {
    n: "M9",
    name: "Fireworks",
    motion: "Three bursts over the airfield in SkyShare colors.",
    C: M9,
  },
  {
    n: "M10",
    name: "Service medal",
    motion: "A medal drops on its ribbon, swings, and catches the light.",
    C: M10,
  },
];
