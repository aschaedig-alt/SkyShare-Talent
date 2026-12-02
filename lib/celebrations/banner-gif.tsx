// THE ANIMATED BANNER at the top of the monthly birthday email (his pick, Dec 1 2026:
// "Option C: hybrid" — a moving banner, then every person as a still ticket, then a
// button to the live page). Gmail plays animated GIFs but not CSS animation, so the
// motion has to be baked into an image.
//
// How: each frame is drawn with next/og's ImageResponse (the same renderer Next uses
// for social cards: JSX + inline styles -> PNG), decoded to pixels with sharp, and
// the frames are encoded into one looping GIF with gifenc. Every card's swing and the
// wire's sway complete WHOLE cycles across the loop, so it repeats seamlessly.
//
// The banner carries the month's greetings, not names: everyone is named in the
// tickets below it, so the banner never features some people over others.
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import sharp from "sharp";
// gifenc arrives in two shapes: under tsx/Node (scripts) its functions sit on a
// DEFAULT object, but inside the Next.js server bundle the ESM build is used and
// they are NAMED exports with no usable default. Taking the default only worked in
// scripts and failed in the app with "quantize is not a function" (found Dec 2 2026
// before any banner had been drawn by the live site). Pick whichever has them.
import * as gifencModule from "gifenc";
import { THEMES, dealtGreeting, inkOn, seeded, textOn } from "@/lib/celebrations/birthday-design";
import { INTER_700_WOFF_BASE64, INTER_800_WOFF_BASE64 } from "@/lib/celebrations/banner-fonts";

export const BANNER = { width: 600, height: 260 };
const FRAMES = 24;
const FRAME_MS = 100; // 2.4s loop
const CARD = { w: 150, h: 74, side: 40 };

const fontData = (b64: string) => {
  const buf = Buffer.from(b64, "base64");
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};
export const FONTS = [
  { name: "Inter", data: fontData(INTER_700_WOFF_BASE64), weight: 700 as const, style: "normal" as const },
  { name: "Inter", data: fontData(INTER_800_WOFF_BASE64), weight: 800 as const, style: "normal" as const }
];

type GifencLib = { GIFEncoder: typeof gifencModule.GIFEncoder; quantize: typeof gifencModule.quantize; applyPalette: typeof gifencModule.applyPalette };
const gifencNs = gifencModule as unknown as GifencLib & { default?: Partial<GifencLib> };
const gifenc: GifencLib = typeof gifencNs.quantize === "function" ? gifencNs : (gifencNs.default as GifencLib);
const { GIFEncoder, applyPalette, quantize } = gifenc;

