import { NextResponse } from "next/server";
import { addDoorGuest, StoreError } from "@/lib/party-store/server";
import { actorOf, readJson, storeAdminRoute } from "@/lib/party-store/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST { newHireId, guestName } — a guest they brought who was not on the RSVP. Saved to the party's guest list. */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("add guest", async (user) => {
    const { id } = await ctx.params;
    const body = await readJson(request);
    const newHireId = typeof body.newHireId === "string" ? body.newHireId : "";
    if (!newHireId) throw new StoreError("Pick who brought them.");
    await addDoorGuest(id, newHireId, typeof body.guestName === "string" ? body.guestName : "", actorOf(user));
    return NextResponse.json({ ok: true });
  });
}
