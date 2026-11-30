import { NextResponse } from "next/server";
import { photoAdminRoute } from "@/lib/party-photos/http";
import { photosSummary } from "@/lib/party-photos/server";

// ADMIN - party photos for this store's event: the stations (with their QR URLs)
// and every photo record. The first call for an event creates its seven
// continent stations (lib/party-photos/server.ts getStations).
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return photoAdminRoute("summary", id, async ({ eventId }) => NextResponse.json(await photosSummary(eventId)));
}
