// ONE PERSON'S TICKET, SWINGING, AS AN ANIMATED GIF — for the monthly birthday
// email itself (his ask, Dec 2 2026: "is there no way to have animation on the
// actual email names itself?" -> "Yes, build it").
//
// Gmail will not run CSS animation, but it plays GIFs, so each ticket is drawn
// frame by frame the same way as the banner (next/og -> sharp -> gifenc): the
// approved ticket (greeting, first name over last name, department, coloured
// stub with month, day and cake) hanging from its decoration on a string and
// swinging on that person's own dangle (lib/celebrations/birthday-design.ts),
// gentler than on the live page so the name stays easy to read.
//
// The GIF is drawn on the theme's solid colour, the colour it sits on in the
// email, because GIF transparency has no soft edges. Drawn at 1.5x and shown at
// TICKET_GIF.width: sharp on phones at about 100 KB a person (2x was 220 KB).
import { dangleFor, dealtGreeting, fitWord, inkOn, nameFont, primaryDepartment, splitName, textOn, THEMES } from "@/lib/celebrations/birthday-design";
import { encodeGif, jsxPixels } from "@/lib/celebrations/banner-gif";

/** Size the GIF is SHOWN at in the email (it is drawn at 1.5x this). */
export const TICKET_GIF = { width: 290, height: 176 };
// Drawn at 1.5x and shown at 1x: sharp on phones, about 100 KB per person.
const S = 1.5;
const FRAMES = 14;

// The ticket inside the GIF, in display pixels (the approved 330x150 ticket at 0.82).
const T = { w: 266, h: 124, side: 70, m: 15, x: 12, stringTop: 2, string: 18 };

/** First solid colour of a theme background (the email cannot use gradients). */
export function themeSolid(month: number): string {
  return THEMES[month].bg.match(/#[0-9a-f]{6}|#[0-9a-f]{3}/i)?.[0] ?? "#0d2c43";
}

type TicketInput = { name: string; department: string | null; day: number; key: string; index: number; month: number; monthName: string };

function frameJsx(p: TicketInput, k: number) {
  const theme = THEMES[p.month];
  const accent = theme.accents[p.index % theme.accents.length];
  const d = dangleFor(p.key);
  // Gentler than the live page (2.5-6 deg there), so the name reads easily.
  const amp = 1.2 + (d.amp - 2.5) * 0.4; // 1.2 - 2.6 deg
  const phase = (-d.delay / 4) * Math.PI * 2; // each person starts somewhere different
  const angle = amp * Math.sin((k / FRAMES) * Math.PI * 2 + phase);
  const [first, last] = splitName(p.name);
  const room = T.w - T.side - 30;
  const nf = Math.min(25, nameFont(p.name, room));
  const greeting = dealtGreeting(p.month, p.index).toUpperCase();
  const gf = fitWord(greeting, room, 9, 0.78);
  const dept = primaryDepartment(p.department)?.toUpperCase() ?? "";
  const df = fitWord(dept, room, 9.5, 0.95);
  const monthShort = p.monthName.slice(0, 3).toUpperCase();
  const px = (n: number) => n * S;
  const ornament = theme.topper === "ornament";
  const topper = ornament ? null : theme.topper[p.index % theme.topper.length];
  return (
    <div style={{ width: px(TICKET_GIF.width), height: px(TICKET_GIF.height), display: "flex", position: "relative", background: themeSolid(p.month), fontFamily: "Inter" }}>
      <div
        style={{
          position: "absolute",
          left: px(T.x),
          top: px(T.stringTop),
          width: px(T.w),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          transform: `rotate(${angle.toFixed(3)}deg)`,
          transformOrigin: "50% 0"
        }}
      >
        <div style={{ width: px(1.2), height: px(T.string), background: theme.ink, opacity: 0.6 }} />
        <div
          style={{
            width: px(T.w),
            height: px(T.h),
            marginTop: px(8),
            display: "flex",
            background: "#fbfcfd",
            borderRadius: px(4),
            boxShadow: `0 ${px(4)}px ${px(10)}px rgba(0,0,0,0.28)`,
            overflow: "hidden"
          }}
        >
          <div style={{ flex: 1, position: "relative", display: "flex" }}>
            <div style={{ position: "absolute", left: px(T.m), top: px(T.m - gf * 0.12), fontSize: px(gf), lineHeight: 1, fontWeight: 800, letterSpacing: px(1), color: textOn(accent), display: "flex" }}>
              {greeting}
            </div>
            <div style={{ position: "absolute", left: px(T.m), top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <div style={{ fontSize: px(nf), lineHeight: 1.1, fontWeight: 800, color: "#0d2c43", letterSpacing: px(-0.2), display: "flex" }}>{first}</div>
              <div style={{ fontSize: px(nf), lineHeight: 1.1, fontWeight: 800, color: "#0d2c43", letterSpacing: px(-0.2), display: "flex" }}>{last || " "}</div>
            </div>
            {dept && (
              <div style={{ position: "absolute", left: px(T.m), bottom: px(T.m - df * 0.18), fontSize: px(df), lineHeight: 1, fontWeight: 700, letterSpacing: px(1.2), color: "#6a7d90", display: "flex" }}>
                {dept}
              </div>
            )}
          </div>
          <div
            style={{
              width: px(T.side),
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              background: accent,
              color: inkOn(accent),
              borderLeft: `${px(2)}px dashed rgba(255,255,255,0.75)`
            }}
          >
            <div style={{ fontSize: px(10), fontWeight: 800, letterSpacing: px(2.5), display: "flex" }}>{monthShort}</div>
            <div style={{ fontSize: px(34), fontWeight: 800, lineHeight: 1, margin: `${px(2)}px 0 ${px(4)}px`, display: "flex" }}>{String(p.day)}</div>
            <div style={{ fontSize: px(14), lineHeight: 1, display: "flex" }}>🎂</div>
          </div>
        </div>
        {/* The decoration last, so it is painted over the card (as on the live page). */}
        <div style={{ position: "absolute", left: 0, top: px(T.string - 1), width: px(T.w), display: "flex", justifyContent: "center" }}>
          {ornament ? (
            <div style={{ width: px(18), height: px(18), borderRadius: px(9), background: accent, display: "flex", boxShadow: `0 ${px(1)}px ${px(2)}px rgba(0,0,0,0.3)` }} />
          ) : (
            <div style={{ fontSize: px(17), lineHeight: 1, display: "flex" }}>{topper}</div>
          )}
        </div>
      </div>
    </div>
  );
}

/** One person's swinging ticket as GIF bytes. Takes a couple of seconds. */
export async function renderTicketGif(p: TicketInput): Promise<Buffer> {
  const size = { width: Math.round(TICKET_GIF.width * S), height: Math.round(TICKET_GIF.height * S) };
  const frames: Uint8Array[] = [];
  for (let k = 0; k < FRAMES; k++) frames.push(await jsxPixels(frameJsx(p, k), size));
  // One swing per loop at the person's own pace, kept between 1.7s and 2.8s: slower
  // than that and 14 frames read as jerky rather than swinging.
  const d = dangleFor(p.key);
  const delay = Math.min(200, Math.max(120, Math.round((d.dur * 1000) / FRAMES / 10) * 10));
  return encodeGif(frames, size.width, size.height, delay, 48);
}
