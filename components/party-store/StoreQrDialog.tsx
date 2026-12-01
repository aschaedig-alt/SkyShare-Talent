"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Smartphone } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { R } from "@/components/reports/report-ui";

// SHOP ON YOUR OWN PHONE (his ask, Dec 1 2026: "keep the line moving"). Shown right
// after someone is checked in, and from the Shop QR button on anyone checked in. The
// QR is that person's own store link (/store/<token>, no login): at the party it
// takes an order they pick up at the store table. Several people checked in
// together are shown one after another ("Next: Adam").
//
// Only shown for people the team has checked in, in person - whoever scans it can
// spend that credit, and the items are handed over at the table to the named person.

type Person = { id: string; name: string };

export function StoreQrDialog({
  storeId,
  people,
  onClose,
  onShopHere
}: {
  storeId: string;
  /** One person, or a group checked in together, shown in turn. */
  people: Person[];
  onClose: () => void;
  /** "Shop here instead": they would rather order at the table. */
  onShopHere: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const person = people[index] ?? null;
  // Keyed on the id: the store re-reads every 10 seconds, which hands this a new array.
  const personId = person?.id ?? null;

  useEffect(() => {
    if (!personId) return;
    let live = true;
    setQr(null);
    setError(null);
    (async () => {
      const res = await fetch(`/api/events/store/${storeId}/links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newHireId: personId })
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok || !data.url) throw new Error(data.message ?? "Could not make their link.");
      const img = await QRCode.toDataURL(data.url, { width: 560, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0d2c43", light: "#ffffff" } });
      if (live) setQr(img);
    })().catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Could not make their QR."));
    return () => {
      live = false;
    };
  }, [personId, storeId]);

  if (!person) return null;
  const first = person.name.split(/\s+/)[0] ?? person.name;
  const next = people[index + 1] ?? null;

  return (
    <Modal open onClose={onClose} maxWidth="max-w-md" title={`Shopping QR for ${person.name}`}>
      <div className="p-5 text-center">
        <p className={R.eyebrowPlain}>{people.length > 1 ? `${index + 1} of ${people.length}` : "Shop on your phone"}</p>
        <h2 className="mt-1 text-2xl font-semibold text-brand-lea dark:text-slate-100">{person.name}</h2>
        <p className="mt-1 text-sm text-brand-grey dark:text-slate-400">Point your phone camera at the code, pick your items, then collect them at the store table.</p>
        <div className="mx-auto mt-4 flex aspect-square w-full max-w-[280px] items-center justify-center rounded border border-brand-lea/10 bg-white p-2 dark:border-white/10">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- a generated data: URL
            <img src={qr} alt={`QR code that opens ${first}'s store page`} className="h-full w-full" />
          ) : error ? (
            <p className="px-4 text-sm text-red-700">{error}</p>
          ) : (
            <Smartphone className="h-10 w-10 animate-pulse text-brand-eden" aria-label="Making the code" />
          )}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {next ? (
            <Button variant="gold" onClick={() => setIndex((i) => i + 1)}>
              Next: {next.name.split(/\s+/)[0]}
            </Button>
          ) : (
            <Button variant="gold" onClick={onClose}>
              Done
            </Button>
          )}
          <Button variant="secondary" onClick={() => onShopHere(person.id)}>
            {first} would rather shop here
          </Button>
        </div>
      </div>
    </Modal>
  );
}
