"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { Plane, Info } from "lucide-react";
import { Card } from "@/components/compliments/Card";
import s from "./BoardingPassLab.module.css";
import {
  enrichPerson,
  seeded,
  flightNo,
  occasion,
  seat,
  Field,
  ReplayCard,
  type LabPerson,
  type P,
} from "./pass-lab-kit";
import { PassSet2, MILESTONES_2, PASSES_2 } from "./BoardingPassLabSet2";
import { BirthdayCarousels } from "./BoardingPassLabSet3";
import { MonthlyThemes, type ThemeMonth } from "./BoardingPassLabSet4";

export type { LabPerson } from "./pass-lab-kit";

// ---- the ten passes -----------------------------------------------------------

function P1({ p }: { p: P }) {
  return (
    <div className={clsx(s.pass, s.p1)}>
      <div className={s.p1Band} />
      <div className={s.p1Main}>
        <div
          className={s.label}
          style={{ color: "#eaaa00", opacity: 1, fontWeight: 700 }}
        >
          SkyShare · Boarding pass
        </div>
        <div className={s.big}>{p.name}</div>
        <div className={s.mid} style={{ color: "#466481" }}>
          {p.roleText}
        </div>
        <div className={s.p1Route}>
          <span className={s.p1Plane}>✈</span>
        </div>
        <div className={s.p1Ends}>
          <span>SKY</span>
          <span>{p.isBday ? "CAKE" : `YR ${p.years}`}</span>
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 10 }}>
          <Field label="Date">
            {p.mon} {p.day}
          </Field>
          <Field label="Flight">{flightNo(p)}</Field>
          <Field label="Occasion">{occasion(p)}</Field>
        </div>
      </div>
      <div className={s.p1Stub}>
        <div className={s.label}>Seat</div>
        <div className={s.big} style={{ fontSize: 28 }}>
          {seat(p)}
        </div>
        <div className={s.label} style={{ marginTop: 8 }}>
          Gate
        </div>
        <div style={{ fontWeight: 700 }}>{p.isBday ? "B-DAY" : "A-NNIV"}</div>
        <div className={s.p1StubHint}>Hover to tear ✂</div>
      </div>
    </div>
  );
}

function Flaps({ text, start = 0 }: { text: string; start?: number }) {
  return (
    <div className={s.p2Row} style={{ columnGap: 10 }}>
      {/* One unbreakable group per word, so a narrow screen wraps between
          words ("JONATHAN / GLEISBERG"), never inside one. */}
      {text
        .toUpperCase()
        .split(" ")
        .map((word, w, words) => {
          const offset = words.slice(0, w).join(" ").length + (w ? 1 : 0);
          return (
            <span
              key={w}
              style={{ display: "inline-flex", gap: 2, whiteSpace: "nowrap" }}
            >
              {word.split("").map((ch, i) => (
                <span
                  key={i}
                  className={s.flap}
                  style={{ animationDelay: `${start + (offset + i) * 0.07}s` }}
                >
                  {ch}
                </span>
              ))}
            </span>
          );
        })}
    </div>
  );
}

function P2({ p }: { p: P }) {
  return (
    <div className={clsx(s.pass, s.p2)}>
      <div className={s.label} style={{ color: "#8aa0b2" }}>
        SkyShare departures · now celebrating
      </div>
      <Flaps text={p.name} />
      <div className={s.p2Grid}>
        <div>
          <div className={s.label}>Role</div>
          <div className={s.p2Val} style={{ fontSize: 12 }}>
            {p.roleText.toUpperCase()}
          </div>
        </div>
        <div>
          <div className={s.label}>Date</div>
          <div className={s.p2Val}>
            {p.mon} {String(p.day).padStart(2, "0")}
          </div>
        </div>
        <div>
          <div className={s.label}>Status</div>
          <div className={clsx(s.p2Val, s.p2Status)}>
            {p.isBday ? "CAKE ON TIME" : "ON TIME"}
          </div>
        </div>
      </div>
      <Flaps
        text={p.isBday ? "HAPPY BIRTHDAY" : `${p.years} YEARS`}
        start={1.4}
      />
    </div>
  );
}

