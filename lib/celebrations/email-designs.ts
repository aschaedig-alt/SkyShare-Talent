/**
 * The monthly birthdays + work anniversaries company email — four looks.
 *
 * Every design returns a COMPLETE, email-safe HTML document: tables for layout,
 * inline styles only, no web fonts, no CSS the big mail clients strip. What the
 * preview page shows in its iframe is byte-for-byte what would be sent, so the
 * preview is the proof.
 *
 * Pure functions with no imports from the database layer, so the client-side
 * studio can re-render instantly as options change.
 *
 * No ages, ever: a birthday carries the day of the month only.
 */

export type DesignPerson = {
  name: string;
  firstName: string;
  initials: string;
  department: string | null;
  day: number;
};

export type DesignInput = {
  monthName: string;
  year: number;
  birthdays: DesignPerson[];
  anniversaries: (DesignPerson & { years: number })[];
};

export type DesignOptions = {
  intro: string;
  showDepartment: boolean;
  /** Pull 5-, 10-, 15-year (etc.) anniversaries into a banner at the top. */
  spotlight: boolean;
  /** "Send them a wish" buttons that open the wishes wall. */
  wishes: boolean;
  wishesUrl: string;
  signoff: string;
};

export type DesignId = "boarding" | "departures" | "confetti" | "classic";

export const DESIGNS: { id: DesignId; name: string; pitch: string }[] = [
  { id: "boarding", name: "Boarding passes", pitch: "Every person gets a ticket. Navy and gold, unmistakably SkyShare." },
  { id: "departures", name: "Departures board", pitch: "An airport flight board where every row is a celebration. The loudest option." },
  { id: "confetti", name: "Confetti cards", pitch: "A bright grid of faces, with big milestones in a banner on top." },
  { id: "classic", name: "Classic, cleaned up", pitch: "Today's email, tidied and branded. Least change for the team." }
];

export const DEFAULT_INTRO =
  "Here's to everyone celebrating this month! Take a second to wish them well. A quick note goes a long way.";

export const isMilestone = (years: number) => years >= 5 && years % 5 === 0;

const NAVY = "#0d2c43";
const GOLD = "#eaaa00";
const EDEN = "#466481";
const SWEET = "#a6c9e7";
const CLOUD = "#f0eee9";
const MIST = "#eaf0f7";
const FONT = "Arial, Helvetica, sans-serif";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const mon3 = (monthName: string) => monthName.slice(0, 3).toUpperCase();
const yrs = (y: number) => `${y} year${y === 1 ? "" : "s"}`;

function doc(body: string, bg: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Celebrations</title></head>
<body style="margin:0;padding:0;background:${bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">${body}</table>
</td></tr></table></body></html>`;
}

function button(label: string, href: string, bg: string, fg: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td style="background:${bg};border-radius:4px;">
<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:14px;font-weight:bold;color:${fg};text-decoration:none;">${esc(label)}</a></td></tr></table>`;
}

function introBlock(text: string, color: string): string {
  if (!text.trim()) return "";
  return `<p style="margin:0;font-family:${FONT};font-size:15px;line-height:22px;color:${color};">${esc(text).replace(/\n/g, "<br>")}</p>`;
}

