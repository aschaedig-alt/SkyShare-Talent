"use client";

// THE LIVE BIRTHDAY CAROUSEL — production version of the design he approved on
// 2026-12-01. The scene (particles, decorations, fireworks) is the lab's code as
// approved; the ticket, the dangle and the swaying wire are the approved settings
// only. Data and sizing rules live in lib/celebrations/birthday-design.ts.
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { clsx } from "clsx";
import s from "./BirthdayCarousel.module.css";
import {
  THEMES,
  dangleFor,
  dealtGreeting,
  fitWord,
  inkOn,
  nameFont,
  primaryDepartment,
  seeded,
  splitName,
  textOn,
  ticketGeometry,
  type BirthdayPerson,
  type Theme,
  type TicketGeo,
} from "@/lib/celebrations/birthday-design";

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

// ---- the approved ticket -----------------------------------------------------------

function Ticket({
  p,
  monthShort,
  accent,
  geo,
  greeting,
}: {
  p: BirthdayPerson;
  monthShort: string;
  accent: string;
  geo: TicketGeo;
  greeting: string;
}) {
  const dept = primaryDepartment(p.department);
  const [first, last] = splitName(p.name);
  const greetRoom = geo.room;
  return (
    <div
      className={clsx(s.card, s.v5Ticket)}
      style={{
        width: geo.width,
        height: geo.height,
        borderColor: textOn(accent),
      }}
    >
      <div className={s.v5Text}>
        <div
          className={s.v5Kicker}
          style={{
            color: textOn(accent),
            fontSize: fitWord(greeting.toUpperCase(), greetRoom, 10, 0.78),
          }}
        >
          {greeting}
        </div>
        <div
          className={s.v5Name}
          style={{ fontSize: nameFont(p.name, geo.room) }}
        >
          <span className={s.oneLine}>{first}</span>
          <span className={s.oneLine}>{last || " "}</span>
        </div>
        <div className={s.v5Foot}>
          {dept && (
            <span
              className={s.v5Dept}
              style={{ fontSize: fitWord(dept, geo.room, 11, 0.9) }}
            >
              {dept}
            </span>
          )}
        </div>
      </div>
      <div
        className={s.v5Side}
        style={{ width: geo.side, background: accent, color: inkOn(accent) }}
      >
        <div className={s.v5Mon}>{monthShort}</div>
        <div className={s.v5Day} style={{ fontSize: geo.narrow ? 30 : 42 }}>
          {p.day}
        </div>
        <div className={s.v5Cake}>🎂</div>
      </div>
    </div>
  );
}

function HangingTicket({
  p,
  theme,
  i,
  gi,
  month,
  monthShort,
  geo,
  today,
}: {
  p: BirthdayPerson;
  theme: Theme;
  i: number;
  gi: number;
  month: number;
  monthShort: string;
  geo: TicketGeo;
  today: boolean;
}) {
  const accent = theme.accents[i % theme.accents.length];
  const d = dangleFor(p.key);
  const decoration =
    theme.topper === "ornament" ? (
      <span
        className={clsx(s.ornament, s.v5Ornament)}
        style={{ background: accent }}
      >
        <span className={clsx(s.ornamentCap, s.v5OrnamentCap)} />
      </span>
    ) : (
      <span className={s.topper}>{theme.topper[i % theme.topper.length]}</span>
    );
  return (
    <div
      className={clsx(
        s.item,
        s.itemBig,
        d.curve === "A" ? s.dangleA : s.dangleB,
        s.dangleGap,
        today && s.today,
      )}
      style={
        {
          width: geo.width,
          "--accent": accent,
          "--amp": `${d.amp.toFixed(2)}deg`,
          "--dur": `${d.dur.toFixed(2)}s`,
          "--delay": `${d.delay.toFixed(2)}s`,
        } as CSSProperties
      }
    >
      {today && <span className={s.todayBadge}>TODAY</span>}
      <span className={clsx(s.topperWrap, s.v5Topper)}>
        <span className={s.string} />
        {decoration}
      </span>
      <Ticket
        p={p}
        monthShort={monthShort}
        accent={accent}
        geo={geo}
        greeting={dealtGreeting(month, gi)}
      />
    </div>
  );
}

/**
 * The month's birthdays on the approved carousel: the month's theme, everyone's
 * ticket hanging from a thin wire (December: the string of lights), each card on
 * its own dangle, the wire and the row swaying together, the belt looping.
 */
export function BirthdayCarousel({
  month,
  monthName,
  people,
  todayDay = null,
  speed = 1,
}: {
  month: number;
  monthName: string;
  people: BirthdayPerson[];
  todayDay?: number | null;
  /** How fast the row of names travels: 1 = the approved pace, 2 = twice as fast. */
  speed?: number;
}) {
  const theme = THEMES[month];
  const loop = [...people, ...people];
  const ref = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(900);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth));
    ro.observe(el);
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
  // Speed changes the running animation's rate in place, so the row speeds up or
  // slows down from where it is instead of jumping (changing the CSS duration
  // would move every card to a new spot). Only the travelling row: each card's
  // own swing keeps its pace.
  const trackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    trackRef.current?.getAnimations().forEach((a) => a.updatePlaybackRate(speed));
  }, [speed, people.length]);
  const geo = ticketGeometry(stageW);
  const monthShort = monthName.slice(0, 3).toUpperCase();
  return (
    <div
      ref={ref}
      className={clsx(s.stage, s.stageBig, s.v5Stage, !onScreen && s.paused)}
      style={{ background: theme.bg, color: theme.ink }}
    >
      <Decoration theme={theme} sway />
      {!theme.hang && <span className={clsx(s.wire, s.wireSway)} aria-hidden />}
      <Particles theme={theme} seed={`theme-${month}`} />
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
        <div className={s.empty}>No birthdays on file for {monthName} yet.</div>
      ) : (
        <div className={clsx(s.beltWrap, s.hangWrap, s.wireSway)}>
          <div
            ref={trackRef}
            className={s.track}
            style={{
              animationDuration: `${Math.max(22, people.length * 4.8)}s`,
            }}
          >
            {loop.map((p, i) => (
              <HangingTicket
                key={`${p.key}-${i}`}
                p={p}
                theme={theme}
                i={i}
                gi={i % people.length}
                month={month}
                monthShort={monthShort}
                geo={geo}
                today={todayDay !== null && p.day === todayDay}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
