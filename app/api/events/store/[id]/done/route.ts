import { NextResponse } from "next/server";
import { setDone, StoreError } from "@/lib/party-store/server";
import { readJson, storeAdminRoute } from "@/lib/party-store/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST { newHireId, done } — finished shopping ("Done, nothing to buy"), which takes
 * them off the Holiday shop list, or back to shopping ("Shop again"). A charge sets
 * it on its own. They stay checked in either way.
 */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("finish shopping", async () => {
    const { id } = await ctx.params;
    const body = await readJson(request);
    const newHireId = typeof body.newHireId === "string" ? body.newHireId : "";
    if (!newHireId) throw new StoreError("Pick who this is.");
    await setDone(id, newHireId, body.done !== false);
    return NextResponse.json({ ok: true });
  });
}
