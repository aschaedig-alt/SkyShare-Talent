import { NextResponse } from "next/server";
import { addCredit, StoreError } from "@/lib/party-store/server";
import { actorOf, readJson, storeAdminRoute } from "@/lib/party-store/http";
import { parseDollarsToCents } from "@/lib/party-store/shared";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST { newHireId, amount, reason } — add credit at the party for a game or prize
 * won (his ask, Nov 30 2026). Kept as a receipt; Refund on it takes it back.
 */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("add credit", async (user) => {
    const { id } = await ctx.params;
    const body = await readJson(request);
    const newHireId = typeof body.newHireId === "string" ? body.newHireId : "";
    if (!newHireId) throw new StoreError("Pick who won it.");
    const result = await addCredit({ storeId: id, newHireId, cents: parseDollarsToCents(body.amount) ?? Number.NaN, reason: body.reason, createdBy: actorOf(user) });
    return NextResponse.json({ ok: true, ...result });
  });
}
