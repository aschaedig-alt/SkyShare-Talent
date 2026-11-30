import "server-only";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiPermission, type ApiRouteUser } from "@/lib/auth/route-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { PhotoError } from "@/lib/party-photos/server";

/**
 * Burst protection for the public upload endpoints. A whole party shares the
 * venue's one public IP and a whole table shares one token, so both ceilings are
 * set far above what phones do (a 40-photo pick is ~80 requests) and exist only
 * to stop a runaway script. Per warm instance, best-effort.
 */
export function checkPhotoRate(request: Request, token: string): NextResponse | null {
  const ip = rateLimit(`party-photos:ip:${clientIp(request)}`, 3000, 60_000);
  const station = rateLimit(`party-photos:token:${token.slice(0, 24)}`, 2000, 60_000);
  const blocked = !ip.ok ? ip : !station.ok ? station : null;
  if (!blocked) return null;
  return NextResponse.json(
    { message: "Lots of photos arriving at once. Trying again in a moment." },
    { status: 429, headers: { "Retry-After": String(blocked.retryAfterSeconds || 5) } }
  );
}

export function photoErrorResponse(label: string, error: unknown) {
  if (error instanceof PhotoError) {
    return NextResponse.json({ message: error.message }, { status: error.status });
  }
  console.error(`Party photos: ${label}:`, error);
  return NextResponse.json({ message: "Something went wrong. Try again." }, { status: 500 });
}

/**
 * Every HR photo route (copied from storeAdminRoute in lib/party-store/http.ts):
 * events:write - the same people who run the party store - then the store's event,
 * which is what the photos belong to.
 */
export async function photoAdminRoute(
  label: string,
  storeId: string,
  handler: (ctx: { user: ApiRouteUser; eventId: string }) => Promise<Response>
): Promise<Response> {
  const auth = await requireApiPermission("events:write");
  if (!auth.ok) return (auth as { ok: false; response: Response }).response;
  try {
    const store = await prisma.partyStore.findUnique({ where: { id: storeId }, select: { eventId: true } });
    if (!store) throw new PhotoError("That store no longer exists.", 404);
    if (!store.eventId) throw new PhotoError("This store is not linked to an event, so it has no party photos.", 409);
    return await handler({ user: auth.user, eventId: store.eventId });
  } catch (error) {
    return photoErrorResponse(label, error);
  }
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    throw new PhotoError("That request was not readable.");
  }
}
