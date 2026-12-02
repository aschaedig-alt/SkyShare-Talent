import {
  THEMES,
  dealtGreeting,
  fitWord,
  inkOn,
  nameFont,
  primaryDepartment,
  splitName,
  textOn
} from "@/lib/celebrations/birthday-design";
import type { MonthlyDraft } from "@/lib/celebrations/monthly-email";

// THE EMAIL ITSELF (Option C, his pick Dec 1 2026): the animated banner, then
// everyone as a STILL ticket, then a button to the live page where they swing.
//
// Email HTML is its own world: tables, inline styles, no CSS animation, no web
// fonts in Outlook. So the tickets here are the approved ticket redrawn with
// tables: greeting, first name over last name, department, and the coloured stub
// with the month, the day and the cake. Sizes come from the same rules as the
// live page (nameFont / fitWord), so a long name shrinks rather than wraps.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONT = "Inter, 'Segoe UI', Helvetica, Arial, sans-serif";
const WIDTH = 600;
const COL = 280; // two tickets per row
const SIDE = 70;
const PADX = 14;

/** The first solid colour of a theme background (the email cannot rely on gradients). */
function solidOf(bg: string): string {
  return bg.match(/#[0-9a-f]{6}|#[0-9a-f]{3}/i)?.[0] ?? "#0d2c43";
}

function ticket(p: MonthlyDraft["people"][number], i: number, d: MonthlyDraft): string {
  const theme = THEMES[d.month];
  const accent = theme.accents[i % theme.accents.length];
  const [first, last] = splitName(p.name);
  const room = COL - SIDE - PADX * 2 - 6;
  const nf = Math.min(24, nameFont(p.name, room));
  const greeting = dealtGreeting(d.month, i);
  const gf = fitWord(greeting.toUpperCase(), room, 11, 0.78);
  const dept = primaryDepartment(p.department);
  const monthShort = d.monthName.slice(0, 3).toUpperCase();
  return `
<table role="presentation" width="${COL}" cellpadding="0" cellspacing="0" border="0" style="width:${COL}px;border-collapse:separate;background:#fbfcfd;border-radius:4px;border:1px solid ${textOn(accent)};">
  <tr>
    <td valign="middle" style="padding:14px ${PADX}px;height:104px;font-family:${FONT};">
      <div style="font-size:${gf}px;line-height:1.2;font-weight:800;color:${textOn(accent)};margin:0 0 6px 0;">${esc(greeting)}</div>
      <div style="font-size:${nf}px;line-height:1.12;font-weight:800;color:#0d2c43;white-space:nowrap;">${esc(first)}</div>
      <div style="font-size:${nf}px;line-height:1.12;font-weight:800;color:#0d2c43;white-space:nowrap;">${esc(last || " ")}</div>
      ${dept ? `<div style="font-size:${fitWord(dept, room, 11, 0.9)}px;line-height:1.3;font-weight:600;color:#5b6b7a;margin-top:8px;white-space:nowrap;">${esc(dept)}</div>` : ""}
    </td>
    <td width="${SIDE}" valign="middle" align="center" style="width:${SIDE}px;background:${accent};color:${inkOn(accent)};border-left:2px dashed rgba(255,255,255,0.75);border-radius:0 4px 4px 0;font-family:${FONT};">
      <div style="font-size:11px;font-weight:800;letter-spacing:2px;">${monthShort}</div>
      <div style="font-size:32px;line-height:1.1;font-weight:800;">${p.day}</div>
      <div style="font-size:20px;line-height:1.2;">&#127874;</div>
    </td>
  </tr>
</table>`;
}

export function buildBirthdayEmailHtml({ draft, pageUrl, bannerUrl }: { draft: MonthlyDraft; pageUrl: string; bannerUrl: string }): string {
  const theme = THEMES[draft.month];
  const bg = solidOf(theme.bg);
  const ink = theme.ink;
  // Two tickets side by side on a desktop; on a phone the blocks wrap to one per
  // row instead of making the reader scroll sideways (inline-block, not a table row).
  const cards = draft.people
    .map((p, i) => `<div style="display:inline-block;vertical-align:top;width:${COL}px;max-width:100%;margin:0 6px 14px 6px;text-align:left;">${ticket(p, i, draft)}</div>`)
    .join("");
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(draft.subject)}</title></head>
<body style="margin:0;padding:0;background:#eaf0f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eaf0f7;">
<tr><td align="center" style="padding:20px 8px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${WIDTH}px;background:${bg};border-radius:4px;">
    <tr><td style="padding:0;">
      <a href="${esc(pageUrl)}" style="display:block;text-decoration:none;">
        <img src="${esc(bannerUrl)}" width="${WIDTH}" height="260" alt="${esc(theme.title)}: ${esc(draft.monthName)} birthdays" style="display:block;width:100%;max-width:${WIDTH}px;height:auto;border:0;border-radius:4px 4px 0 0;">
      </a>
    </td></tr>
    <tr><td style="padding:22px 12px 6px 12px;font-family:${FONT};color:${ink};">
      <div style="font-size:16px;line-height:1.5;font-weight:600;text-align:center;">${esc(draft.intro).replace(/\n/g, "<br>")}</div>
    </td></tr>
    <tr><td style="padding:14px 6px 4px 6px;">
      <div style="text-align:center;font-size:0;">${cards}</div>
    </td></tr>
    <tr><td align="center" style="padding:8px 12px 26px 12px;">
      <a href="${esc(pageUrl)}" style="display:inline-block;background:#eaaa00;color:#0d2c43;font-family:${FONT};font-size:15px;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:4px;">See the celebration &#8594;</a>
      <div style="font-family:${FONT};font-size:12px;color:${ink};opacity:0.8;margin-top:10px;">Watch everyone's ticket swing on the ${esc(theme.title)} page.</div>
    </td></tr>
  </table>
  <div style="font-family:${FONT};font-size:12px;color:#5b6b7a;margin-top:14px;">With love from your SkyShare HR team</div>
</td></tr>
</table>
</body></html>`;
}

export function buildBirthdayEmailText({ draft, pageUrl }: { draft: MonthlyDraft; pageUrl: string }): string {
  const lines = draft.people.map((p) => {
    const dept = primaryDepartment(p.department);
    return `${draft.monthName.slice(0, 3)} ${p.day} - ${p.name}${dept ? ` (${dept})` : ""}`;
  });
  return `${draft.intro}\n\n${lines.join("\n")}\n\nSee the celebration: ${pageUrl}\n\nWith love from your SkyShare HR team`;
}
