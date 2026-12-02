import { THEMES, primaryDepartment } from "@/lib/celebrations/birthday-design";
import { TICKET_GIF, themeSolid } from "@/lib/celebrations/ticket-gif";
import type { MonthlyDraft } from "@/lib/celebrations/monthly-email";

// THE EMAIL ITSELF (Option C, his pick Dec 1 2026): the animated banner, then
// everyone as their own SWINGING ticket, then a button to the live page.
//
// Gmail does not run CSS animation but does play GIFs, so since Dec 2 2026 ("is
// there no way to have animation on the actual email names itself?" -> "Yes,
// build it") each ticket is an animated GIF (lib/celebrations/ticket-gif.tsx),
// served by /api/celebrate/ticket. What that costs, and how it is covered:
//   - Images turned off: each ticket's alt text still says who, when and which
//     department, and the plain-text part of the email lists everyone.
//   - Outlook on a Windows desktop shows a GIF's first frame: a still ticket.
//   - About 100 KB per person, so a 20-birthday month is ~2 MB of pictures.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONT = "Inter, 'Segoe UI', Helvetica, Arial, sans-serif";
const WIDTH = 600;

function ticket(p: MonthlyDraft["people"][number], d: MonthlyDraft, src: string, pageUrl: string, ink: string): string {
  const dept = primaryDepartment(p.department);
  const alt = `${p.name}, ${d.monthName} ${p.day}${dept ? `, ${dept}` : ""}`;
  return `<a href="${esc(pageUrl)}" style="display:block;text-decoration:none;"><img src="${esc(src)}" width="${TICKET_GIF.width}" height="${TICKET_GIF.height}" alt="${esc(alt)}" style="display:block;width:${TICKET_GIF.width}px;max-width:100%;height:auto;border:0;font-family:${FONT};font-size:14px;font-weight:700;color:${ink};"></a>`;
}

export function buildBirthdayEmailHtml({
  draft,
  pageUrl,
  bannerUrl,
  ticketUrl
}: {
  draft: MonthlyDraft;
  pageUrl: string;
  bannerUrl: string;
  /** Where person i's swinging ticket GIF is served. */
  ticketUrl: (i: number) => string;
}): string {
  const theme = THEMES[draft.month];
  // The ticket GIFs are drawn on this exact colour, so they sit on it seamlessly.
  const bg = themeSolid(draft.month);
  const ink = theme.ink;
  // Two tickets side by side on a desktop; on a phone the blocks wrap to one per
  // row instead of making the reader scroll sideways (inline-block, not a table row).
  const cards = draft.people
    .map((p, i) => `<div style="display:inline-block;vertical-align:top;width:${TICKET_GIF.width}px;max-width:100%;margin:0 2px 6px 2px;">${ticket(p, draft, ticketUrl(i), pageUrl, ink)}</div>`)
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
</td></tr>
</table>
</body></html>`;
}

export function buildBirthdayEmailText({ draft, pageUrl }: { draft: MonthlyDraft; pageUrl: string }): string {
  const lines = draft.people.map((p) => {
    const dept = primaryDepartment(p.department);
    return `${draft.monthName.slice(0, 3)} ${p.day} - ${p.name}${dept ? ` (${dept})` : ""}`;
  });
  return `${draft.intro}\n\n${lines.join("\n")}\n\nSee the celebration: ${pageUrl}`;
}