function frameJsx(month: number, monthName: string, count: number, k: number) {
  const theme = THEMES[month];
  const t = (k / FRAMES) * Math.PI * 2; // 0..2pi over the loop
  // The wire and the row sway together: a slight tilt and a small dip.
  const wireTilt = 0.6 * Math.sin(t);
  const wireDip = 1.5 + 1.5 * Math.sin(t + Math.PI / 2);
  const wireY = 92;
  const slots = 5;
  const gap = (BANNER.width - slots * CARD.w) / (slots + 1);
  const rnd = seeded(`banner-${month}`);
  const snow = Array.from({ length: 26 }, () => ({ x: rnd() * BANNER.width, y0: rnd() * BANNER.height, r: 1.2 + rnd() * 1.8, sp: 1 + Math.floor(rnd() * 2) }));
  const isLights = theme.deco === "lights";
  const bulbColors = ["#ff4f4f", "#ffd23f", "#4fe36b", "#4fb8ff"];
  return (
    <div style={{ width: BANNER.width, height: BANNER.height, display: "flex", position: "relative", background: theme.bg, color: theme.ink, fontFamily: "Inter", overflow: "hidden" }}>
      {/* drifting dots (snow / petals / sparkle), whole cycles over the loop */}
      {snow.map((d, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: d.x,
            top: (d.y0 + (k / FRAMES) * BANNER.height * d.sp) % BANNER.height,
            width: d.r * 2,
            height: d.r * 2,
            borderRadius: 999,
            background: theme.ink,
            opacity: 0.35
          }}
        />
      ))}
      {/* title */}
      <div style={{ position: "absolute", left: 22, top: 16, display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>{theme.title}</div>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85, marginTop: 4 }}>{theme.tagline}</div>
      </div>
      <div
        style={{
          position: "absolute",
          right: 20,
          top: 18,
          padding: "4px 8px",
          borderRadius: 4,
          background: "rgba(255,255,255,0.88)",
          color: "#0d2c43",
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: 1.5,
          display: "flex"
        }}
      >
        {`${count} ${monthName.toUpperCase()} ${count === 1 ? "BIRTHDAY" : "BIRTHDAYS"}`}
      </div>
      {/* the wire (December: the string of lights) and the hanging row, swaying together */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: wireY + wireDip,
          width: BANNER.width,
          height: BANNER.height - wireY,
          display: "flex",
          transform: `rotate(${wireTilt.toFixed(3)}deg)`,
          transformOrigin: "50% 0"
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, width: BANNER.width, height: 2, background: theme.ink, opacity: 0.45 }} />
        {isLights &&
          Array.from({ length: 16 }, (_, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                left: 12 + i * 37,
                top: 1,
                width: 8,
                height: 11,
                borderRadius: 999,
                background: bulbColors[i % 4],
                opacity: (i + k) % 4 === 0 ? 0.45 : 1
              }}
            />
          ))}
        {Array.from({ length: slots }, (_, i) => {
          const accent = theme.accents[i % theme.accents.length];
          // Each card: its own swing size and phase; 1 or 2 whole cycles per loop.
          const amp = 3 + ((i * 37) % 5);
          const cycles = i % 2 === 0 ? 1 : 2;
          const phase = (i * 1.7) % (Math.PI * 2);
          const angle = amp * Math.sin(t * cycles + phase);
          const x = gap + i * (CARD.w + gap);
          const greeting = dealtGreeting(month, i);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x,
                top: 0,
                width: CARD.w,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                transform: `rotate(${angle.toFixed(2)}deg)`,
                transformOrigin: "50% 0"
              }}
            >
              <div style={{ width: 1, height: 14, background: theme.ink, opacity: 0.55 }} />
              {theme.topper === "ornament" ? (
                <div style={{ width: 20, height: 20, borderRadius: 999, background: accent, marginBottom: -8, display: "flex" }} />
              ) : (
                <div style={{ fontSize: 18, marginBottom: -8, display: "flex" }}>{theme.topper[i % theme.topper.length]}</div>
              )}
              <div
                style={{
                  width: CARD.w,
                  height: CARD.h,
                  display: "flex",
                  background: "#fbfcfd",
                  borderRadius: 4,
                  boxShadow: "0 6px 14px rgba(0,0,0,0.28)",
                  overflow: "hidden"
                }}
              >
                <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 0 0 10px" }}>
                  <div style={{ fontSize: 7, fontWeight: 800, letterSpacing: 1, color: "#8a99a8" }}>BOARDING PASS</div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: textOn(accent), marginTop: 4, lineHeight: 1.15 }}>{greeting}</div>
                </div>
                <div
                  style={{
                    width: CARD.side,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    background: accent,
                    color: inkOn(accent),
                    borderLeft: "2px dashed rgba(255,255,255,0.75)"
                  }}
                >
                  <div style={{ fontSize: 8, fontWeight: 800, letterSpacing: 1.5 }}>{monthName.slice(0, 3).toUpperCase()}</div>
                  <div style={{ fontSize: 18, display: "flex" }}>🎂</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Draw one frame (JSX) to raw RGBA pixels. Shared with the ticket GIFs. */
export async function jsxPixels(jsx: ReactElement, size: { width: number; height: number }): Promise<Uint8Array> {
  const res = new ImageResponse(jsx, { ...size, fonts: FONTS, emoji: "twemoji" });
  const png = Buffer.from(await res.arrayBuffer());
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

/**
 * Frames -> one looping GIF. One palette for the whole loop (sampled across
 * frames) so colours do not flicker between frames.
 */
export function encodeGif(frames: Uint8Array[], width: number, height: number, delayMs: number, colors = 256): Buffer {
  const sample = new Uint8Array(frames.length * 4 * 4000);
  let o = 0;
  for (const f of frames) for (let i = 0; i < 4000; i++) {
    const p = Math.floor((i * f.length) / 4 / 4000) * 4;
    sample[o++] = f[p]; sample[o++] = f[p + 1]; sample[o++] = f[p + 2]; sample[o++] = f[p + 3];
  }
  const palette = quantize(sample, colors);
  const gif = GIFEncoder();
  frames.forEach((f, i) => {
    const index = applyPalette(f, palette);
    gif.writeFrame(index, width, height, { palette: i === 0 ? palette : undefined, delay: delayMs, repeat: 0 });
  });
  gif.finish();
  return Buffer.from(gif.bytes());
}

/** The month's banner as an animated GIF (bytes). Takes a few seconds; done once per draft. */
export async function renderBirthdayBanner(input: { month: number; monthName: string; count: number }): Promise<Buffer> {
  const frames: Uint8Array[] = [];
  for (let k = 0; k < FRAMES; k++) frames.push(await jsxPixels(frameJsx(input.month, input.monthName, input.count, k), BANNER));
  return encodeGif(frames, BANNER.width, BANNER.height, FRAME_MS);
}
