// THE MONTHLY BIRTHDAY DESIGN — the look he approved on 2026-12-01 ("build it!!"),
// lifted out of the boarding pass lab (components/compliments/BoardingPassLabSet4.tsx)
// so production does not depend on the lab's sketchbook of rejected variants.
//
// Approved:  ticket with a solid stub · names on two lines · a small random greeting
//            per card · Inter · fixed 330x150 card · 18px margins · name centred ·
//            every card dangles from its decoration on a thin wire · the wire sways
//            with the cards · one theme per month (wording kept exactly as approved).
//
// Pure data and arithmetic, no React and no CSS, so the live page, the email and
// the animated banner all draw from the same source.

/** Deterministic random numbers: the same person always gets the same swing. */
export function seeded(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++)
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** One person on the month's carousel. No birth YEAR, ever: day and month only. */
export type BirthdayPerson = {
  key: string;
  name: string;
  /** Primary department as recorded ("FlightOps | Pilots" shows as "FlightOps"). */
  department: string | null;
  day: number;
};

export function primaryDepartment(d: string | null | undefined): string | null {
  const first = d?.split("|")[0]?.trim();
  return first ? first : null;
}

// ---- the twelve monthly themes (titles and taglines exactly as he approved) ----

export type ParticleMode = "fall" | "rise" | "across" | "twinkle" | "rain";
export type Deco =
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
export type Motion =
  "mSwing" | "mBob" | "mFloat" | "mSway" | "mWobble" | "mGrow" | "mTilt";

export type Theme = {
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

export const THEMES: Record<number, Theme> = {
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

// ---- greetings: one is dealt to each card, in the month's voice ----

export const GREETING_POOLS: Record<number, string[]> = {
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

/** The month's greetings shuffled once (seeded), then dealt in order: neighbours never
 *  match and nothing repeats until the whole list has been used. */
function shuffledPool(month: number): string[] {
  const pool = [...GREETING_POOLS[month]];
  const rnd = seeded(`greetings-${month}`);
  for (let k = pool.length - 1; k > 0; k--) {
    const j = Math.floor(rnd() * (k + 1));
    [pool[k], pool[j]] = [pool[j], pool[k]];
  }
  return pool;
}
export const dealtGreeting = (month: number, i: number) => {
  const pool = shuffledPool(month);
  return pool[i % pool.length];
};

/** Accent used AS TEXT on a white card: very light colours darken so they stay readable. */
export function textOn(hex: string): string {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.72 ? "#466481" : hex;
}

/** Dark navy text on light colours, white on dark ones. */
export function inkOn(hex: string): string {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? "#0d2c43" : "#ffffff";
}

// ---- the ticket -------------------------------------------------------------------

export const TICKET = { w: 330, h: 150, side: 88, sideNarrow: 64, margin: 18 };
const PAD = 34; // the name's horizontal allowance inside the text area
const NAME_FONT = 30; // two-line names
const MIN_FONT = 14;

// Width of each letter in ems for Inter at weight 800, times 1.10 so no name is
// ever wider than estimated (calibrated Dec 1 2026 on all 311 name lines of the
// year: Inter runs at most 1.087x the base table). Character counts, not browser
// measurement, so the server, the browser and the banner draw the same sizes.
const WIDE = "mwMW";
const NARROW = "iljtfrI.,' -";
export const emWidth = (text: string) =>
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

export const splitName = (n: string): [string, string] => {
  const parts = n.trim().split(/\s+/);
  return parts.length < 2 ? [n, ""] : [parts[0], parts.slice(1).join(" ")];
};

export type TicketGeo = {
  width: number;
  height: number;
  side: number;
  room: number;
  narrow: boolean;
};

/** One fixed ticket shape; narrower only on a screen that cannot fit it. */
export function ticketGeometry(stageW: number): TicketGeo {
  const narrow = stageW < 460;
  const width = Math.min(TICKET.w, stageW - (narrow ? 24 : 48));
  const side = narrow ? TICKET.sideNarrow : TICKET.side;
  return { width, height: TICKET.h, side, room: width - side - PAD, narrow };
}

/** The name's font on THIS card: big by default, smaller only if this name needs it. */
export const nameFont = (name: string, room: number) =>
  Math.max(
    MIN_FONT,
    Math.min(
      NAME_FONT,
      Math.floor(room / Math.max(...splitName(name).map((t) => emWidth(t)))),
    ),
  );

/** A small line (greeting) sized to fit; em is its average character width. */
export const fitWord = (text: string, room: number, base: number, em: number) =>
  Math.max(
    8,
    Math.min(base, Math.floor((room / (text.length * em)) * 10) / 10),
  );

/** Each person's dangle: swing size, speed, start point and curve, seeded by person. */
export function dangleFor(key: string) {
  const rnd = seeded(`dangle-${key}`);
  const amp = 2.5 + rnd() * 3.5; // degrees
  const dur = 2.6 + rnd() * 2.2; // seconds
  const delay = -rnd() * 4; // seconds
  const curve: "A" | "B" = rnd() < 0.5 ? "A" : "B";
  return { amp, dur, delay, curve };
}