function P3({ p }: { p: P }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  return (
    <div
      className={s.p3Wrap}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setTilt({
          rx: ((e.clientY - r.top) / r.height - 0.5) * -14,
          ry: ((e.clientX - r.left) / r.width - 0.5) * 18,
        });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
    >
      <div
        className={clsx(s.pass, s.p3)}
        style={
          { "--rx": `${tilt.rx}deg`, "--ry": `${tilt.ry}deg` } as CSSProperties
        }
      >
        <div className={s.p3Holo} />
        <div className={s.label}>SkyShare · Gold class</div>
        <div className={s.p3Name}>{p.name}</div>
        <div className={s.mid}>{p.roleText}</div>
        <div style={{ display: "flex", gap: 18, marginTop: 16 }}>
          <Field label="Date">
            {p.monthName} {p.day}
          </Field>
          <Field label="Class">
            {p.isBday ? "Birthday" : `${p.years}-year`}
          </Field>
          <Field label="Seat">{seat(p)}</Field>
        </div>
        <div className={s.label} style={{ marginTop: 14 }}>
          Move your mouse over the pass
        </div>
      </div>
    </div>
  );
}

function P4({ p }: { p: P }) {
  const rnd = seeded(p.key);
  const cells = Array.from({ length: 121 }, (_, i) => {
    const r = Math.floor(i / 11);
    const c = i % 11;
    const corner = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
    return corner ? !(r % 2 === 1 && c % 2 === 1) : rnd() > 0.5;
  });
  return (
    <div className={clsx(s.pass, s.p4)}>
      <div className={s.p4Head}>
        <span className={s.p4Logo}>SKYSHARE</span>
        <Field label="Date">
          {p.mon} {p.day}
        </Field>
      </div>
      <div className={s.p4Strip}>
        <div className={s.label}>Passenger</div>
        <div className={s.big}>{p.name}</div>
        <div className={s.mid} style={{ color: "#a6c9e7" }}>
          {p.roleText}
        </div>
      </div>
      <div className={s.p4Fields}>
        <Field label="Flight">{flightNo(p)}</Field>
        <Field label="Occasion">
          {p.isBday ? "Birthday" : `${p.years} yrs`}
        </Field>
        <Field label="Seat">{seat(p)}</Field>
      </div>
      <div className={s.p4Qr}>
        {cells.map((on, i) => (
          <span
            key={i}
            className={clsx(s.qrCell, !on && s.qrOff)}
            style={{
              animationDelay: `${0.6 + (i % 11) * 0.04 + Math.floor(i / 11) * 0.04}s`,
            }}
          />
        ))}
      </div>
      <div className={s.label} style={{ textAlign: "center" }}>
        Scan to send {p.firstName} a wish
      </div>
    </div>
  );
}

function P5({ p }: { p: P }) {
  const rnd = seeded(`${p.key}-stars`);
  const stars = Array.from({ length: 34 }, () => ({
    left: rnd() * 100,
    top: rnd() * 60,
    delay: rnd() * 2.4,
  }));
  return (
    <div className={s.stage}>
      <div className={clsx(s.pass, s.p5)}>
        {stars.map((st, i) => (
          <span
            key={i}
            className={s.star}
            style={{
              left: `${st.left}%`,
              top: `${st.top}%`,
              animationDelay: `${st.delay}s`,
            }}
          />
        ))}
        <span className={s.p5Moon} />
        <div className={s.p5Jet}>
          <span className={s.p5Trail} />
          <span style={{ fontSize: 18 }}>✈</span>
        </div>
        <div className={s.p5Body}>
          <div className={s.label} style={{ color: "#a6c9e7" }}>
            Red-eye to {p.isBday ? "your birthday" : `year ${p.years}`}
          </div>
          <div className={clsx(s.big, s.p5Glow)}>{p.name}</div>
          <div className={s.mid} style={{ color: "#a6c9e7" }}>
            {p.roleText}
          </div>
          <div
            style={{ display: "flex", gap: 18, marginTop: 10, color: "#fff" }}
          >
            <Field label="Arrives">
              {p.mon} {p.day}
            </Field>
            <Field label="Flight">{flightNo(p)}</Field>
          </div>
        </div>
      </div>
    </div>
  );
}

