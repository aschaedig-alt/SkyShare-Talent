import { NextResponse } from "next/server";
import { getReceiptPreview, sendReceipt } from "@/lib/party-store/receipt-email";
import { actorOf, readJson, storeAdminRoute } from "@/lib/party-store/http";
import { StoreError } from "@/lib/party-store/server";

// POST SENDS EMAIL to a real employee (in production). Only ever called from the
// Receipt dialog after a person has read the preview and pressed Send. Nothing
// schedules it. GET only builds the preview.

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ orderId: string }> };

/** GET - the receipt as it would be sent, who to, and where the send guard puts it. */
export async function GET(_request: Request, ctx: Ctx) {
  return storeAdminRoute("receipt preview", async () => {
    const { orderId } = await ctx.params;
    return NextResponse.json(await getReceiptPreview(orderId));
  });
}

/** POST { confirmed: true, note? } - send it. */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("send receipt", async (user) => {
    const { orderId } = await ctx.params;
    const body = await readJson(request);
    // The dialog sends this; a stray or replayed call without it does nothing.
    if (body.confirmed !== true) throw new StoreError("Confirm the send first.");
    const result = await sendReceipt({
      orderId,
      note: typeof body.note === "string" ? body.note : null,
      actor: actorOf(user)
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  });
}
