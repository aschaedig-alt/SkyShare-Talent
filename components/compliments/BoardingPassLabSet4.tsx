"use client";

// Boarding pass lab, set 4: a theme for every month. Each card is that month's
// REAL birthdays on a carousel dressed for the season, with its own motion
// (his ask, Dec 1 2026: "December holiday... February love... April rainy...
// May flowery... I still want the movement"). Preview only; birthdays only.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { clsx } from "clsx";
import s from "./BoardingPassLabSet4.module.css";
import {
  ReplayCard,
  enrichPerson,
  primaryDepartment,
  seeded,
  type LabPerson,
  type P,
} from "./pass-lab-kit";

export type ThemeMonth = {
  month: number;
  monthName: string;
  people: LabPerson[];
};

type ParticleMode = "fall" | "rise" | "across" | "twinkle" | "rain";
type Deco =
  | "lights"
  | "fireworks"
  | "rainbow"
  | "puddles"
  | "flowers"
  | "sun-waves"
  | "night-fireworks"
  | "sky"
  | "airshow"
  | "pumpkins"
  | "thankful"
  | "none";
type Motion =
  "mSwing" | "mBob" | "mFloat" | "mSway" | "mWobble" | "mGrow" | "mTilt";

type Theme = {
  title: string;
  tagline: string;
  bg: string;
  ink: string;
  accents: string[];
  particles: {
    glyphs: string[];
    mode: ParticleMode;
    count: number;
    size: [number, number];
    speed: [number, number];
  }[];
  deco: Deco;
  topper: string[] | "ornament";
  motion: Motion;
  hang?: boolean;
};

const THEMES: Record<number, Theme> = {
  1: {
    title: "New Year, New Altitude",
    tagline: "Fresh starts and fireworks for January birthdays",
    bg: "linear-gradient(#0b1a2c, #1e3a5c)",
    ink: "#fff",
    accents: ["#eaaa00", "#a6c9e7", "#2b5fb3"],
    particles: [
      {
        glyphs: ["❄"],
        mode: "fall",
        count: 22,
        size: [10, 18],
        speed: [7, 12],
      },
      {
        glyphs: ["✨"],
        mode: "twinkle",
        count: 10,
        size: [10, 16],
        speed: [1.6, 3],
      },
    ],
    deco: "fireworks",
    topper: ["🥂", "🎉", "🎊"],
    motion: "mBob",
  },
  2: {
    title: "Love Is in the Air",
    tagline: "February birthdays, delivered with a heart",
    bg: "linear-gradient(#ffd6e5, #ff9fc0)",
    ink: "#7a0f3a",
    accents: ["#e4607a", "#c2252b", "#ff7ab8"],
    particles: [
      {
        glyphs: ["💗", "❤️", "💕", "💖"],
        mode: "rise",
        count: 20,
        size: [14, 24],
        speed: [6, 10],
      },
    ],
    deco: "none",
    topper: ["💌", "💝", "💘"],
    motion: "mFloat",
  },
  3: {
    title: "Lucky Landings",
    tagline: "A little March luck for everyone celebrating",
    bg: "linear-gradient(#d9f5e0, #8fd3a3)",
    ink: "#0e4a2a",
    accents: ["#1d7a74", "#2bb36b", "#eaaa00"],
    particles: [
      {
        glyphs: ["🍀", "☘️"],
        mode: "fall",
        count: 18,
        size: [14, 22],
        speed: [8, 13],
      },
    ],
    deco: "rainbow",
    topper: ["🍀", "🌈", "⭐"],
    motion: "mSway",
  },
  4: {
    title: "April Showers",
    tagline: "Umbrellas up: April birthdays are on the way",
    bg: "linear-gradient(#5f7891, #9fb4c8)",
    ink: "#fff",
    accents: ["#eaaa00", "#e4607a", "#a6c9e7"],
    particles: [
      {
        glyphs: [""],
        mode: "rain",
        count: 60,
        size: [1, 1],
        speed: [0.7, 1.2],
      },
    ],
    deco: "puddles",
    topper: ["☂️", "🌂", "☔"],
    motion: "mBob",
  },
  5: {
    title: "In Full Bloom",
    tagline: "May birthdays, sprouting all month long",
    bg: "linear-gradient(#fff6e8, #d9f0c8)",
    ink: "#3b5a1e",
    accents: ["#e4607a", "#eaaa00", "#8a6fd1"],
    particles: [
      {
        glyphs: ["🌸", "🌼", "🌺"],
        mode: "fall",
        count: 20,
        size: [12, 20],
        speed: [8, 13],
      },
    ],
    deco: "flowers",
    topper: ["🌷", "🌻", "🌹", "🌼"],
    motion: "mGrow",
  },
  6: {
    title: "Summer Takeoff",
    tagline: "Sunshine and sea breezes for June birthdays",
    bg: "linear-gradient(#7fc8f8 0%, #bfe6ff 60%, #f4d9a3 60%)",
    ink: "#0d2c43",
    accents: ["#f08a3c", "#1d7a74", "#2b5fb3"],
    particles: [
      {
        glyphs: ["☁️"],
        mode: "across",
        count: 4,
        size: [22, 32],
        speed: [14, 22],
      },
    ],
    deco: "sun-waves",
    topper: ["🕶️", "🏖️", "🌴", "🍉"],
    motion: "mBob",
  },
  7: {
    title: "Sparklers & Skies",
    tagline: "Red, white and blue for July birthdays",
    bg: "linear-gradient(#050f18, #1e2f55)",
    ink: "#fff",
    accents: ["#c2252b", "#ffffff", "#2b5fb3"],
    particles: [
      {
        glyphs: ["✨"],
        mode: "twinkle",
        count: 18,
        size: [10, 16],
        speed: [1.4, 2.6],
      },
    ],
    deco: "night-fireworks",
    topper: ["🎆", "🎇", "⭐"],
    motion: "mBob",
  },
  8: {
    title: "Balloon Festival",
    tagline: "August birthdays drifting up and away",
    bg: "linear-gradient(#ffd9a8, #a6c9e7)",
    ink: "#0d2c43",
    accents: ["#e4607a", "#eaaa00", "#1d7a74", "#8a6fd1"],
    particles: [
      {
        glyphs: ["🎈"],
        mode: "rise",
        count: 12,
        size: [18, 28],
        speed: [9, 14],
      },
    ],
    deco: "sky",
    topper: ["🎈", "🎈", "🎁"],
    motion: "mFloat",
  },
  9: {
    title: "Airshow Season",
    tagline: "September birthdays get a flyover",
    bg: "linear-gradient(#4a90d9, #a6c9e7)",
    ink: "#fff",
    accents: ["#0d2c43", "#c2252b", "#eaaa00"],
    particles: [
      {
        glyphs: ["✈️"],
        mode: "across",
        count: 4,
        size: [18, 24],
        speed: [6, 9],
      },
    ],
    deco: "airshow",
    topper: ["✈️", "🛩️", "🚁"],
    motion: "mTilt",
  },
  10: {
    title: "Fall Flight",
    tagline: "Crisp air and October birthdays",
    bg: "linear-gradient(#ffcf8a, #e0703a)",
    ink: "#4a1f05",
    accents: ["#c2552b", "#eaaa00", "#6b3a1e"],
    particles: [
      {
        glyphs: ["🍁", "🍂"],
        mode: "fall",
        count: 20,
        size: [14, 22],
        speed: [7, 12],
      },
    ],
    deco: "pumpkins",
    topper: ["🎃", "🍁", "🌰"],
    motion: "mWobble",
  },
  11: {
    title: "Thankful Tailwinds",
    tagline: "Grateful for every November birthday",
    bg: "linear-gradient(#f6e2c4, #d9a066)",
    ink: "#4a2a0a",
    accents: ["#b8860b", "#c2552b", "#6b3a1e"],
    particles: [
      {
        glyphs: ["🍂"],
        mode: "fall",
        count: 12,
        size: [12, 18],
        speed: [10, 15],
      },
    ],
    deco: "thankful",
    topper: ["🥧", "🌾", "🍂"],
    motion: "mSway",
  },
  12: {
    title: "Holiday Express",
    tagline: "December birthdays, hung with care",
    bg: "linear-gradient(#0b3d2e, #0d2c43)",
    ink: "#fff",
    accents: ["#c2252b", "#eaaa00", "#1d7a74", "#a6c9e7"],
    particles: [
      {
        glyphs: ["❄", "❅", "❆"],
        mode: "fall",
        count: 30,
        size: [10, 18],
        speed: [7, 12],
      },
    ],
    deco: "lights",
    topper: "ornament",
    motion: "mSwing",
    hang: true,
  },
};

