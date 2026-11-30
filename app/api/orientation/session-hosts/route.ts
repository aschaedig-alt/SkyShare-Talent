import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/route-auth";
import {
  getSessionHosts,
  getStandingHosts,
  resetSessionHosts,
  saveSessionHosts,
  saveStandingHosts
} from "@/lib/orientation/session-hosts";

export const dynamic = "force-dynamic";

// Orientation session hosts (lib/orientation/session-hosts.ts). Same gate as the
// rest of the orientation routes. Saving a host list emails nobody - putting a host
// on the Google invite is a separate, confirmed action on the calendar route.

/** GET ?sessionId=… → that session's hosts plus the standing list. */
export async function GET(request: Request) {
  const auth = await requireApiPermission("candidates:write");
  if (!auth.ok) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const sessionId = new URL(request.url).searchParams.get("sessionId")?.trim() ?? "";
  const [standing, session] = await Promise.all([
    getStandingHosts(),
    sessionId ? getSessionHosts(sessionId) : Promise.resolve(null)
  ]);
  return NextResponse.json({ standing: standing.hosts, session });
}

/**
 * POST one of:
 *   { sessionId, hosts: [{ name, email }] }  this session's list
 *   { sessionId, reset: true }               back to following the standing list
 *   { standing: [{ name, email }] }          the standing list
 */
export async function POST(request: Request) {
  const auth = await requireApiPermission("candidates:write");
  if (!auth.ok) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    sessionId?: unknown;
    hosts?: unknown;
    reset?: unknown;
    standing?: unknown;
  } | null;
  if (!body) return NextResponse.json({ message: "Expected a JSON body." }, { status: 400 });

  try {
    if (Array.isArray(body.standing)) {
      return NextResponse.json({ ok: true, standing: await saveStandingHosts(body.standing) });
    }
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return NextResponse.json({ message: "sessionId is required." }, { status: 400 });
    if (body.reset === true) {
      return NextResponse.json({ ok: true, hosts: await resetSessionHosts(sessionId), followsStanding: true });
    }
    if (!Array.isArray(body.hosts)) return NextResponse.json({ message: "hosts must be a list." }, { status: 400 });
    return NextResponse.json({ ok: true, hosts: await saveSessionHosts(sessionId, body.hosts), followsStanding: false });
  } catch (error) {
    console.error("Save orientation hosts error:", error);
    return NextResponse.json({ message: "Unable to save the hosts." }, { status: 500 });
  }
}
