"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { R } from "@/components/reports/report-ui";
import { formatCents, type StoreSummary } from "@/lib/party-store/shared";
import { FrontDesk } from "@/components/party-store/FrontDesk";

// The party store, one page. Since Nov 30 2026 it is the front desk
// (components/party-store/FrontDesk.tsx): Check-in desk and Holiday shop for the
// party, then Completed orders, Items, Balance sheet and Settings behind "Manage
// store". Several people can run it at once, so it re-reads the store every 10
// seconds and after every action — the server is the only place a balance is decided.

export type StoreCall = (
  url: string,
  body?: unknown,
  method?: string
) => Promise<{ ok: boolean; message?: string; data?: Record<string, unknown> }>;

/**
 * embedded: shown in its event's Party store tab (Nov 25 2026) - the event page
 * already has the back link and the page heading, so this drops both.
 */
export function PartyStoreWorkspace({ initial, embedded = false }: { initial: StoreSummary; embedded?: boolean }) {
  const [summary, setSummary] = useState(initial);
  const storeId = initial.store.id;

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/events/store/${storeId}`, { cache: "no-store" });
    if (res.ok) setSummary((await res.json()) as StoreSummary);
  }, [storeId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const call: StoreCall = useCallback(
    async (url, body, method = "POST") => {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      await refresh();
      return { ok: res.ok, message: typeof data.message === "string" ? data.message : undefined, data };
    },
    [refresh]
  );

  return (
    <div className={embedded ? "space-y-4" : R.page}>
      {embedded ? null : (
        <Link href="/events/store" className="inline-flex text-sm font-semibold text-brand-grey hover:text-brand-lea dark:text-slate-400">
          ← Party stores
        </Link>
      )}

      <section className={R.pageHeader}>
        <div className="min-w-0">
          <p className={R.eyebrowPlain}>{summary.store.eventName ?? "Party store"}</p>
          {embedded ? <h2 className={R.pageTitle}>{summary.store.name}</h2> : <h1 className={R.pageTitle}>{summary.store.name}</h1>}
          <p className={R.pageLede}>
            {formatCents(summary.store.startingCreditCents)} credit each ·{" "}
            {summary.store.registerOpen ? "register open" : "register closed"} ·{" "}
            {summary.store.preordersOpen ? "pre-orders open" : "pre-orders closed"}
          </p>
        </div>
      </section>

      {/* The front desk (Nov 30 2026): check-in desk and Holiday shop for the party, the rest behind Manage store. */}
      <FrontDesk summary={summary} call={call} refresh={refresh} />
    </div>
  );
}
