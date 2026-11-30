import { NextResponse } from "next/server";
import { photoAdminRoute } from "@/lib/party-photos/http";
import { PhotoError, eventName, getStations } from "@/lib/party-photos/server";
import { stationQrPng, tableTentPdf } from "@/lib/party-photos/exports";

// ADMIN - printables. ?station=<slug> one table's QR as a PNG (&inline=1 to show
// it on the page rather than download it); ?kind=tents one PDF, a fold-in-half
// table tent card per table with its name and "Scan to share your party photos".
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function file(bytes: Uint8Array, type: string, filename: string, inline = false) {
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": "private, no-store"
    }
  });
}

export async function GET(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return photoAdminRoute("qr", id, async ({ eventId }) => {
    const url = new URL(request.url);
    const stations = await getStations(eventId, { seed: true });
    if (url.searchParams.get("kind") === "tents") {
      if (stations.length === 0) throw new PhotoError("Add a table first.");
      return file(await tableTentPdf(stations, await eventName(eventId)), "application/pdf", "party-photos-table-cards.pdf");
    }
    const station = stations.find((s) => s.slug === url.searchParams.get("station"));
    if (!station) throw new PhotoError("That table is not in the list any more.", 404);
    const inline = url.searchParams.get("inline") === "1";
    return file(new Uint8Array(await stationQrPng(station, inline ? 400 : 1024)), "image/png", `party-photos-${station.slug}.png`, inline);
  });
}
