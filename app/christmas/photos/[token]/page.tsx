import type { Metadata } from "next";
import { eventName, findStationByToken } from "@/lib/party-photos/server";
import { execHuntLogo } from "@/lib/exec-hunt/branding";
import { FESTIVE } from "@/components/exec-hunt/FestiveShell";
import { PhotoShell } from "@/components/party-photos/PhotoShell";
import { PhotoUploader } from "@/components/party-photos/PhotoUploader";

// PUBLIC - the page each table's printed QR code opens (his ask, Nov 30 2026).
// Outside the auth wall by design: middleware.ts lists neither /christmas nor
// /api/christmas. The token in the path is the station's random token, so the
// page for a continent cannot be guessed from its name.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Share your photos - SkyShare",
  robots: { index: false, follow: false }
};

export default async function PartyPhotosPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [found, logo] = await Promise.all([findStationByToken(decodeURIComponent(token)), execHuntLogo()]);

  if (!found) {
    return (
      <PhotoShell logoDataUrl={logo} title="Share your photos">
        <section className={`${FESTIVE.card} text-center`}>
          <p className="text-3xl" aria-hidden>
            🤔
          </p>
          <p className="mt-2 text-lg font-bold">Hmm, we don&apos;t recognise that code.</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Try scanning the QR code on your table again, or ask anyone at the front desk.
          </p>
        </section>
      </PhotoShell>
    );
  }

  const name = await eventName(found.eventId);
  return (
    <PhotoShell logoDataUrl={logo} title={`Share your photos · ${found.station.name}`} subtitle={name ?? "SkyShare Christmas Party"}>
      <PhotoUploader token={found.station.token} stationName={found.station.name} />
    </PhotoShell>
  );
}