function Particles({ theme, seed }: { theme: Theme; seed: string }) {
  const rnd = seeded(seed);
  const out: ReactNode[] = [];
  theme.particles.forEach((spec, si) => {
    for (let i = 0; i < spec.count; i++) {
      const dur = spec.speed[0] + rnd() * (spec.speed[1] - spec.speed[0]);
      const size = spec.size[0] + rnd() * (spec.size[1] - spec.size[0]);
      const style: CSSProperties = {
        left: `${rnd() * 100}%`,
        fontSize: size,
        animationDuration: `${dur}s`,
        animationDelay: `${-rnd() * dur}s`,
      };
      if (spec.mode === "twinkle") style.top = `${8 + rnd() * 70}%`;
      if (spec.mode === "across") style.top = `${12 + rnd() * 30}%`;
      out.push(
        <span
          key={`${si}-${i}`}
          className={clsx(s.particle, s[spec.mode])}
          style={style}
        >
          {spec.mode === "across" && <span className={s.trail} />}
          {spec.mode === "rain" ? null : spec.glyphs[i % spec.glyphs.length]}
        </span>,
      );
    }
  });
  return <div className={s.particles}>{out}</div>;
}

function Bursts({ colors, count }: { colors: string[]; count: number }) {
  const spots = [
    { x: "18%", y: 70, d: 0 },
    { x: "50%", y: 46, d: 0.8 },
    { x: "82%", y: 76, d: 1.5 },
    { x: "34%", y: 40, d: 2 },
  ].slice(0, count);
  return (
    <>
      {spots.map((b, bi) => (
        <div key={bi} className={s.burst} style={{ left: b.x, top: b.y }}>
          {Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * Math.PI * 2;
            return (
              <span
                key={i}
                className={s.spark}
                style={
                  {
                    background: colors[(bi + i) % colors.length],
                    animationDelay: `${b.d}s`,
                    "--dx": `${Math.cos(a) * 48}px`,
                    "--dy": `${Math.sin(a) * 48}px`,
                  } as CSSProperties
                }
              />
            );
          })}
        </div>
      ))}
    </>
  );
}

