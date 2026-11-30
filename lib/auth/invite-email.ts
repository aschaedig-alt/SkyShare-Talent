import { MODULE_LABELS, TOGGLEABLE_MODULES } from "@/lib/auth/scoping-options";
import type { UserModuleOverrides } from "@/lib/auth/user-module-access";

// "Email invite" on Settings > Team members > Waiting for first sign-in (Aimee,
// Nov 30 2026): a short note telling somebody what Journey is and how to get in.
//
// SENT FROM THE ADMIN'S OWN GMAIL, cc hro@. Aimee asked for it to come from
// aschaedig@ with hro@ copied. Front cannot do that: the app's Front token sees
// only the shared channels (hr@, recruiting@, hrotasks@, pilotapp@), not anyone's
// personal mailbox. Sending through the Gmail API would mean adding a gmail.send
// scope to everybody's Google sign-in, which is a security change nobody asked for.
// So the button opens a Gmail compose window in the clicker's own account, already
// written: they read it, change anything, and press Send. That keeps the
// editable-body rule for template email, puts the message in their Sent folder,
// and carries their own signature.
//
// Pure functions, safe in the browser: the workspace builds the link on click.

export const INVITE_EMAIL_CC = "hro@skyshare.com";

/** The areas the invite opens, in plain words, or null when they follow their role. */
function areaSentence(overrides: UserModuleOverrides | null): string | null {
  if (!overrides) return null;
  const on = TOGGLEABLE_MODULES.filter((m) => overrides[m] && overrides[m]!.accessLevel !== "HIDDEN").map((m) =>
    // Drop the parenthetical detail ("People (new hires, ...)") - fine on the admin
    // screen, clumsy in an email.
    MODULE_LABELS[m].replace(/\s*\(.*\)$/, "")
  );
  if (!on.length) return null;
  if (on.length === 1) return `You'll see ${on[0]}.`;
  return `You'll see ${on.slice(0, -1).join(", ")} and ${on[on.length - 1]}.`;
}

export function buildInviteEmail(params: {
  name: string | null;
  email: string;
  moduleOverrides: UserModuleOverrides | null;
  signInUrl: string;
  senderFirstName: string | null;
}): { subject: string; body: string } {
  const first = params.name?.trim().split(/\s+/)[0] ?? null;
  const areas = areaSentence(params.moduleOverrides);
  const lines = [
    `Hi${first ? ` ${first}` : ""},`,
    "",
    "You've been given access to SkyShare Journey, the app HR uses for recruiting, onboarding, orientation and company events.",
    "",
    `To get in, open the link below and sign in with your SkyShare Google account (${params.email}). There's no password to set up.`,
    "",
    params.signInUrl,
    "",
    ...(areas ? [areas, ""] : []),
    "Questions? Just reply to this email.",
    params.senderFirstName ? `- ${params.senderFirstName}` : ""
  ];
  return { subject: "Your access to SkyShare Journey", body: lines.join("\n").trimEnd() };
}

/**
 * A Gmail compose link. authuser picks which signed-in Google account the window
 * opens in, so it is written FROM the admin who clicked even when their browser is
 * signed in to several.
 */
export function gmailComposeUrl(params: { from: string | null; to: string; cc: string; subject: string; body: string }): string {
  const q = new URLSearchParams({ view: "cm", fs: "1", to: params.to, cc: params.cc, su: params.subject, body: params.body });
  if (params.from) q.set("authuser", params.from);
  return `https://mail.google.com/mail/?${q.toString()}`;
}
