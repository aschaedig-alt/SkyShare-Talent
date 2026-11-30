import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiPermission } from "@/lib/auth/route-auth";
import { StoreError } from "@/lib/party-store/server";
import { storeAdminRoute, storeErrorResponse } from "@/lib/party-store/http";
import { itemStoreId, readItemImage, removeItemImage, saveItemImage } from "@/lib/party-store/item-image";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ itemId: string }> };

/**
 * POST multipart "file" - the item's picture, already cropped square in the
 * browser. Any image type is accepted and re-encoded as a JPEG on the way in.
 */
export async function POST(request: Request, ctx: Ctx) {
  return storeAdminRoute("save item picture", async () => {
    const { itemId } = await ctx.params;
    let file: FormDataEntryValue | null = null;
    try {
      file = (await request.formData()).get("file");
    } catch {
      throw new StoreError("The picture did not arrive. Try again.");
    }
    if (!file || typeof file === "string") throw new StoreError("The picture did not arrive. Try again.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const saved = await saveItemImage(itemId, bytes, file.type || null);
    return NextResponse.json({ ok: true, ...saved });
  });
}

/** DELETE - take the picture off the item. */
export async function DELETE(_request: Request, ctx: Ctx) {
  return storeAdminRoute("remove item picture", async () => {
    const { itemId } = await ctx.params;
    await removeItemImage(itemId);
    return NextResponse.json({ ok: true });
  });
}

/**
 * GET - the picture. Two ways in:
 *  - ?t=<linkToken>: the no-login personal pre-order page (/store/<token>). The
 *    token must belong to an account in the SAME store as the item, so a link
 *    reaches that one store's pictures and nothing else.
 *  - otherwise: a signed-in user who can see Events.
 */
export async function GET(request: Request, ctx: Ctx) {
  const { itemId } = await ctx.params;
  const token = new URL(request.url).searchParams.get("t");
  try {
    if (token) {
      const byToken = rateLimit(`party-store-img:${token}`, 600, 60_000);
      const byIp = rateLimit(`party-store-img-ip:${clientIp(request)}`, 1200, 60_000);
      if (!byToken.ok || !byIp.ok) {
        return NextResponse.json({ message: "Too many tries. Wait a minute and try again." }, { status: 429 });
      }
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return notFound();
      const [account, storeId] = await Promise.all([
        prisma.partyStoreAccount.findUnique({ where: { linkToken: token }, select: { storeId: true } }),
        itemStoreId(itemId)
      ]);
      if (!account || !storeId || account.storeId !== storeId) return notFound();
    } else {
      const auth = await requireApiPermission("events:read");
      if (!auth.ok) return (auth as { ok: false; response: Response }).response;
    }

    const image = await readItemImage(itemId);
    if (!image) return notFound();
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        "Content-Type": image.contentType,
        "Content-Length": String(image.bytes.byteLength),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    return storeErrorResponse("read item picture", error);
  }
}

function notFound() {
  return NextResponse.json({ message: "No picture." }, { status: 404 });
}