function P6({ p }: { p: P }) {
  return (
    <div className={s.stage}>
      <div className={clsx(s.pass, s.p6, s.p6Shake)}>
        <div className={s.label}>SkyShare · Passport of the month</div>
        <div className={s.big} style={{ fontFamily: "Georgia, serif" }}>
          {p.name}
        </div>
        <div className={s.mid} style={{ color: "#466481" }}>
          {p.roleText}
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 14 }}>
          <Field label="Entry date">
            {p.day} {p.mon}
          </Field>
          <Field label="Purpose">
            {p.isBday ? "Celebration" : "Long stay"}
          </Field>
        </div>
        <div className={s.p6Stamp}>
          {p.isBday ? "CLEARED" : `${p.years} YEARS`}
          <br />
          <span style={{ fontSize: 10 }}>
            {p.isBday ? "FOR CAKE" : "WELCOME BACK"}
          </span>
        </div>
      </div>
    </div>
  );
}

function P7({ p }: { p: P }) {
  const stops = p.isBday
    ? ["LAST YR", "TODAY"]
    : Array.from({ length: Math.min(p.years, 10) + 1 }, (_, i) =>
        String(p.year - Math.min(p.years, 10) + i),
      );
  const path = "M 20 110 Q 260 -30 500 110";
  // Points along the quadratic curve for the year markers.
  const pt = (t: number) => ({
    x: (1 - t) ** 2 * 20 + 2 * (1 - t) * t * 260 + t * t * 500,
    y: (1 - t) ** 2 * 110 + 2 * (1 - t) * t * -30 + t * t * 110,
  });
  return (
    <div className={clsx(s.pass, s.p7)}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div className="min-w-0">
          <div className={s.label}>SkyShare route map</div>
          <div className={s.big}>{p.name}</div>
          <div className={s.mid} style={{ color: "#466481" }}>
            {p.roleText}
          </div>
        </div>
        <Field label={p.isBday ? "Birthday" : "Anniversary"}>
          {p.monthName} {p.day}
        </Field>
      </div>
      <div className={s.p7Map}>
        <svg viewBox="0 0 520 140" aria-hidden>
          <path
            d={path}
            fill="none"
            stroke="#a6c9e7"
            strokeWidth="3"
            className={s.p7Path}
          />
          {stops.map((label, i) => {
            const { x, y } = pt(
              stops.length === 1 ? 0 : i / (stops.length - 1),
            );
            return (
              <g key={label}>
                <circle
                  cx={x}
                  cy={y}
                  r="5"
                  fill={i === stops.length - 1 ? "#eaaa00" : "#0d2c43"}
                />
                {(i === 0 || i === stops.length - 1 || stops.length <= 6) && (
                  <text
                    x={x}
                    y={y + 22}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#466481"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
          <text
            className={s.p7Plane}
            style={{ offsetPath: `path("${path}")` } as CSSProperties}
            fontSize="20"
            dy="7"
            fill="#0d2c43"
          >
            ✈
          </text>
        </svg>
      </div>
    </div>
  );
}

function P8({ p }: { p: P }) {
  return (
    <div className={s.p8Printer}>
      <div className={s.p8Slot} />
      <div className={s.p8Clip}>
        <div className={s.p8Paper}>
          <div style={{ textAlign: "center", fontWeight: 700 }}>
            *** SKYSHARE ***
          </div>
          <div style={{ textAlign: "center" }}>BOARDING RECEIPT</div>
          <div className={s.p8Rule} />
          <div>PAX: {p.name.toUpperCase()}</div>
          <div>ROLE: {p.roleText.toUpperCase()}</div>
          <div>
            DATE: {p.mon} {String(p.day).padStart(2, "0")} {p.year}
          </div>
          <div>FLT: {flightNo(p)}</div>
          <div className={s.p8Rule} />
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{p.isBday ? "BIRTHDAY CAKE" : `YEARS FLOWN`}</span>
            <span>{p.isBday ? "1 x 🎂" : p.years}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>GRATITUDE</span>
            <span>∞</span>
          </div>
          <div className={s.p8Rule} />
          <div style={{ textAlign: "center" }}>
            THANK YOU FOR FLYING WITH US
          </div>
        </div>
      </div>
    </div>
  );
}

function P9({ p }: { p: P }) {
  return (
    <div className={clsx(s.pass, s.p9)}>
      <div className={s.p9Sun} />
      <div className={s.label} style={{ position: "relative" }}>
        SkyShare jet set · {p.year}
      </div>
      <div className={s.p9Script}>
        {p.isBday ? "Happy birthday," : "Bon voyage,"}
      </div>
      <div className={s.big} style={{ position: "relative" }}>
        {p.name}
      </div>
      <div className={s.p9Stripe} />
      <div
        style={{
          position: "relative",
          display: "flex",
          gap: 18,
          flexWrap: "wrap",
        }}
      >
        <Field label="Role">{p.roleText}</Field>
        <Field label="Date">
          {p.monthName} {p.day}
        </Field>
        <Field label={p.isBday ? "Cabin" : "Jet set since"}>
          {p.isBday ? "Party" : p.year - p.years}
        </Field>
      </div>
    </div>
  );
}

function P10({ p }: { p: P }) {
  const rnd = seeded(`${p.key}-bars`);
  const bars = Array.from({ length: 46 }, () => 1 + Math.floor(rnd() * 4));
  const colors = [
    "#eaaa00",
    "#466481",
    "#e4607a",
    "#2bb3a3",
    "#a6c9e7",
    "#0d2c43",
  ];
  const pieces = Array.from({ length: 26 }, (_, i) => ({
    dx: `${Math.round((rnd() - 0.5) * 520)}px`,
    dy: `${Math.round((rnd() - 0.8) * 260)}px`,
    rot: `${Math.round(rnd() * 720)}deg`,
    color: colors[i % colors.length],
  }));
  return (
    <div className={clsx(s.pass, s.p10)} style={{ overflow: "visible" }}>
      <div
        style={{ display: "flex", justifyContent: "space-between", gap: 10 }}
      >
        <div className="min-w-0">
          <div className={s.label}>Gate check · SkyShare</div>
          <div className={s.big}>{p.name}</div>
          <div className={s.mid} style={{ color: "#466481" }}>
            {p.roleText}
          </div>
        </div>
        <Field label="Date">
          {p.mon} {p.day}
        </Field>
      </div>
      <div className={s.p10Code}>
        {bars.map((w, i) => (
          <span
            key={i}
            className={s.bar}
            style={{ width: w * 2, opacity: i % 7 === 3 ? 0 : 1 }}
          />
        ))}
        <span className={s.laser} />
      </div>
      <div style={{ position: "relative" }}>
        <span className={clsx(s.p10Status, s.p10Ok)}>
          ✓ {p.isBday ? "CLEARED FOR CAKE" : `BOARDING · YEAR ${p.years}`}
        </span>
        {pieces.map((c, i) => (
          <span
            key={i}
            className={s.confetti}
            style={
              {
                background: c.color,
                "--dx": c.dx,
                "--dy": c.dy,
                "--rot": c.rot,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

// ---- milestone concepts -----------------------------------------------------

function M1({ p }: { p: P }) {
  return (
    <div className={s.m1Wrap}>
      <div className={s.m1Card}>
        <div
          className={s.m1Face}
          style={{ background: "#fff", border: "1px solid #d5dde6" }}
        >
          <div className={s.label}>Economy · SkyShare</div>
          <div className={s.big}>{p.name}</div>
          <div className={s.mid} style={{ color: "#466481" }}>
            {p.roleText}
          </div>
          <div style={{ display: "flex", gap: 16, marginTop: 18 }}>
            <Field label="Seat">32C</Field>
            <Field label="Date">
              {p.mon} {p.day}
            </Field>
          </div>
        </div>
        <div className={clsx(s.m1Face, s.m1Back)}>
          <div className={s.label} style={{ color: "#eaaa00", opacity: 1 }}>
            ★ Upgraded to first class
          </div>
          <div className={s.big}>{p.name}</div>
          <div className={s.mid} style={{ color: "#a6c9e7" }}>
            {p.years} years with SkyShare
          </div>
          <div style={{ display: "flex", gap: 16, marginTop: 18 }}>
            <Field label="Seat">{p.years}A</Field>
            <Field label="Lounge">Unlimited</Field>
          </div>
        </div>
      </div>
    </div>
  );
}

function M2({ p }: { p: P }) {
  const max = 25;
  const angle = -120 + (Math.min(p.years, max) / max) * 240;
  const ticks = Array.from({ length: 6 }, (_, i) => i * 5);
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 16,
        justifyContent: "center",
      }}
    >
      <svg viewBox="0 0 200 200" width="190" height="190" aria-hidden>
        <circle cx="100" cy="100" r="96" fill="#0d2c43" />
        <circle
          cx="100"
          cy="100"
          r="86"
          fill="#08131d"
          stroke="#466481"
          strokeWidth="2"
        />
        {ticks.map((t) => {
          const a = ((-120 + (t / max) * 240 - 90) * Math.PI) / 180;
          return (
            <g key={t}>
              <line
                x1={100 + Math.cos(a) * 70}
                y1={100 + Math.sin(a) * 70}
                x2={100 + Math.cos(a) * 82}
                y2={100 + Math.sin(a) * 82}
                stroke="#fff"
                strokeWidth="3"
              />
              <text
                x={100 + Math.cos(a) * 56}
                y={104 + Math.sin(a) * 56}
                textAnchor="middle"
                fontSize="12"
                fill="#a6c9e7"
                fontWeight="700"
              >
                {t}
              </text>
            </g>
          );
        })}
        <text
          x="100"
          y="140"
          textAnchor="middle"
          fontSize="9"
          letterSpacing="2"
          fill="#eaaa00"
        >
          YEARS
        </text>
        <g
          className={s.m2Needle}
          style={{ "--angle": `${angle}deg` } as CSSProperties}
        >
          <line
            x1="100"
            y1="112"
            x2="100"
            y2="66"
            stroke="#eaaa00"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
        <circle cx="100" cy="100" r="8" fill="#eaaa00" />
      </svg>
      <div style={{ minWidth: 0 }}>
        <div className={s.label}>Altitude reached</div>
        <div className={s.big} style={{ fontSize: 34 }}>
          FL {p.years * 10}
        </div>
        <div className={s.big}>{p.name}</div>
        <div className={s.mid} style={{ color: "#466481" }}>
          {p.roleText} · {p.years} years
        </div>
      </div>
    </div>
  );
}

function M3({ p }: { p: P }) {
  return (
    <svg
      viewBox="0 0 520 200"
      className={s.m3Sky}
      style={{ width: "100%", height: "auto", display: "block" }}
      aria-hidden
    >
      <g className={s.m3Cloud} opacity="0.85">
        <ellipse cx="80" cy="160" rx="50" ry="16" fill="#fff" />
        <ellipse cx="420" cy="40" rx="44" ry="13" fill="#fff" />
      </g>
      <text
        x="260"
        y="120"
        textAnchor="middle"
        fontSize="110"
        fontFamily="Georgia, serif"
        fontStyle="italic"
        fontWeight="700"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        className={s.m3Draw}
      >
        {p.years} yrs
      </text>
      <text
        x="260"
        y="168"
        textAnchor="middle"
        fontSize="18"
        fontWeight="700"
        fill="#0d2c43"
      >
        {p.name} · {p.roleText}
      </text>
      <text
        x="260"
        y="188"
        textAnchor="middle"
        fontSize="11"
        letterSpacing="3"
        fill="#0d2c43"
      >
        WRITTEN IN THE SKY · {p.mon} {p.day}
      </text>
    </svg>
  );
}

function M4({ p }: { p: P }) {
  const feathers = [0, 1, 2, 3, 4];
  return (
    <div style={{ textAlign: "center" }}>
      <svg
        viewBox="0 0 440 150"
        style={{ width: "100%", maxWidth: 440, height: "auto" }}
        className={s.m4Float}
        aria-hidden
      >
        <defs>
          <linearGradient id="wingGold" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ffe28a" />
            <stop offset="0.5" stopColor="#eaaa00" />
            <stop offset="1" stopColor="#a87800" />
          </linearGradient>
          <linearGradient id="wingShine" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id="wingClip">
            {/* A clipPath may only hold shapes, never a <g>, so the feathers are flat. */}
            {feathers.flatMap((i) => [
              <rect
                key={`l${i}`}
                x={150 - (5 - i) * 26}
                y={44 + i * 13}
                width={(5 - i) * 26 + 40}
                height="10"
                rx="4"
              />,
              <rect
                key={`r${i}`}
                x="250"
                y={44 + i * 13}
                width={(5 - i) * 26 + 40}
                height="10"
                rx="4"
              />,
            ])}
            <circle cx="220" cy="75" r="42" />
          </clipPath>
        </defs>
        <g clipPath="url(#wingClip)">
          <rect x="0" y="0" width="440" height="150" fill="url(#wingGold)" />
          <rect
            x="120"
            y="0"
            width="200"
            height="150"
            fill="url(#wingShine)"
            className={s.m4Shine}
          />
        </g>
        <circle cx="220" cy="75" r="34" fill="#0d2c43" />
        <text
          x="220"
          y="85"
          textAnchor="middle"
          fontSize="30"
          fontWeight="800"
          fill="#eaaa00"
        >
          {p.years}
        </text>
      </svg>
      <div className={s.big}>{p.name}</div>
      <div className={s.mid} style={{ color: "#466481" }}>
        {p.roleText} · earned their {p.years}-year wings · {p.monthName} {p.day}
      </div>
    </div>
  );
}

function Odometer({ value }: { value: number }) {
  const digits = String(value).split("");
  return (
    <span style={{ fontSize: 30 }}>
      {digits.map((d, i) => (
        <span key={i} className={s.m5Digit}>
          <span
            className={s.m5Reel}
            style={
              {
                "--to": `-${Number(d) * 1.2 + 12}em`,
                animationDelay: `${i * 0.15}s`,
              } as CSSProperties
            }
          >
            {[...Array(10).keys(), ...Array(10).keys()].map((n, j) => (
              <span key={j} style={{ display: "block" }}>
                {n}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

function M5({ p }: { p: P }) {
  const days = Math.round(
    (Date.UTC(p.year, monthIdx(p), p.day) -
      Date.UTC(p.year - p.years, monthIdx(p), p.day)) /
      86400000,
  );
  return (
    <div style={{ textAlign: "center" }}>
      <div className={s.label}>Days flown with SkyShare</div>
      <div style={{ margin: "8px 0" }}>
        <Odometer value={days} />
      </div>
      <div className={s.big}>{p.name}</div>
      <div className={s.mid} style={{ color: "#466481" }}>
        {p.roleText} · {p.years} years on {p.monthName} {p.day}
      </div>
    </div>
  );
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const monthIdx = (p: P) => Math.max(0, MONTHS.indexOf(p.monthName));

function M6({ p }: { p: P }) {
  return (
    <div className={s.m6}>
      <span className={s.m6Beam} style={{ left: "18%" }} />
      <span
        className={s.m6Beam}
        style={{ right: "18%", animationDelay: "-1.5s" }}
      />
      <div className={s.m6Inside}>
        <div className={s.label} style={{ color: "#eaaa00", opacity: 1 }}>
          Now rolling out · {p.years} years
        </div>
        <div className={s.big} style={{ fontSize: 26 }}>
          {p.name}
        </div>
        <div className={s.mid} style={{ color: "#a6c9e7" }}>
          {p.roleText} · {p.monthName} {p.day}
        </div>
      </div>
      <span className={clsx(s.m6Door, s.m6Left)} />
      <span className={clsx(s.m6Door, s.m6Right)} />
    </div>
  );
}

// ---- the lab ------------------------------------------------------------------

const PASSES: {
  n: number;
  name: string;
  motion: string;
  C: (props: { p: P }) => ReactNode;
}[] = [
  {
    n: 1,
    name: "Tear-off stub",
    motion:
      "A plane flies the dotted route; the stub tears away when you hover.",
    C: P1,
  },
  {
    n: 2,
    name: "Split-flap board",
    motion: "The name clacks in letter by letter like an airport board.",
    C: P2,
  },
  {
    n: 3,
    name: "Gold foil",
    motion:
      "A light sheen sweeps across the foil, which tilts as you move your mouse.",
    C: P3,
  },
  {
    n: 4,
    name: "Phone wallet pass",
    motion: "Slides up like a wallet pass; the scan code builds itself.",
    C: P4,
  },
  {
    n: 5,
    name: "Night flight",
    motion: "Stars twinkle while a jet crosses the sky leaving a contrail.",
    C: P5,
  },
  {
    n: 6,
    name: "Passport stamp",
    motion: "A red stamp slams down and the page jolts.",
    C: P6,
  },
  {
    n: 7,
    name: "Route map",
    motion: "The plane flies the arc. For anniversaries, every year is a stop.",
    C: P7,
  },
  {
    n: 8,
    name: "Printed receipt",
    motion: "The pass feeds out of a printer slot, line by line.",
    C: P8,
  },
  {
    n: 9,
    name: "Jet-age retro",
    motion: "A 1960s sunburst slowly turns behind script lettering.",
    C: P9,
  },
  {
    n: 10,
    name: "Gate scan",
    motion:
      "A laser scans the barcode, the light turns green, confetti bursts.",
    C: P10,
  },
];

const MILESTONES: {
  n: string;
  name: string;
  motion: string;
  C: (props: { p: P }) => ReactNode;
}[] = [
  {
    n: "M1",
    name: "First-class upgrade",
    motion: "An economy pass flips over into a gold first-class pass.",
    C: M1,
  },
  {
    n: "M2",
    name: "Altimeter",
    motion: "The needle climbs to their years; the readout says the altitude.",
    C: M2,
  },
  {
    n: "M3",
    name: "Skywriting",
    motion: "The number writes itself across a blue sky.",
    C: M3,
  },
  {
    n: "M4",
    name: "Gold wings",
    motion: "Pilot wings with a shine that sweeps across; years in the centre.",
    C: M4,
  },
  {
    n: "M5",
    name: "Odometer",
    motion: "Digits roll up to the exact number of days they've been here.",
    C: M5,
  },
  {
    n: "M6",
    name: "Hangar reveal",
    motion: "Hangar doors slide open; spotlights sweep across their name.",
    C: M6,
  },
];

export function BoardingPassLab({
  people,
  monthName,
  month,
  year,
  set = 1,
  todayDay = null,
  themeMonths = [],
  todayMonth = null,
}: {
  people: LabPerson[];
  monthName: string;
  month: number;
  year: number;
  set?: 1 | 2 | 3 | 4;
  todayDay?: number | null;
  themeMonths?: ThemeMonth[];
  todayMonth?: number | null;
}) {
  const fallback: LabPerson = {
    key: "sample",
    name: "Sample Person",
    firstName: "Sample",
    initials: "SP",
    role: "Captain",
    kind: "anniversary",
    day: 15,
    years: 5,
  };
  const list = people.length ? people : [fallback];
  const milestoneList = list.filter(
    (x) => x.kind === "anniversary" && x.years >= 5,
  );
  const msList = milestoneList.length
    ? milestoneList
    : [{ ...fallback, years: 5 }];

  const [who, setWho] = useState(list[0].key);
  const [msWho, setMsWho] = useState(msList[0].key);

  const enrich = (x: LabPerson): P => enrichPerson(x, monthName, year);
  const monthQ = `${year}-${String(month).padStart(2, "0")}`;
  const passes = set === 2 ? PASSES_2 : PASSES;
  const milestones = set === 2 ? MILESTONES_2 : MILESTONES;
  const p = enrich(list.find((x) => x.key === who) ?? list[0]);
  const mp = enrich(msList.find((x) => x.key === msWho) ?? msList[0]);
  const label = (x: LabPerson) =>
    `${x.name} · ${x.kind === "birthday" ? "birthday" : `${x.years} yr`} · ${monthName.slice(0, 3)} ${x.day}`;

  return (
    <div className="space-y-4">
      <Card padding="md">
        <Link
          href="/compliments/celebrations/email"
          className="text-xs font-medium text-brand-grey hover:text-brand-lea dark:text-slate-400"
        >
          ← Monthly email
        </Link>
        <h2 className="mt-1 flex items-center gap-2 text-base font-medium text-brand-lea dark:text-slate-100">
          <Plane className="h-5 w-5 text-brand-gold" />
          Boarding pass lab · {monthName} {year}
        </h2>
        <p className="mt-0.5 text-sm text-brand-grey dark:text-slate-400">
          {set === 4
            ? "A theme for every month: each month's real birthdays on a carousel dressed for the season, with its own motion. Birthdays only. Nothing here sends."
            : set === 3
            ? "Ten baggage-carousel ideas for the month's birthdays, everyone at once. Birthdays only; anniversaries stay on the passes in sets 1 and 2. Nothing here sends."
            : `${set === 2 ? "Ten more pass ideas and four more milestone ideas" : "Ten pass ideas and six milestone ideas"}, all moving. Pick anyone celebrating this month to see them on every pass. Nothing here sends.`}
        </p>
        <nav className="mt-3 flex flex-wrap gap-2" aria-label="Idea sets">
          {([1, 2, 3, 4] as const).map((n) => (
            <Link
              key={n}
              href={`/compliments/celebrations/email/passes?month=${monthQ}&set=${n}`}
              aria-current={set === n ? "page" : undefined}
              className={clsx(
                "rounded border px-3 py-1.5 text-xs font-semibold transition hover:shadow-glow",
                set === n
                  ? "border-brand-lea bg-brand-lea text-brand-gold"
                  : "border-brand-lea/20 text-brand-lea dark:border-white/15 dark:text-slate-200",
              )}
            >
              {n === 1
                ? "Set 1 · passes 1-10, M1-M6"
                : n === 2
                  ? "Set 2 · passes 11-20, M7-M10"
                  : n === 3
                    ? "Set 3 · birthday carousels"
                    : "Set 4 · monthly themes"}
            </Link>
          ))}
        </nav>
        {set < 3 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label
              htmlFor="who"
              className="text-xs font-semibold text-brand-lea dark:text-slate-200"
            >
              Show the passes for
            </label>
            <select
              id="who"
              value={who}
              onChange={(e) => setWho(e.target.value)}
              className="max-w-full rounded border border-brand-lea/20 bg-white px-2 py-1.5 text-sm text-brand-lea dark:border-white/15 dark:bg-white/5 dark:text-slate-100"
            >
              {list.map((x) => (
                <option key={x.key} value={x.key}>
                  {label(x)}
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="mt-3 flex items-start gap-1.5 rounded bg-brand-page p-2 text-xs text-brand-grey dark:bg-white/5 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-eden" />
          <span>
            Gmail doesn&apos;t reliably play animation written into an email,
            but it does play animated GIFs. So in the real email each
            person&apos;s pass would be a moving GIF the app makes, and the full
            version (hover, tilt, replay) would live on the page the
            email&apos;s button opens.
          </span>
        </p>
      </Card>

      {set === 4 ? (
        <MonthlyThemes months={themeMonths} year={year} todayMonth={todayMonth} todayDay={todayDay} />
      ) : set === 3 ? (
        <BirthdayCarousels
          people={list.filter((x) => x.kind === "birthday").map(enrich)}
          todayDay={todayDay}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {passes.map(({ n, name, motion, C }) => (
              <ReplayCard key={n} n={String(n)} title={name} motion={motion}>
                {() => <C p={p} />}
              </ReplayCard>
            ))}
          </div>

          {set === 2 && <PassSet2 people={list.map(enrich)} />}

          <Card padding="md">
            <h2 className="flex items-center gap-2 text-base font-medium text-brand-lea dark:text-slate-100">
              <span aria-hidden>★</span> Milestone ideas: 5 years and up
            </h2>
            <p className="mt-0.5 text-sm text-brand-grey dark:text-slate-400">
              For the big ones. Each could sit at the top of the email as the
              headline moment, before everyone else&apos;s passes.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label
                htmlFor="mswho"
                className="text-xs font-semibold text-brand-lea dark:text-slate-200"
              >
                Milestone for
              </label>
              <select
                id="mswho"
                value={msWho}
                onChange={(e) => setMsWho(e.target.value)}
                className="max-w-full rounded border border-brand-lea/20 bg-white px-2 py-1.5 text-sm text-brand-lea dark:border-white/15 dark:bg-white/5 dark:text-slate-100"
              >
                {msList.map((x) => (
                  <option key={x.key} value={x.key}>
                    {label(x)}
                  </option>
                ))}
              </select>
              {milestoneList.length === 0 && (
                <span className="text-xs text-brand-grey">
                  Nobody hits 5+ years this month, so this is a sample.
                </span>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {milestones.map(({ n, name, motion, C }) => (
              <ReplayCard key={n} n={n} title={name} motion={motion}>
                {() => <C p={mp} />}
              </ReplayCard>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