function nameList(people: { firstName: string }[]): string {
  const names = people.map((p) => p.firstName);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// ---- A. Boarding passes -------------------------------------------------------

function boarding(d: DesignInput, o: DesignOptions): string {
  const spot = o.spotlight ? d.anniversaries.filter((a) => isMilestone(a.years)) : [];
  const pass = (p: DesignPerson, kind: "bday" | "anniv", years?: number) => {
    const accent = kind === "bday" ? GOLD : SWEET;
    const right = kind === "bday" ? "🎂<br><span style=\"font-size:10px;letter-spacing:2px;\">BIRTHDAY</span>" : `<span style="font-size:22px;font-weight:bold;">${years}</span><br><span style="font-size:10px;letter-spacing:2px;">${years === 1 ? "YEAR" : "YEARS"}</span>`;
    return `<tr><td style="padding:0 0 10px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border-radius:4px;border-left:6px solid ${accent};">
<tr>
<td width="70" align="center" style="padding:12px 4px;border-right:2px dashed #d5dde6;font-family:${FONT};color:${NAVY};">
<span style="font-size:10px;letter-spacing:2px;color:${EDEN};">${mon3(d.monthName)}</span><br><span style="font-size:24px;font-weight:bold;">${p.day}</span></td>
<td style="padding:12px 14px;font-family:${FONT};">
<span style="font-size:10px;letter-spacing:2px;color:${EDEN};">PASSENGER</span><br>
<span style="font-size:17px;font-weight:bold;color:${NAVY};">${esc(p.name)}</span>
${o.showDepartment && p.department ? `<br><span style="font-size:12px;color:${EDEN};">${esc(p.department)}</span>` : ""}</td>
<td width="86" align="center" style="padding:12px 6px;font-family:${FONT};color:${NAVY};background:${MIST};border-radius:0 4px 4px 0;">${right}</td>
</tr></table></td></tr>`;
  };
  const heading = (t: string, sub: string) => `<tr><td style="padding:22px 0 10px 0;font-family:${FONT};">
<span style="font-size:11px;letter-spacing:3px;color:${GOLD};font-weight:bold;">${sub}</span><br>
<span style="font-size:22px;font-weight:bold;color:${NAVY};">${t}</span></td></tr>`;

  const body = `
<tr><td style="background:${NAVY};border-radius:4px 4px 0 0;padding:28px 24px;font-family:${FONT};">
<span style="font-size:11px;letter-spacing:4px;color:${GOLD};font-weight:bold;">SKYSHARE · NOW BOARDING</span><br>
<span style="font-size:30px;line-height:36px;font-weight:bold;color:#ffffff;">${esc(d.monthName)} Celebrations</span><br>
<span style="font-size:14px;color:${SWEET};">${d.birthdays.length} birthday${d.birthdays.length === 1 ? "" : "s"} · ${d.anniversaries.length} work anniversar${d.anniversaries.length === 1 ? "y" : "ies"}</span>
</td></tr>
<tr><td style="background:${GOLD};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td style="background:${MIST};padding:20px 20px 8px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td>${introBlock(o.intro, NAVY)}</td></tr>
${spot.length ? `<tr><td style="padding:18px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${NAVY};border-radius:4px;"><tr><td style="padding:16px 18px;font-family:${FONT};color:#ffffff;">
<span style="font-size:11px;letter-spacing:3px;color:${GOLD};font-weight:bold;">★ MILESTONE CLUB</span><br>
${spot.map((s) => `<span style="font-size:18px;font-weight:bold;">${esc(s.name)}</span> <span style="color:${GOLD};font-size:14px;">${yrs(s.years)} with SkyShare</span>`).join("<br>")}
</td></tr></table></td></tr>` : ""}
${d.birthdays.length ? heading("Birthdays", "🎂 GATE B · BIRTHDAYS") + d.birthdays.map((p) => pass(p, "bday")).join("") : ""}
${d.anniversaries.length ? heading("Work anniversaries", "✈ GATE A · ANNIVERSARIES") + d.anniversaries.map((p) => pass(p, "anniv", p.years)).join("") : ""}
${o.wishes ? `<tr><td style="padding:16px 0 8px 0;">${button("✈  Send your wishes", o.wishesUrl, NAVY, "#ffffff")}</td></tr>` : ""}
</table></td></tr>
<tr><td style="background:${MIST};border-radius:0 0 4px 4px;padding:8px 24px 24px 24px;font-family:${FONT};font-size:13px;color:${EDEN};text-align:center;">${esc(o.signoff)}</td></tr>`;
  return doc(body, "#dfe7f0");
}

// ---- B. Departures board ----------------------------------------------------

function departures(d: DesignInput, o: DesignOptions): string {
  const MONO = "'Courier New', Courier, monospace";
  const YEL = "#ffd23f";
  const rows = [
    ...d.birthdays.map((p) => ({ p, what: "BIRTHDAY", status: "🎂 CAKE", years: 0 })),
    ...d.anniversaries.map((p) => ({ p, what: `${p.years} YR ANNIV`, status: isMilestone(p.years) ? "★ MILESTONE" : "✈ ON TIME", years: p.years }))
  ].sort((a, b) => a.p.day - b.p.day || a.p.name.localeCompare(b.p.name));
  const spot = o.spotlight ? d.anniversaries.filter((a) => isMilestone(a.years)) : [];

  const tile = (t: string) => `<span style="background:#1f2a33;color:${YEL};padding:2px 3px;border-radius:2px;">${t}</span>`;
  const row = (r: (typeof rows)[number], i: number) => `<tr style="background:${i % 2 ? "#141b21" : "#0f1418"};">
<td style="padding:9px 6px;font-family:${MONO};font-size:13px;color:${YEL};white-space:nowrap;">${mon3(d.monthName)} ${String(r.p.day).padStart(2, "0")}</td>
<td style="padding:9px 6px;font-family:${MONO};font-size:13px;color:#ffffff;font-weight:bold;">${esc(r.p.name.toUpperCase())}${o.showDepartment && r.p.department ? `<br><span style="font-size:11px;color:#8aa0b2;font-weight:normal;">${esc(r.p.department.toUpperCase())}</span>` : ""}</td>
<td style="padding:9px 6px;font-family:${MONO};font-size:12px;color:${SWEET};">${r.what}<br><span style="font-size:11px;color:${r.status.includes("MILESTONE") ? YEL : "#7ee07e"};">${r.status}</span></td></tr>`;

  const body = `
<tr><td style="background:#0b0f12;border-radius:4px;padding:22px 16px;border:2px solid #222c35;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="font-family:${MONO};font-size:13px;color:#8aa0b2;letter-spacing:2px;">SKYSHARE INTERNATIONAL</td>
<td align="right" style="font-family:${MONO};font-size:13px;color:#8aa0b2;">${mon3(d.monthName)} ${d.year}</td></tr>
<tr><td colspan="2" style="padding:10px 0 4px 0;font-family:${MONO};font-size:22px;line-height:34px;font-weight:bold;">
${"CELEBRATIONS".split("").map(tile).join("&#8202;")}</td></tr>
<tr><td colspan="2" style="padding:6px 0 16px 0;">${introBlock(o.intro, "#d6e2ec")}</td></tr>
${spot.length ? `<tr><td colspan="2" style="padding:0 0 14px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:2px solid ${YEL};border-radius:4px;"><tr><td style="padding:12px 14px;font-family:${MONO};color:${YEL};font-size:14px;">
★ NOW ARRIVING AT A MILESTONE ★<br>${spot.map((s) => `<span style="color:#ffffff;font-weight:bold;">${esc(s.name.toUpperCase())}</span> · ${s.years} YEARS`).join("<br>")}</td></tr></table></td></tr>` : ""}
<tr><td colspan="2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr><td style="padding:6px 6px;font-family:${MONO};font-size:11px;color:#8aa0b2;letter-spacing:2px;border-bottom:1px solid #2a3640;">DATE</td>
<td style="padding:6px 6px;font-family:${MONO};font-size:11px;color:#8aa0b2;letter-spacing:2px;border-bottom:1px solid #2a3640;">PASSENGER</td>
<td style="padding:6px 6px;font-family:${MONO};font-size:11px;color:#8aa0b2;letter-spacing:2px;border-bottom:1px solid #2a3640;">FLIGHT / STATUS</td></tr>
${rows.length ? rows.map(row).join("") : `<tr><td colspan="3" style="padding:14px 8px;font-family:${MONO};color:#8aa0b2;">NO FLIGHTS THIS MONTH</td></tr>`}
</table></td></tr>
${o.wishes ? `<tr><td colspan="2" style="padding:20px 0 4px 0;">${button("▶ BOARD NOW: SEND A WISH", o.wishesUrl, YEL, "#0b0f12")}</td></tr>` : ""}
<tr><td colspan="2" style="padding:16px 0 0 0;font-family:${MONO};font-size:12px;color:#8aa0b2;text-align:center;">${esc(o.signoff.toUpperCase())}</td></tr>
</table></td></tr>`;
  return doc(body, "#1a2228");
}

// ---- C. Confetti cards ------------------------------------------------------

const CONFETTI = ["#eaaa00", "#466481", "#e4607a", "#2bb3a3", "#8a6fd1", "#f08a3c"];

function confetti(d: DesignInput, o: DesignOptions): string {
  const spot = o.spotlight ? d.anniversaries.filter((a) => isMilestone(a.years)) : [];
  const rest = d.anniversaries.filter((a) => !spot.includes(a));
  const card = (p: DesignPerson, i: number, label: string) => `<td width="33%" valign="top" align="center" style="padding:6px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border-radius:4px;border-top:4px solid ${CONFETTI[i % CONFETTI.length]};">
<tr><td align="center" style="padding:14px 6px 12px 6px;font-family:${FONT};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="52" height="52" align="center" valign="middle" style="width:52px;height:52px;border-radius:26px;background:${CONFETTI[i % CONFETTI.length]};color:#ffffff;font-size:18px;font-weight:bold;font-family:${FONT};">${esc(p.initials)}</td></tr></table>
<div style="padding-top:8px;font-size:14px;font-weight:bold;color:${NAVY};">${esc(p.name)}</div>
${o.showDepartment && p.department ? `<div style="font-size:11px;color:${EDEN};">${esc(p.department)}</div>` : ""}
<div style="padding-top:6px;font-size:12px;color:${NAVY};"><b>${label}</b></div>
</td></tr></table></td>`;
  const grid = (cells: string[]) => {
    const out: string[] = [];
    for (let i = 0; i < cells.length; i += 3) {
      const r = cells.slice(i, i + 3);
      while (r.length < 3) r.push(`<td width="33%" style="padding:6px;"></td>`);
      out.push(`<tr>${r.join("")}</tr>`);
    }
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${out.join("")}</table>`;
  };
  const head = (emoji: string, t: string, names: string) => `<tr><td style="padding:22px 6px 6px 6px;font-family:${FONT};">
<span style="font-size:22px;font-weight:bold;color:${NAVY};">${emoji} ${t}</span>${names ? `<br><span style="font-size:13px;color:${EDEN};">Happy ${t === "Birthdays" ? "birthday" : "anniversary"}, ${esc(names)}!</span>` : ""}</td></tr>`;

  const dots = CONFETTI.map((c) => `<span style="color:${c};font-size:18px;">●</span>`).join("&nbsp;&nbsp;");
  const body = `
<tr><td align="center" style="background:#ffffff;border-radius:4px 4px 0 0;padding:26px 20px 18px 20px;font-family:${FONT};">
<div>${dots}</div>
<div style="padding-top:8px;font-size:12px;letter-spacing:4px;color:${GOLD};font-weight:bold;">SKYSHARE</div>
<div style="font-size:34px;line-height:40px;font-weight:bold;color:${NAVY};">Happy ${esc(d.monthName)}!</div>
<div style="padding-top:12px;">${introBlock(o.intro, EDEN)}</div>
</td></tr>
<tr><td style="background:${CLOUD};padding:6px 14px 20px 14px;border-radius:0 0 4px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${spot.length ? `<tr><td style="padding:16px 6px 0 6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${GOLD};border-radius:4px;"><tr><td align="center" style="padding:18px 14px;font-family:${FONT};color:${NAVY};">
<div style="font-size:12px;letter-spacing:3px;font-weight:bold;">🏆 BIG MILESTONE${spot.length > 1 ? "S" : ""}</div>
${spot.map((s) => `<div style="padding-top:6px;font-size:22px;font-weight:bold;">${esc(s.name)}</div><div style="font-size:14px;">${yrs(s.years)} at SkyShare · ${d.monthName} ${ordinal(s.day)}</div>`).join("")}
</td></tr></table></td></tr>` : ""}
${d.birthdays.length ? head("🎂", "Birthdays", nameList(d.birthdays)) + `<tr><td>${grid(d.birthdays.map((p, i) => card(p, i, `${d.monthName.slice(0, 3)} ${ordinal(p.day)}`)))}</td></tr>` : ""}
${rest.length ? head("🎉", "Anniversaries", nameList(rest)) + `<tr><td>${grid(rest.map((p, i) => card(p, i + 2, `${yrs(p.years)} · ${d.monthName.slice(0, 3)} ${ordinal(p.day)}`)))}</td></tr>` : ""}
${o.wishes ? `<tr><td style="padding:20px 0 4px 0;">${button("🎈 Leave them a note", o.wishesUrl, NAVY, "#ffffff")}</td></tr>` : ""}
<tr><td align="center" style="padding:14px 0 0 0;font-family:${FONT};font-size:13px;color:${EDEN};">${esc(o.signoff)}</td></tr>
</table></td></tr>`;
  return doc(body, MIST);
}

// ---- D. Classic, cleaned up ---------------------------------------------------

function classic(d: DesignInput, o: DesignOptions): string {
  const line = (left: string, mid: string, right: string, i: number) => `<tr style="background:${i % 2 ? "#ffffff" : "#f6f8fb"};">
<td style="padding:8px 8px;font-family:${FONT};font-size:14px;color:${NAVY};font-weight:bold;">${left}</td>
<td style="padding:8px 8px;font-family:${FONT};font-size:13px;color:${EDEN};">${mid}</td>
<td align="right" style="padding:8px 8px;font-family:${FONT};font-size:14px;color:${NAVY};white-space:nowrap;">${right}</td></tr>`;
  const table = (title: string, inner: string) => `<tr><td style="padding:18px 0 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d5dde6;border-radius:4px;">
<tr><td colspan="3" style="background:${NAVY};padding:10px 12px;font-family:${FONT};font-size:18px;font-weight:bold;color:#ffffff;border-radius:4px 4px 0 0;">${title}</td></tr>${inner}</table></td></tr>`;
  const body = `
<tr><td style="background:#ffffff;border-radius:4px;padding:24px;border-top:4px solid ${GOLD};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="font-family:${FONT};font-size:24px;font-weight:bold;color:${NAVY};">Happy Birthday! Happy Anniversary!</td></tr>
<tr><td style="padding:10px 0 0 0;">${introBlock(o.intro, NAVY)}</td></tr>
${d.birthdays.length ? `<tr><td style="padding:14px 0 0 0;font-family:${FONT};font-size:14px;color:${NAVY};">We would like to wish <b>${esc(nameList(d.birthdays))}</b> a Happy Birthday!</td></tr>` : ""}
${d.birthdays.length ? table(`🎂 ${esc(d.monthName)} Birthdays`, d.birthdays.map((p, i) => line(esc(p.name), o.showDepartment && p.department ? esc(p.department) : "", `${d.monthName.slice(0, 3)} ${ordinal(p.day)}`, i)).join("")) : ""}
${d.anniversaries.length ? `<tr><td style="padding:22px 0 0 0;font-family:${FONT};font-size:14px;color:${NAVY};">We would like to wish <b>${esc(nameList(d.anniversaries))}</b> a Happy Anniversary!</td></tr>` : ""}
${d.anniversaries.length ? table(`🎉 ${esc(d.monthName)} Anniversaries`, d.anniversaries.map((p, i) => line(`${esc(p.name)}${o.spotlight && isMilestone(p.years) ? ` <span style="color:${GOLD};">★</span>` : ""}`, `${yrs(p.years)}${o.showDepartment && p.department ? ` · ${esc(p.department)}` : ""}`, `${d.monthName.slice(0, 3)} ${ordinal(p.day)}`, i)).join("")) : ""}
${o.wishes ? `<tr><td style="padding:22px 0 0 0;">${button("Send a wish", o.wishesUrl, NAVY, "#ffffff")}</td></tr>` : ""}
<tr><td style="padding:20px 0 0 0;font-family:${FONT};font-size:13px;color:${EDEN};">${esc(o.signoff)}</td></tr>
</table></td></tr>`;
  return doc(body, MIST);
}

export function renderCelebrationEmail(design: DesignId, d: DesignInput, o: DesignOptions): string {
  switch (design) {
    case "boarding":
      return boarding(d, o);
    case "departures":
      return departures(d, o);
    case "confetti":
      return confetti(d, o);
    case "classic":
      return classic(d, o);
  }
}

export function celebrationSubject(design: DesignId, d: DesignInput): string {
  switch (design) {
    case "boarding":
      return `✈️ Now boarding: ${d.monthName} birthdays & anniversaries`;
    case "departures":
      return `🛫 ${d.monthName} departures board: who we're celebrating`;
    case "confetti":
      return `🎉 Happy ${d.monthName}, SkyShare! Birthdays & anniversaries`;
    case "classic":
      return "Happy Birthday!!! Happy Anniversary!!!";
  }
}