function Decoration({ theme, sway = false }: { theme: Theme; sway?: boolean }) {
  switch (theme.deco) {
    case "lights":
      return (
        <div className={s.deco}>
          <div className={clsx(s.lights, sway && s.wireSway)}>
            {Array.from({ length: 22 }, (_, i) => {
              const c = ["#ff4f4f", "#ffd23f", "#4fe36b", "#4fb8ff"][i % 4];
              return (
                <span
                  key={i}
                  className={s.bulb}
                  style={{
                    background: c,
                    color: c,
                    animationDelay: `${(i % 4) * 0.4}s`,
                  }}
                />
              );
            })}
          </div>
        </div>
      );
    case "fireworks":
      return (
        <div className={s.deco}>
          <Bursts colors={["#eaaa00", "#ffffff", "#a6c9e7"]} count={3} />
        </div>
      );
    case "night-fireworks":
      return (
        <div className={s.deco}>
          <span className={s.moon} />
          <Bursts colors={["#ff4f4f", "#ffffff", "#4fb8ff"]} count={4} />
        </div>
      );
    case "rainbow":
      return (
        <div className={s.deco}>
          <svg
            viewBox="0 0 400 200"
            preserveAspectRatio="xMidYMax meet"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 30,
              width: "100%",
              height: 200,
            }}
            aria-hidden
          >
            {[
              "#e4607a",
              "#f08a3c",
              "#eaaa00",
              "#2bb36b",
              "#2b5fb3",
              "#8a6fd1",
            ].map((c, i) => (
              <path
                key={c}
                d={`M ${30 + i * 10} 200 A ${170 - i * 10} ${170 - i * 10} 0 0 1 ${370 - i * 10} 200`}
                fill="none"
                stroke={c}
                strokeWidth="9"
                opacity="0.55"
                className={s.rainbowDraw}
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </svg>
        </div>
      );
    case "puddles":
      return (
        <div className={s.deco}>
          {[10, 30, 55, 78].map((x, i) => (
            <span
              key={x}
              className={s.ripple}
              style={{ left: `${x}%`, animationDelay: `${i * 0.5}s` }}
            />
          ))}
        </div>
      );
    case "flowers":
      return (
        <div className={s.deco}>
          <div
            className={s.ground}
            style={{
              background: "linear-gradient(transparent, #9fd18a)",
              height: 40,
              alignItems: "flex-end",
            }}
          >
            {Array.from({ length: 16 }, (_, i) => (
              <span
                key={i}
                className={s.sway}
                style={{ animationDelay: `${(i % 5) * 0.3}s` }}
              >
                {["🌷", "🌼", "🌸", "🌻"][i % 4]}
              </span>
            ))}
          </div>
        </div>
      );
    case "sun-waves":
      return (
        <div className={s.deco}>
          <span className={s.sun} />
          {[s.waves, clsx(s.waves, s.waves2)].map((cls, i) => (
            <svg
              key={i}
              className={cls}
              viewBox="0 0 800 46"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path
                d="M0 20 Q 50 0 100 20 T 200 20 T 300 20 T 400 20 T 500 20 T 600 20 T 700 20 T 800 20 V 46 H 0 Z"
                fill={i ? "#2b8fd1" : "#4aa8e6"}
              />
            </svg>
          ))}
        </div>
      );
    case "sky":
      return (
        <div className={s.deco}>
          <span
            className={s.sun}
            style={{
              background:
                "radial-gradient(circle, #fff3b0 0 45%, transparent 46%)",
              animation: "none",
            }}
          />
        </div>
      );
    case "airshow":
      return <div className={s.deco} />;
    case "pumpkins":
      return (
        <div className={s.deco}>
          <div
            className={s.ground}
            style={{
              height: 34,
              alignItems: "flex-end",
              background: "linear-gradient(transparent, #8a4a1e)",
            }}
          >
            {Array.from({ length: 9 }, (_, i) => (
              <span
                key={i}
                className={s.sway}
                style={{ animationDelay: `${i * 0.35}s` }}
              >
                {i % 3 === 1 ? "🌽" : "🎃"}
              </span>
            ))}
          </div>
        </div>
      );
    case "thankful":
      return (
        <div className={s.deco}>
          <span
            className={s.banner}
            style={{ background: "#6b3a1e", color: "#ffe6b8" }}
          >
            Thankful for you
          </span>
        </div>
      );
    default:
      return null;
  }
}

// A short greeting on every card, in the month's voice. The theme titles and
// taglines above are his favourites; these carry the same voice onto each card.
const CARD_WORDS: Record<number, string> = {
  1: "Cheers to you!",
  2: "Be mine, birthday!",
  3: "Lucky you!",
  4: "Sunshine's coming!",
  5: "You're in bloom!",
  6: "Sun's out!",
  7: "Star of the show!",
  8: "Up, up & away!",
  9: "Cleared for cake!",
  10: "Fall-tastic!",
  11: "Grateful for you!",
  12: "Merry & bright!",
};

// For the refined stub: his note (Dec 1) - the same greeting on every card is
// weird, so it is either OFF or picked at random per person from the month's
// list, in small print.
const GREETING_POOLS: Record<number, string[]> = {
  1: [
    "Cheers to you!",
    "Here's to you!",
    "Pop the bubbly!",
    "New year, new you!",
    "Toast-worthy!",
    "Celebrate big!",
  ],
  2: [
    "Be mine, birthday!",
    "Sending love!",
    "Sweet day ahead!",
    "Hugs & cake!",
    "You're adored!",
    "Lovely day!",
  ],
  3: [
    "Lucky you!",
    "Pot of gold day!",
    "Feeling lucky!",
    "Charmed, we're sure!",
    "Rainbow vibes!",
    "Top o' the day!",
  ],
  4: [
    "Sunshine's coming!",
    "Rainy day, bright you!",
    "Showers of wishes!",
    "Puddle-jump day!",
    "Bright skies ahead!",
    "Umbrella up!",
  ],
  5: [
    "You're in bloom!",
    "Blooming lovely!",
    "Fresh as a daisy!",
    "Sweet as honey!",
    "Grow, grow, grow!",
    "Petal to the metal!",
  ],
  6: [
    "Sun's out!",
    "Hello, summer!",
    "Beach-day energy!",
    "Hot & happy!",
    "Sail into it!",
    "Sunny days!",
  ],
  7: [
    "Star of the show!",
    "Light it up!",
    "Sparkle on!",
    "Boom! Happy day!",
    "Shine bright!",
    "Red, white & you!",
  ],
  8: [
    "Up, up & away!",
    "Float on!",
    "Sky-high wishes!",
    "Pop the balloons!",
    "Lift off!",
    "Breezy day!",
  ],
  9: [
    "Cleared for cake!",
    "Wheels up!",
    "Flyover for you!",
    "Top gun day!",
    "On final for fun!",
    "Smooth landing!",
  ],
  10: [
    "Fall-tastic!",
    "Gourd vibes only!",
    "Crisp & cozy!",
    "Leaf it to you!",
    "Pumpkin spice day!",
    "Harvest of wishes!",
  ],
  11: [
    "Grateful for you!",
    "Thankful today!",
    "Pass the pie!",
    "Warm wishes!",
    "So thankful!",
    "Count your blessings!",
  ],
  12: [
    "Merry & bright!",
    "Jingle all the way!",
    "Ho-ho-happy day!",
    "Sleigh it!",
    "Tis the season!",
    "Cozy & bright!",
  ],
};

export type CardStyle =
  | "stub2"
  | "post2"
  | "stub"
  | "bigdate"
  | "tag"
  | "postcard"
  | "badge"
  | "original";
type StubLook = "solid" | "punched" | "outline" | "barcode";
type StubOpts = { lines: 1 | 2; greet: "off" | "random"; look: StubLook; wire: "still" | "sway" };

export const CARD_STYLES: { id: CardStyle; name: string; note: string }[] = [
  {
    id: "stub2",
    name: "A+ · Ticket, refined",
    note: "Every card the same size, bigger name, date on the right, quiet department",
  },
  {
    id: "post2",
    name: "D+ · Postcard, refined",
    note: "Every card the same size, a different handwritten message on each, date stamp on the right",
  },
  {
    id: "stub",
    name: "A · Boarding stub",
    note: "Ticket with a tear-off stub holding the big date",
  },
  {
    id: "bigdate",
    name: "B · Big date",
    note: "The day number is the hero, name and department below",
  },
  {
    id: "tag",
    name: "C · Luggage tag",
    note: "Tag with a hole and a department stripe",
  },
  {
    id: "postcard",
    name: "D · Postcard",
    note: "Cream card with a round date stamp",
  },
  {
    id: "badge",
    name: "E · ID badge",
    note: "Initials, name, department chip, date",
  },
  {
    id: "original",
    name: "Original",
    note: "The first version, kept for comparison",
  },
];

const STUB_LOOKS: { id: StubLook; name: string }[] = [
  { id: "solid", name: "Solid stub" },
  { id: "punched", name: "Punched notches" },
  { id: "outline", name: "Outline" },
  { id: "barcode", name: "Barcode" },
];

/** Accent used AS TEXT on a white card: very light colours darken so they stay readable. */
function textOn(hex: string): string {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.72 ? "#466481" : hex;
}

/** Dark navy text on light colours, white on dark ones, so every chip reads. */
function inkOn(hex: string): string {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.6 ? "#0d2c43" : "#ffffff";
}

/** Long names step down a size so they wrap at most once; nothing is ever cut. */
const nameSize = (name: string) =>
  name.length > 19 ? 15 : name.length > 15 ? 16 : 18;

// ---- refined cards: one size for everybody -----------------------------------------
// His notes, Dec 1 2026: every card the same height and width, the name big, the
// date on the right, the department as quiet text, a message on top that differs
// card to card, then "make them 50% taller, the names bigger, more space between
// the lines" — and then "the sizing does not look good". So the size is no longer
// derived from the single longest name in the year (that made most cards huge,
// mostly empty boxes). Every card is ONE deliberate shape, like a real pass:
//   ticket   330 x 150      postcard 350 x 170
// and the NAME fits the card instead: big by default, a long name steps down a
// little on its own card so it never overflows. Sizes come from character counts,
// not browser measurement, so the server and the browser draw the same thing.

type Kind = "ticket" | "post";

const SIZE: Record<
  Kind,
  { w: number; h: number; side: number; sideNarrow: number }
> = {
  ticket: { w: 330, h: 150, side: 88, sideNarrow: 64 },
  post: { w: 350, h: 170, side: 86, sideNarrow: 70 },
};
const PAD = 34; // left + right padding of the text area
const BASE_FONT: Record<1 | 2, number> = { 1: 26, 2: 30 }; // two-line names can be bigger
const MIN_FONT = 14; // below this a carousel uses two-line names instead
// Width of each letter in ems for the bold name face (Inter, the app font, at
// weight 800), times 1.10 so no name is ever wider than estimated. Calibrated on
// Dec 1 2026 by drawing all 311 name lines in the year: Inter runs at most 1.087x
// the base table ("Wren"); under Arial it was 1.15x. Wide letters (m, w) count
// wide; narrow ones (i, l, t) narrow. (A flat 0.62em average once let "Gammel"
// and "Rackham" overflow a phone card by 2-5px.)
const WIDE = "mwMW";
const NARROW = "iljtfrI.,' -";
const emWidth = (text: string) =>
  [...text].reduce(
    (sum, ch) =>
      sum +
      (WIDE.includes(ch)
        ? 0.9
        : NARROW.includes(ch)
          ? 0.34
          : ch !== ch.toLowerCase()
            ? 0.74
            : 0.6),
    0,
  ) * 1.1;

const splitName = (n: string): [string, string] => {
  const parts = n.trim().split(/\s+/);
  return parts.length < 2 ? [n, ""] : [parts[0], parts.slice(1).join(" ")];
};
/** Widest line of the name, in ems of the name face. */
const widestChars = (name: string, lines: 1 | 2) =>
  lines === 1 ? emWidth(name) : Math.max(...splitName(name).map((t) => emWidth(t)));
/** Longest name in the year, in ems, on one line and on two. */
type NameChars = { one: number; two: number };

type Geo = {
  kind: Kind;
  width: number;
  height: number;
  side: number;
  lines: 1 | 2;
  room: number;
  greetOn: boolean;
  narrow: boolean;
};

function cardGeometry(
  chars: NameChars,
  kind: Kind,
  wantLines: 1 | 2,
  ticketGreeting: boolean,
  stageW: number,
): Geo {
  const narrow = stageW < 460;
  const base = SIZE[kind];
  const width = Math.min(base.w, stageW - (narrow ? 24 : 48));
  const side = narrow ? base.sideNarrow : base.side;
  const room = width - side - PAD;
  // One-line names only when even the longest name in the year stays readable.
  const fitsOne = room / chars.one >= MIN_FONT;
  const lines: 1 | 2 = wantLines === 1 && fitsOne ? 1 : 2;
  return {
    kind,
    width,
    height: base.h,
    side,
    lines,
    room,
    greetOn: kind === "post" || ticketGreeting,
    narrow,
  };
}

/** The name's font on THIS card: big by default, smaller only if this name needs it. */
const fitFont = (name: string, geo: Geo) =>
  Math.max(
    MIN_FONT,
    Math.min(
      BASE_FONT[geo.lines],
      Math.floor(geo.room / widestChars(name, geo.lines)),
    ),
  );

/** A small line (greeting, label) sized to fit the card; emWidth is its average character width. */
const fitWord = (text: string, room: number, base: number, emWidth: number) =>
  Math.max(
    8,
    Math.min(base, Math.floor((room / (text.length * emWidth)) * 10) / 10),
  );

function NameLines({ p, geo }: { p: P; geo: Geo }) {
  const [first, last] = splitName(p.name);
  return (
    <div className={s.v5Name} style={{ fontSize: fitFont(p.name, geo) }}>
      {geo.lines === 1 ? (
        <span className={s.oneLine}>{p.name}</span>
      ) : (
        <>
          <span className={s.oneLine}>{first}</span>
          <span className={s.oneLine}>{last || " "}</span>
        </>
      )}
    </div>
  );
}

function RefinedCard({
  p,
  accent,
  look,
  geo,
  greeting,
}: {
  p: P;
  accent: string;
  look: StubLook;
  geo: Geo;
  greeting: string;
}) {
  const dept = primaryDepartment(p.department);
  const ink = textOn(accent);

  if (geo.kind === "post") {
    return (
      <div
        className={clsx(s.card, s.v5Post)}
        style={{ width: geo.width, height: geo.height, borderColor: ink }}
      >
        <div className={s.v5Text} style={{ paddingRight: 8 }}>
          <div
            className={s.v5Script}
            style={{ fontSize: fitWord(greeting, geo.room - 8, 14, 0.64) }}
          >
            {greeting}
          </div>
          <NameLines p={p} geo={geo} />
          {dept && (
            <div
              className={s.v5Dept}
              style={{ fontSize: fitWord(dept, geo.room, 11, 0.9) }}
            >
              {dept}
            </div>
          )}
        </div>
        <div className={s.v5PostSide} style={{ width: geo.side }}>
          <div
            className={s.v5Stamp}
            style={{ background: accent, color: inkOn(accent) }}
          >
            <span className={s.v5StampMon}>{p.mon}</span>
            <span className={s.v5StampDay}>{p.day}</span>
          </div>
          <div
            className={s.v5Postmark}
            style={{ borderColor: ink, color: ink }}
          >
            SKYSHARE
          </div>
        </div>
      </div>
    );
  }

  const sideBg =
    look === "outline" ? "#fff" : look === "barcode" ? "#0d2c43" : accent;
  const sideInk =
    look === "outline" ? ink : look === "barcode" ? "#eaaa00" : inkOn(accent);
  return (
    <div
      className={clsx(
        s.card,
        s.v5Ticket,
        look === "outline" && s.stub2Outline,
        look === "punched" && s.stub2Punched,
      )}
      style={{ width: geo.width, height: geo.height, borderColor: ink }}
    >
      <div
        className={s.v5Text}
        style={
          look === "outline" ? { borderLeft: `5px solid ${accent}` } : undefined
        }
      >
        {geo.greetOn ? (
          <div
            className={s.v5Kicker}
            style={{
              color: ink,
              fontSize: fitWord(greeting.toUpperCase(), geo.room, 10, 0.78),
            }}
          >
            {greeting}
          </div>
        ) : (
          <div className={s.v5Kicker}>
            {geo.narrow ? "Boarding pass" : "Boarding pass · SkyShare"}
          </div>
        )}
        <NameLines p={p} geo={geo} />
        <div className={s.v5Foot}>
          {dept && (
            <span
              className={s.v5Dept}
              style={{
                fontSize: fitWord(
                  dept,
                  geo.room - (look === "barcode" ? 30 : 0),
                  11,
                  0.9,
                ),
              }}
            >
              {dept}
            </span>
          )}
          {look === "barcode" && <span className={s.barcode} aria-hidden />}
        </div>
      </div>
      <div
        className={s.v5Side}
        style={{
          width: geo.side,
          background: sideBg,
          color: sideInk,
          borderLeftColor: look === "outline" ? ink : undefined,
        }}
      >
        <div className={s.v5Mon}>{p.mon}</div>
        <div className={s.v5Day} style={{ fontSize: geo.narrow ? 30 : 42 }}>
          {p.day}
        </div>
        <div className={s.v5Cake}>🎂</div>
      </div>
      {look === "punched" && (
        <>
          <span className={s.notchTop} style={{ right: geo.side - 9 }} />
          <span className={s.notchBottom} style={{ right: geo.side - 9 }} />
        </>
      )}
    </div>
  );
}

function Card({
  p,
  style,
  word,
  accent,
}: {
  p: P;
  style: CardStyle;
  word: string;
  accent: string;
}) {
  const dept = primaryDepartment(p.department);
  const name = (
    <div className={s.cName} style={{ fontSize: nameSize(p.name) }}>
      {p.name}
    </div>
  );
  const deptChip = dept ? (
    <span
      className={s.cDept}
      style={{ background: accent, color: inkOn(accent) }}
    >
      {dept}
    </span>
  ) : null;
  const longDate = `${p.monthName} ${p.day}`;

  switch (style) {
    case "stub":
      return (
        <div className={clsx(s.card, s.cStub)}>
          <div className={s.cStubMain}>
            <div className={s.cWord} style={{ color: textOn(accent) }}>
              {word}
            </div>
            {name}
            {deptChip}
          </div>
          <div
            className={s.cStubSide}
            style={{ background: accent, color: inkOn(accent) }}
          >
            <div className={s.cMon}>{p.mon}</div>
            <div className={s.cDay}>{p.day}</div>
            <div className={s.cCake}>🎂</div>
          </div>
        </div>
      );
    case "bigdate":
      return (
        <div className={clsx(s.card, s.cBig)}>
          <div
            className={s.cBigBand}
            style={{ background: accent, color: inkOn(accent) }}
          >
            <span className={s.cBigDay}>{p.day}</span>
            <span className={s.cBigMon}>
              {p.monthName}
              <br />
              <span style={{ fontSize: 11, opacity: 0.9 }}>{word}</span>
            </span>
          </div>
          <div className={s.cBody}>
            {name}
            {deptChip}
          </div>
        </div>
      );
    case "tag":
      return (
        <div className={clsx(s.card, s.cTag)}>
          <span className={s.cHole} />
          <div className={s.cWord} style={{ color: textOn(accent) }}>
            {word}
          </div>
          {name}
          {dept && (
            <div
              className={s.cStripe}
              style={{ background: accent, color: inkOn(accent) }}
            >
              {dept}
            </div>
          )}
          <div className={s.cDate}>🎂 {longDate}</div>
        </div>
      );
    case "postcard":
      return (
        <div
          className={clsx(s.card, s.cPost)}
          style={{ borderColor: textOn(accent) }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className={s.cScript}>{word}</div>
            {name}
            {deptChip}
          </div>
          <div
            className={s.cStamp}
            style={{ borderColor: textOn(accent), color: textOn(accent) }}
          >
            <span>{p.mon}</span>
            <strong>{p.day}</strong>
          </div>
        </div>
      );
    case "badge":
      return (
        <div className={clsx(s.card, s.cBadge)}>
          <div
            className={s.cBadgeTop}
            style={{ background: accent, color: inkOn(accent) }}
          >
            <span className={s.cInitials}>{p.initials}</span>
          </div>
          <div
            className={s.cBody}
            style={{ textAlign: "center", alignItems: "center" }}
          >
            <div className={s.cWord} style={{ color: textOn(accent) }}>
              {word}
            </div>
            {name}
            {deptChip}
            <div className={s.cDate}>🎂 {longDate}</div>
          </div>
        </div>
      );
    default:
      return (
        <div className={s.tag}>
          <div className={s.tagName}>{p.name}</div>
          <div className={s.tagRole}>{p.roleText}</div>
          <div className={s.tagDate}>
            🎂 {p.mon} {p.day}
          </div>
        </div>
      );
  }
}

function shuffledPool(month: number): string[] {
  const pool = [...GREETING_POOLS[month]];
  const rnd = seeded(`greetings-${month}`);
  for (let k = pool.length - 1; k > 0; k--) {
    const j = Math.floor(rnd() * (k + 1));
    [pool[k], pool[j]] = [pool[j], pool[k]];
  }
  return pool;
}
const dealtGreeting = (month: number, i: number) => {
  const pool = shuffledPool(month);
  return pool[i % pool.length];
};

const isRefined = (style: CardStyle) => style === "stub2" || style === "post2";

function Item({
  p,
  theme,
  i,
  today,
  style,
  word,
  month,
  look,
  geo,
  gi,
}: {
  p: P;
  theme: Theme;
  i: number;
  /** The person's position in the month (same on both copies of the loop). */
  gi: number;
  today: boolean;
  style: CardStyle;
  word: string;
  month: number;
  look: StubLook;
  geo: Geo;
}) {
  const accent = theme.accents[i % theme.accents.length];
  // Shuffled once per month, then dealt in order: no two neighbours match and
  // nothing repeats until the whole list has been used.
  const greeting = dealtGreeting(month, gi);
  const refined = isRefined(style);
  // Refined cards DANGLE from the decoration above them: his asks, Dec 1 - "make
  // the cards dangle back and forth but dont have them all on exactly the same
  // movement pattern" (December), then "apply the dangling cards to the other
  // months too". The whole card swings from its bulb / umbrella / flower, each
  // with its own swing size, speed, start point and curve. Seeded by person, so
  // both copies of the loop move alike and nothing jumps when the belt wraps.
  // (Before that, refined cards were kept level because tilted cards had read
  // as different sizes; a clear dangle from a hanger reads as motion instead.)
  const dangle = refined;
  const rnd = seeded(`dangle-${p.key}`);
  const dangleStyle: Record<string, string> = dangle
    ? {
        "--amp": `${(2.5 + rnd() * 3.5).toFixed(2)}deg`,
        "--dur": `${(2.6 + rnd() * 2.2).toFixed(2)}s`,
        "--delay": `${(-rnd() * 4).toFixed(2)}s`
      }
    : {};
  const dangleCurve = rnd() < 0.5 ? s.dangleA : s.dangleB;
  const decoration =
    theme.topper === "ornament" ? (
      <span className={clsx(s.ornament, refined && s.v5Ornament)} style={{ background: accent }}>
        <span className={clsx(s.ornamentCap, refined && s.v5OrnamentCap)} />
      </span>
    ) : (
      <span className={s.topper}>{theme.topper[i % theme.topper.length]}</span>
    );
  return (
    <div
      className={clsx(
        s.item,
        style !== "original" && s.itemBig,
        dangle ? dangleCurve : refined ? s.mLevel : s[theme.motion],
        dangle && s.dangleGap,
        today && s.today,
      )}
      style={
        {
          animationDelay: `${(i % 6) * -0.45}s`,
          "--accent": accent,
          ...(refined ? { width: geo.width } : {}),
          ...dangleStyle,
        } as CSSProperties
      }
    >
      {today && <span className={s.todayBadge}>TODAY</span>}
      {refined ? (
        <span
          className={clsx(s.topperWrap, s.v5Topper, !dangle && s[theme.motion])}
          style={{ animationDelay: `${(i % 6) * -0.45}s` }}
        >
          {/* Every month hangs now (his ask, Dec 1: the icons "on a thin wire like
              ornaments in december"), not only December. */}
          <span className={s.string} />
          {decoration}
        </span>
      ) : (
        <>
          {theme.hang && <span className={s.string} />}
          {decoration}
        </>
      )}
      {refined ? (
        <RefinedCard
          p={p}
          accent={accent}
          look={look}
          geo={geo}
          greeting={greeting}
        />
      ) : (
        <Card p={p} style={style} word={word} accent={accent} />
      )}
    </div>
  );
}

function ThemedCarousel({
  m,
  year,
  todayDay,
  style,
  lines,
  ticketGreeting,
  look,
  chars,
  swayWire = false,
}: {
  m: ThemeMonth;
  year: number;
  todayDay: number | null;
  style: CardStyle;
  lines: 1 | 2;
  ticketGreeting: boolean;
  look: StubLook;
  chars: NameChars;
  /** The wire (or December's lights) and the hanging row move together. */
  swayWire?: boolean;
}) {
  const theme = THEMES[m.month];
  const people = m.people.map((x) => enrichPerson(x, m.monthName, year));
  const loop = [...people, ...people];
  const big = style !== "original";
  // Every card the same size: from the widest name in the whole year, capped to
  // what this screen can show (on a phone one-line names switch to two lines).
  const ref = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(900);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth));
    ro.observe(el);
    // Scenes scrolled out of view pause, so a page of thirteen stays responsive.
    const io = new IntersectionObserver(
      ([e]) => setOnScreen(e.isIntersecting),
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);
  const geo = cardGeometry(
    chars,
    style === "post2" ? "post" : "ticket",
    lines,
    ticketGreeting,
    stageW,
  );
  const refinedStyle = isRefined(style);
  return (
    <div
      ref={ref}
      className={clsx(
        s.stage,
        big && s.stageBig,
        refinedStyle && s.v5Stage,
        !onScreen && s.paused,
      )}
      style={{ background: theme.bg, color: theme.ink }}
    >
      <Decoration theme={theme} sway={swayWire} />
      {/* The thin wire every month's icons hang from. December already has one:
          its string of lights. */}
      {refinedStyle && !theme.hang && (
        <span className={clsx(s.wire, swayWire && s.wireSway)} aria-hidden />
      )}
      <Particles theme={theme} seed={`theme-${m.month}`} />
      <div className={s.head}>
        <div>
          <div className={s.title}>{theme.title}</div>
          <div className={s.tagline}>{theme.tagline}</div>
        </div>
        <span className={s.count}>
          {people.length} {people.length === 1 ? "birthday" : "birthdays"}
        </span>
      </div>
      {people.length === 0 ? (
        <div className={s.empty}>
          No birthdays on file for {m.monthName} yet.
        </div>
      ) : (
        <div
          className={clsx(
            s.beltWrap,
            (theme.hang || refinedStyle) && s.hangWrap,
            swayWire && s.wireSway,
          )}
        >
          <div
            className={s.track}
            style={{
              animationDuration: `${Math.max(22, people.length * (big ? 4.8 : 3.2))}s`,
            }}
          >
            {loop.map((p, i) => (
              <Item
                key={`${p.key}-${i}`}
                p={p}
                theme={theme}
                i={i}
                today={todayDay !== null && p.day === todayDay}
                style={style}
                word={CARD_WORDS[m.month]}
                month={m.month}
                look={look}
                geo={geo}
                gi={i % people.length}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; name: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-24 shrink-0 text-xs font-semibold text-brand-lea dark:text-slate-200">
        {label}
      </span>
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={clsx(
            "rounded border px-2.5 py-1 text-xs font-semibold transition hover:shadow-glow",
            value === o.id
              ? "border-brand-lea bg-brand-lea text-brand-gold"
              : "border-brand-lea/20 text-brand-lea dark:border-white/15 dark:text-slate-200",
          )}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

export function MonthlyThemes({
  months,
  year,
  todayMonth,
  todayDay,
}: {
  months: ThemeMonth[];
  year: number;
  todayMonth: number | null;
  todayDay: number | null;
}) {
  const [style, setStyle] = useState<CardStyle>("stub2");
  // Ticket, names on two lines: his pick "for now" (Dec 1 2026).
  const [opts, setOpts] = useState<StubOpts>({
    lines: 2,
    greet: "off",
    look: "solid",
    wire: "sway",
  });
  // Measured after mount (canvas), so every month gets one shared card size.
  const allNames = useMemo(
    () => months.flatMap((m) => m.people.map((p) => p.name)),
    [months],
  );
  const chars: NameChars = useMemo(
    () => ({
      one: Math.max(...allNames.map((n) => widestChars(n, 1))),
      two: Math.max(...allNames.map((n) => widestChars(n, 2))),
    }),
    [allNames],
  );
  // Start with the current month, then carry on through the year.
  const start = todayMonth ?? 1;
  const ordered = [...months].sort(
    (a, b) => ((a.month - start + 12) % 12) - ((b.month - start + 12) % 12),
  );
  const december = months.find((m) => m.month === 12);
  const june = months.find((m) => m.month === 6);
  const wirePairs = [
    { n: "W1", m: december, sway: false, title: "December · wire still (how it is now)" },
    { n: "W2", m: december, sway: true, title: "December · wire swaying with the cards" },
    { n: "W3", m: june, sway: false, title: "June · wire still (how it is now)" },
    { n: "W4", m: june, sway: true, title: "June · wire swaying with the cards" },
  ];
  const ticketGreeting = opts.greet === "random";
  const comparisons: {
    n: string;
    title: string;
    style: CardStyle;
    lines: 1 | 2;
    note: string;
  }[] = [
    {
      n: "1",
      title: "December · ticket · every name on one line",
      style: "stub2",
      lines: 1,
      note: "Every card the same 330 x 150 ticket; a long name steps down a little to fit.",
    },
    {
      n: "2",
      title: "December · ticket · every name on two lines",
      style: "stub2",
      lines: 2,
      note: "First name on top, last name below, bigger.",
    },
    {
      n: "3",
      title: "December · postcard · every name on one line",
      style: "post2",
      lines: 1,
      note: "A different handwritten message on top of each card.",
    },
    {
      n: "4",
      title: "December · postcard · every name on two lines",
      style: "post2",
      lines: 2,
      note: "Same messages, names stacked.",
    },
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-card border-[0.5px] border-brand-lea/15 bg-white p-4 dark:border-white/10 dark:bg-brand-panel">
        <p className="text-sm font-semibold text-brand-lea dark:text-slate-100">
          The wire: still, then swaying
        </p>
        <p className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">
          Your pick (ticket, names on two lines). When the wire sways, the wire and
          the row of cards rise, fall and tilt together, so every string stays
          attached; each card still has its own dangle on top.
        </p>
      </div>
      {wirePairs.map((w) =>
        w.m ? (
          <ReplayCard key={w.n} n={w.n} title={w.title} motion="Hover to pause.">
            {() => (
              <ThemedCarousel
                m={w.m!}
                year={year}
                todayDay={todayMonth === w.m!.month ? todayDay : null}
                style="stub2"
                lines={2}
                ticketGreeting={false}
                look="solid"
                chars={chars}
                swayWire={w.sway}
              />
            )}
          </ReplayCard>
        ) : null,
      )}

      <div className="rounded-card border-[0.5px] border-brand-lea/15 bg-white p-4 dark:border-white/10 dark:bg-brand-panel">
        <p className="text-sm font-semibold text-brand-lea dark:text-slate-100">
          December, side by side
        </p>
        <p className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">
          The ticket and the postcard, each with every name on one line and then
          on two. Every card in a carousel is one fixed shape; a long name
          shrinks a little on its own card rather than every card growing.
        </p>
      </div>
      {december &&
        comparisons.map((c) => (
          <ReplayCard
            key={c.n}
            n={c.n}
            title={c.title}
            motion={`${c.note} Hover to pause.`}
          >
            {() => (
              <ThemedCarousel
                m={december}
                year={year}
                todayDay={todayMonth === 12 ? todayDay : null}
                style={c.style}
                lines={c.lines}
                ticketGreeting={ticketGreeting}
                look={opts.look}
                chars={chars}
              />
            )}
          </ReplayCard>
        ))}

      <div className="rounded-card border-[0.5px] border-brand-lea/15 bg-white p-4 dark:border-white/10 dark:bg-brand-panel">
        <p className="text-sm font-semibold text-brand-lea dark:text-slate-100">
          Employee card style, all twelve months
        </p>
        <p className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">
          Every card shows the full name, primary department and birthday. The
          ticket options below also change the December comparison above.
        </p>
        <div
          className="mt-3 flex flex-wrap gap-2"
          role="group"
          aria-label="Card style"
        >
          {CARD_STYLES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setStyle(c.id)}
              aria-pressed={style === c.id}
              title={c.note}
              className={clsx(
                "rounded border px-3 py-1.5 text-xs font-semibold transition hover:shadow-glow",
                style === c.id
                  ? "border-brand-lea bg-brand-lea text-brand-gold"
                  : "border-brand-lea/20 text-brand-lea dark:border-white/15 dark:text-slate-200",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-brand-grey dark:text-slate-400">
          {CARD_STYLES.find((c) => c.id === style)?.note}
        </p>
        {isRefined(style) && (
          <div className="mt-3 space-y-2 border-t border-brand-lea/10 pt-3 dark:border-white/10">
            <Toggle
              label="Names"
              value={opts.lines}
              options={[
                { id: 1, name: "One line" },
                { id: 2, name: "Two lines" },
              ]}
              onChange={(v) => setOpts((o) => ({ ...o, lines: v }))}
            />
            <Toggle
              label="Ticket greeting"
              value={opts.greet}
              options={[
                { id: "off", name: "Off" },
                { id: "random", name: "Random, small" },
              ]}
              onChange={(v) => setOpts((o) => ({ ...o, greet: v }))}
            />
            <Toggle
              label="Wire"
              value={opts.wire}
              options={[
                { id: "sway", name: "Swaying" },
                { id: "still", name: "Still" },
              ]}
              onChange={(v) => setOpts((o) => ({ ...o, wire: v }))}
            />
            <Toggle
              label="Ticket look"
              value={opts.look}
              options={STUB_LOOKS}
              onChange={(v) => setOpts((o) => ({ ...o, look: v }))}
            />
          </div>
        )}
      </div>
      {ordered.map((m) => {
        const t = THEMES[m.month];
        return (
          <ReplayCard
            key={m.month}
            n={m.monthName.slice(0, 3)}
            title={`${m.monthName}: ${t.title}`}
            motion={`${t.tagline}. Hover to pause.`}
          >
            {() => (
              <ThemedCarousel
                m={m}
                year={year}
                todayDay={m.month === todayMonth ? todayDay : null}
                style={style}
                lines={opts.lines}
                ticketGreeting={ticketGreeting}
                look={opts.look}
                chars={chars}
                swayWire={opts.wire === "sway"}
              />
            )}
          </ReplayCard>
        );
      })}
    </div>
  );
}
