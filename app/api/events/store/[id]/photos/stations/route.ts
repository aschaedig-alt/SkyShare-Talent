import { NextResponse } from "next/server";
import { photoAdminRoute, readJsonBody } from "@/lib/party-photos/http";
import { changeStations, photosSummary, type StationAction } from "@/lib/party-photos/server";

// ADMIN - change the tables: { action: "add", name } | { action: "rename", slug, name }
// | { action: "remove", slug } | { action: "regenerate", slug }. Answers with the
// whole refreshed summary. Removing a table retires its QR code; its photos stay.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return photoAdminRoute("stations", id, async ({ eventId }) => {
    const body = await readJsonBody(request);
    await changeStations(eventId, body as unknown as StationAction);
    return NextResponse.json(await photosSummary(eventId));
  });
}
