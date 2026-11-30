import { NextResponse } from "next/server";
import { StoreError } from "@/lib/party-store/server";
import { readJson, storeAdminRoute } from "@/lib/party-store/http";
import {
  addPrize,
  getRaffle,
  importFromSheet,
  previewSheetImport,
  removePrize,
  setHandedOut,
  setWinner,
  undoLast,
  updatePrize
} from "@/lib/party-store/raffle";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET - the raffle (prizes, who won, the employee list for the winner picker).
 * GET ?preview=sheet - what bringing in the planning sheet would change. Writes nothing.
 */
export async function GET(request: Request, ctx: Ctx) {
  return storeAdminRoute("load raffle", async () => {
    const { id } = await ctx.params;
    if (new URL(request.url).searchParams.get("preview") === "sheet") return NextResponse.json(await previewSheetImport(id));
    return NextResponse.json(await getRaffle(id));
  });
}

const prizeIdOf = (body: Record<string, unknown>) => {
  const prizeId = typeof body.prizeId === "string" ? body.prizeId : "";
  if (!prizeId) throw new StoreError("Which prize?");
  return prizeId;
};

/**
 * POST { action, ... } - every change. Each returns the whole raffle again, plus
 * `result` where there is one. Every change saves an undo first.
 *   preview                                     - the sheet preview (writes nothing)
 *   import                                      - bring in the planning sheet
 *   add { name, cost?, notes?, received? }
 *   update { prizeId, name?, cost?, notes?, received? }
 *   remove { prizeId }
 *   winner { prizeId, newHireId? | name? | clear: true }
 *   handedOut { prizeId, handedOut }
 *   undo
 */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("change raffle", async () => {
    const { id } = await ctx.params;
    const body = await readJson(request);
    let result: unknown = null;
    switch (body.action) {
      case "preview":
        return NextResponse.json(await previewSheetImport(id));
      case "import":
        result = await importFromSheet(id);
        break;
      case "add":
        await addPrize(id, body);
        break;
      case "update":
        await updatePrize(id, prizeIdOf(body), {
          name: body.name,
          cost: body.cost,
          notes: body.notes,
          received: body.received
        });
        break;
      case "remove":
        await removePrize(id, prizeIdOf(body));
        break;
      case "winner":
        await setWinner(id, prizeIdOf(body), { newHireId: body.newHireId, name: body.name, clear: body.clear });
        break;
      case "handedOut":
        await setHandedOut(id, prizeIdOf(body), body.handedOut === true);
        break;
      case "undo":
        result = await undoLast(id);
        break;
      default:
        throw new StoreError("That raffle action is not known.");
    }
    return NextResponse.json({ ...(await getRaffle(id)), result });
  });
}
