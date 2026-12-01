"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import { Download, FileText, ImagePlus, Lock, Mail, Minus, Plus, Settings, ShoppingBag, X } from "lucide-react";
import { Button } from "@/components/ui";
import { R } from "@/components/reports/report-ui";
import { LookAtelier, type AtelierOptions } from "@/components/party-store/checkin-looks/LookAtelier";
import type { ArrivalFilter, CheckInLookProps, LookFilter } from "@/components/party-store/checkin-looks/types";
import { BalanceSheetTab } from "@/components/party-store/BalanceSheetTab";
import { StoreSettingsTab } from "@/components/party-store/StoreSettingsTab";
import { ItemPictureEditor, removeItemPicture, uploadItemPicture } from "@/components/party-store/ItemPictureEditor";
import { ReceiptEmailDialog } from "@/components/party-store/ReceiptEmailDialog";
import { StoreQrDialog } from "@/components/party-store/StoreQrDialog";
import { StoreInvoiceScan } from "@/components/party-store/StoreInvoiceScan";
import { RaffleTab } from "@/components/party-store/RaffleTab";
import { PartyPhotosTab } from "@/components/party-store/PartyPhotosTab";
import { formatCents, type StoreItemView, type StoreOrderView, type StorePersonView, type StoreSummary } from "@/lib/party-store/shared";
import type { StoreCall } from "@/components/party-store/PartyStoreWorkspace";

// THE PARTY STORE FRONT DESK (Nov 30 2026) - the design he and Aimee agreed over
// a day of samples, wired to the real store (lib/party-store/server.ts):
//
//  - Two tabs for the party floor: Check-in desk, then Holiday shop. Checking
//    someone in jumps straight to the shop with them picked. "Manage store" (far
//    right) swaps in the admin side: Completed orders, Items, Balance sheet,
//    Settings - so nobody at the party lands in Items by accident.
//  - The check-in desk is look E (checkin-looks/LookAtelier) with his final options.
//  - The Holiday shop lists only people checked in whose shopping is not finished
//    (account.doneAt). A charge, or "Done, nothing to buy", finishes them.
//  - Items are pictures; - count + on each; a green dot = we have it, amber = we
//    will order it. Nothing is refused for stock: what is not in the box is
//    ordered for them (order line toOrder).
//  - "Hand the iPad to Avery" locks the screen to that one person until staff finish.
//  - After a charge: "Email <name> the receipt" (ReceiptEmailDialog, through Front
//    with the send guard). Nothing sends unless someone presses Send.
//  - "Add credit" at checkout for a game or prize won (his ask, Nov 30): stored as an
//    order of kind CREDIT with a negative total, so it shows on their receipts and
//    can be taken back with Remove credit.
//  - Manage store also holds the Raffle (prizes, who won what) and Photos (a QR per
//    continent table; guests upload with no login; HR sees and downloads them).
//  - Shop on their own phone (his ask, Dec 1 2026, to keep the line moving): checking
//    someone in shows their QR; Shop QR brings it back for anyone checked in. Their
//    phone order waits in "Ready to hand over" at the top of the Holiday shop until
//    the team presses Handed over. "Would rather shop here" goes to the table as before.
//  - No all-caps text anywhere (his rule for this page).

/** His pick, Nov 30: checkboxes, "Check-in complete", amount centred, navy first lines. */
const DESK_OPTIONS: AtelierOptions = {
  checkedInWord: "Check-in complete",
  openOrderWord: "Order in progress",
  rows: "hairline",
  icon: "box",
  header: true,
  credit: "center",
  firstLine: "navy"
};

type Station = "desk" | "shop" | "orders" | "items" | "raffle" | "photos" | "balances" | "settings";
type Cart = Record<string, number>;

const first = (name: string) => name.split(/\s+/)[0] ?? name;

function StockDot({ on }: { on: boolean }) {
  return (
    <span
      title={on ? "We have it" : "We will order it"}
      className={clsx("inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white dark:ring-brand-panel", on ? "bg-emerald-500" : "bg-amber-500")}
    />
  );
}

function Legend() {
  return (
    <p className={R.legend}>
      <span className="inline-flex items-center gap-1.5">
        <StockDot on /> We have it
      </span>
      <span className="inline-flex items-center gap-1.5">
        <StockDot on={false} /> We will order it
      </span>
    </p>
  );
}

function Picture({ item, className }: { item: StoreItemView; className?: string }) {
  return (
    <span className={clsx("relative flex items-center justify-center overflow-hidden bg-brand-cloudDancer/60 text-brand-eden dark:bg-white/5 dark:text-brand-edenOnDark", className)}>
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a stored, auth-checked upload
        <img src={item.imageUrl} alt="" className="h-full w-full bg-white object-contain" />
      ) : (
        <ShoppingBag className="h-10 w-10" strokeWidth={1.4} />
      )}
    </span>
  );
}

/** One item as a picture. Tap to add; once in the cart, - count + sit under it. */
function ItemTile({ item, qty, onChange, big = false }: { item: StoreItemView; qty: number; onChange: (next: number) => void; big?: boolean }) {
  return (
    <div
      className={clsx(
        "relative flex flex-col overflow-hidden rounded border bg-white transition dark:bg-brand-panel",
        qty ? "border-brand-lea ring-1 ring-brand-gold dark:border-brand-gold" : "border-brand-lea/10 hover:shadow-glow dark:border-white/10"
      )}
    >
      <button type="button" onClick={() => onChange(qty + 1)} className="flex flex-1 flex-col text-left" aria-label={`Add ${item.name}`}>
        <span className="relative block">
          <Picture item={item} className={big ? "h-40" : "h-28"} />
          <span className="absolute left-2 top-2">
            <StockDot on={item.haveIt} />
          </span>
          {qty ? (
            <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-gold px-1.5 text-xs font-bold text-brand-lea">{qty}</span>
          ) : null}
        </span>
        <span className="block px-3 pb-2 pt-2">
          <span className="block text-sm font-semibold text-brand-lea dark:text-slate-100">{item.name}</span>
          <span className="block text-xs text-brand-grey dark:text-slate-400">{formatCents(item.priceCents)}</span>
        </span>
      </button>
      {qty ? (
        <div className="flex items-center justify-between border-t border-brand-lea/10 px-2 py-1.5 dark:border-white/10">
          <button
            type="button"
            onClick={() => onChange(qty - 1)}
            aria-label={qty === 1 ? `Remove ${item.name}` : `One less ${item.name}`}
            className="flex h-8 w-8 items-center justify-center rounded border border-brand-lea/20 text-brand-lea transition hover:shadow-glow dark:border-white/10 dark:text-slate-100"
          >
            {qty === 1 ? <X className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
          </button>
          <span className="text-sm font-semibold tabular-nums text-brand-lea dark:text-slate-100">{qty}</span>
          <button
            type="button"
            onClick={() => onChange(Math.min(50, qty + 1))}
            aria-label={`One more ${item.name}`}
            className="flex h-8 w-8 items-center justify-center rounded bg-brand-lea text-white transition hover:bg-brand-eden hover:shadow-glow dark:bg-brand-eden"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Which of a cart line comes out of the box now and which is ordered - the same rule the server uses. */
function split(item: StoreItemView, qty: number) {
  const fromBox = item.tracked ? Math.max(0, Math.min(qty, item.onHand)) : item.inStock ? qty : 0;
  return { fromBox, toOrder: qty - fromBox };
}

function CartLines({ cart, items }: { cart: Cart; items: StoreItemView[] }) {
  const lines = Object.entries(cart).filter(([, q]) => q > 0);
  if (!lines.length) return <p className={R.footnote}>Tap an item to add it.</p>;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {lines.map(([id, q]) => {
        const item = items.find((i) => i.id === id);
        if (!item) return null;
        const { toOrder } = split(item, q);
        return (
          <li key={id} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 text-brand-lea dark:text-slate-100">
              <StockDot on={!toOrder} />
              <span className="truncate">
                {q} × {item.name}
                {toOrder && toOrder < q ? <span className={R.muted}> ({toOrder} to order)</span> : null}
              </span>
            </span>
            <span className="tabular-nums text-brand-grey dark:text-slate-400">{formatCents(item.priceCents * q)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Quick amounts for games and prizes; any other amount can be typed. */
const CREDIT_AMOUNTS = [5, 10, 20, 25];
const CREDIT_REASONS = ["Game winner", "Prize", "Raffle"];

/** "Add credit" at checkout: a game or prize won. Opens in place under the cart. */
function AddCredit({ name, onAdd }: { name: string; onAdd: (dollars: string, reason: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!open)
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-3.5 w-3.5" /> Add credit for a game or prize
      </Button>
    );
  return (
    <div className="rounded border border-brand-gold/50 bg-white p-3 dark:bg-brand-panel">
      <p className={R.listTitle}>Add credit for {first(name)}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CREDIT_AMOUNTS.map((n) => (
          <button key={n} type="button" onClick={() => setAmount(String(n))} className={clsx(R.segment, "border text-xs font-semibold", amount === String(n) ? R.segmentOn : clsx(R.segmentOff, "border-brand-lea/15 dark:border-white/10"))}>
            ${n}
          </button>
        ))}
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Other $" aria-label="Credit amount in dollars" className={clsx(R.input, "w-20")} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CREDIT_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} className={clsx(R.segment, "border text-xs font-semibold", reason === r ? R.segmentOn : clsx(R.segmentOff, "border-brand-lea/15 dark:border-white/10"))}>
            {r}
          </button>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What for, like Ring toss winner" aria-label="What the credit is for" className={clsx(R.input, "mt-2")} />
      {err ? <p className="mt-1 text-xs text-red-600 dark:text-red-400">{err}</p> : null}
      <div className="mt-2 flex gap-2">
        <Button
          size="sm"
          variant="gold"
          disabled={busy}
          onClick={async () => {
            if (!amount.trim()) return setErr("Pick or type an amount.");
            if (!reason.trim()) return setErr("Say what it is for.");
            setBusy(true);
            setErr(null);
            const ok = await onAdd(amount.trim(), reason.trim());
            setBusy(false);
            if (ok) {
              setOpen(false);
              setAmount("");
              setReason("");
            }
          }}
        >
          Add {amount.trim() ? `${amount.trim().replace(/^\$/, "")}` : "credit"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => (setOpen(false), setErr(null))}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function FrontDesk({ summary, call, refresh }: { summary: StoreSummary; call: StoreCall; refresh: () => Promise<void> }) {
  const storeId = summary.store.id;
  const items = useMemo(() => summary.items.filter((i) => i.active), [summary.items]);
  const people = useMemo(() => summary.people.filter((p) => p.current), [summary.people]);
  const byId = useMemo(() => new Map(summary.people.map((p) => [p.newHireId, p])), [summary.people]);

  const [station, setStation] = useState<Station>("desk");
  const [filter, setFilter] = useState<LookFilter>("CONFIRMED");
  const [arrival, setArrival] = useState<ArrivalFilter>("ALL");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shopperId, setShopperId] = useState<string | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [kiosk, setKiosk] = useState(false);
  const [handBack, setHandBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<{ id: string; name: string } | null>(null);
  const [emailOrderId, setEmailOrderId] = useState<string | null>(null);
  const [orderFor, setOrderFor] = useState<string | null>(null);
  /** Whose shopping QR is showing: one person, or a group checked in together. */
  const [qrFor, setQrFor] = useState<string[] | null>(null);

  const shopper = shopperId ? byId.get(shopperId) ?? null : null;
  const total = Object.entries(cart).reduce((s, [id, q]) => s + (items.find((i) => i.id === id)?.priceCents ?? 0) * q, 0);
  const count = Object.values(cart).reduce((s, q) => s + q, 0);
  const over = shopper ? total > shopper.balanceCents : false;
  const active = people.filter((p) => p.checkedInAt && !p.doneAt);
  const finished = people.filter((p) => p.checkedInAt && p.doneAt);
  const admin = station !== "desk" && station !== "shop";
  const t = summary.totals;

  // A shopper who was finished or undone elsewhere (another register) drops out here too.
  useEffect(() => {
    if (shopperId && !kiosk && (!shopper?.checkedInAt || shopper.doneAt)) {
      setShopperId(null);
      setCart({});
    }
  }, [shopperId, shopper, kiosk]);

  function say(text: string) {
    setNotice(text);
    setError(null);
  }

  async function post(url: string, body: unknown, failure: string) {
    const res = await call(url, body);
    if (!res.ok) {
      setError(res.message ?? failure);
      return null;
    }
    return res;
  }

  function startShopping(id: string) {
    setShopperId(id);
    setCart({});
    setError(null);
    setLastOrder(null);
    setStation("shop");
  }

  // ---------------------------------------------------------------- check-in desk
  const counts = useMemo(
    () => ({
      CONFIRMED: people.filter((p) => p.rsvp === "CONFIRMED").length,
      NO_RESPONSE: people.filter((p) => p.rsvp === "NO_RESPONSE").length,
      DECLINED: people.filter((p) => p.rsvp === "DECLINED").length,
      IN: people.filter((p) => p.checkedInAt).length,
      ALL: people.length
    }),
    [people]
  );
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle) return people.filter((p) => `${p.name} ${p.role ?? ""}`.toLowerCase().includes(needle));
    const group = filter === "ALL" || filter === "IN" ? people : people.filter((p) => p.rsvp === filter);
    return arrival === "ALL" ? group : group.filter((p) => Boolean(p.checkedInAt) === (arrival === "IN"));
  }, [people, query, filter, arrival]);
  const arrivalCounts = useMemo(() => {
    const group = filter === "ALL" || filter === "IN" ? people : people.filter((p) => p.rsvp === filter);
    const inside = group.filter((p) => p.checkedInAt).length;
    return { ALL: group.length, IN: inside, OUT: group.length - inside };
  }, [people, filter]);

  async function checkIn(id: string) {
    const name = byId.get(id)?.name ?? "They";
    if (await post(`/api/events/store/${storeId}/checkin`, { newHireId: id, checkedIn: true }, "Could not check them in.")) {
      say(`${name} checked in.`);
      setQrFor([id]);
    }
  }

  async function checkInSelected() {
    const ids = [...selected];
    setBusy(true);
    for (const id of ids) {
      const res = await call(`/api/events/store/${storeId}/checkin`, { newHireId: id, checkedIn: true });
      if (!res.ok) {
        setBusy(false);
        setError(res.message ?? `Could not check in ${byId.get(id)?.name ?? "everyone"}.`);
        return;
      }
    }
    setBusy(false);
    setSelected(new Set());
    say(`Checked in ${ids.map((i) => first(byId.get(i)?.name ?? "")).join(", ")}. They are all in the Holiday shop.`);
    if (ids.length) setQrFor(ids);
  }

  const lookProps: CheckInLookProps = {
    people: list.map((p) => ({
      id: p.newHireId,
      name: p.name,
      role: p.role ?? "",
      rsvp: p.rsvp,
      guests: p.guests,
      credit: p.balanceCents / 100,
      checkedIn: Boolean(p.checkedInAt),
      finished: Boolean(p.doneAt),
      hasOrders: summary.orders.some((o) => o.newHireId === p.newHireId && o.status !== "CANCELED" && o.kind !== "CREDIT")
    })),
    total: people.length,
    filter,
    setFilter,
    counts,
    arrival,
    setArrival,
    arrivalCounts,
    query,
    setQuery,
    selected,
    toggleSelected: (id) =>
      setSelected((cur) => {
        const next = new Set(cur);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    clearSelected: () => setSelected(new Set()),
    checkInSelected: () => void checkInSelected(),
    checkIn: (id) => void checkIn(id),
    undoCheckIn: (id) =>
      void (async () => {
        if (await post(`/api/events/store/${storeId}/checkin`, { newHireId: id, checkedIn: false }, "Could not undo that.")) {
          if (shopperId === id) {
            setShopperId(null);
            setCart({});
          }
          say(`Check-in undone for ${byId.get(id)?.name}.`);
        }
      })(),
    shopAgain: (id) =>
      void (async () => {
        if (await post(`/api/events/store/${storeId}/done`, { newHireId: id, done: false }, "Could not reopen their order.")) startShopping(id);
      })(),
    showQr: (id) => setQrFor([id]),
    whatTheyBought: (id) => {
      setOrderFor(id);
      setStation("orders");
    },
    addGuest: (id, name) =>
      void (async () => {
        if (await post(`/api/events/store/${storeId}/guest`, { newHireId: id, guestName: name }, "Could not add the guest.")) say(`Guest added for ${byId.get(id)?.name}.`);
      })()
  };

  // ---------------------------------------------------------------- shop
  function setQty(itemId: string, next: number) {
    setError(null);
    setCart((cur) => {
      const copy = { ...cur };
      if (next <= 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  }

  async function charge() {
    if (!shopper) return setError("Pick who is shopping first.");
    if (!count) return setError("Add an item first.");
    if (over) return setError(`That is ${formatCents(total - shopper.balanceCents)} more than ${first(shopper.name)}'s credit. Take something out.`);
    setBusy(true);
    const res = await call(`/api/events/store/${storeId}/orders`, {
      newHireId: shopper.newHireId,
      kind: "SALE",
      lines: Object.entries(cart).map(([itemId, quantity]) => ({ itemId, quantity }))
    });
    setBusy(false);
    if (!res.ok) return setError(res.message ?? "Could not charge that.");
    const left = typeof res.data?.balanceCents === "number" ? res.data.balanceCents : null;
    const orderId = typeof res.data?.orderId === "string" ? res.data.orderId : null;
    say(`Charged ${formatCents(total)} to ${shopper.name}.${left !== null ? ` ${formatCents(left)} left.` : ""}`);
    if (orderId) setLastOrder({ id: orderId, name: shopper.name });
    setCart({});
    setShopperId(null);
    setKiosk(false);
    setHandBack(false);
  }

  async function nothingToBuy() {
    if (!shopper) return;
    if (await post(`/api/events/store/${storeId}/done`, { newHireId: shopper.newHireId, done: true }, "Could not finish them.")) {
      say(`${shopper.name} is finished, nothing bought.`);
      setShopperId(null);
      setCart({});
    }
  }

  async function addCredit(dollars: string, reason: string) {
    if (!shopper) return false;
    const res = await call(`/api/events/store/${storeId}/credit`, { newHireId: shopper.newHireId, amount: dollars, reason });
    if (!res.ok) {
      setError(res.message ?? "Could not add the credit.");
      return false;
    }
    const left = typeof res.data?.balanceCents === "number" ? res.data.balanceCents : null;
    say(`Added credit for ${shopper.name} (${reason}).${left !== null ? ` ${formatCents(left)} to spend now.` : ""}`);
    return true;
  }

  // ---------------------------------------------------------------- the iPad, handed over
  if (kiosk && shopper) {
    return (
      <div className="space-y-4">
        <section className="rounded bg-brand-lea p-4 text-white dark:ring-1 dark:ring-brand-gold/25">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={R.eyebrowPlain}>Shopping as</p>
              <p className="text-2xl font-semibold">{shopper.name}</p>
              <p className="mt-1 text-xs text-white/70">
                {formatCents(shopper.balanceCents)} to spend · {formatCents(Math.max(0, shopper.balanceCents - total))} left after this cart
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-white/70">
                <Lock className="h-3.5 w-3.5" /> Locked to {first(shopper.name)}
              </span>
              <Button variant="gold" onClick={() => setHandBack(true)}>
                I&apos;m done · {count} {count === 1 ? "item" : "items"}
              </Button>
            </div>
          </div>
        </section>

        {handBack ? (
          <section className={R.panel}>
            <p className={R.eyebrowPlain}>Hand the iPad back</p>
            <h2 className={R.title}>{first(shopper.name)}&apos;s order</h2>
            <p className={R.lede}>A team member finishes it from here.</p>
            <div className="mt-3 max-w-md">
              <CartLines cart={cart} items={items} />
              <p className="mt-2 border-t border-brand-lea/10 pt-2 text-sm dark:border-white/10">
                <span className={R.strong}>Total {formatCents(total)}</span>
                <span className={R.muted}> · {formatCents(shopper.balanceCents - total)} left after</span>
              </p>
              {error ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="gold" onClick={() => void charge()} disabled={busy}>
                  Charge {formatCents(total)} to credit
                </Button>
                <Button variant="secondary" onClick={() => setHandBack(false)}>
                  Back to shopping
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setKiosk(false);
                    setHandBack(false);
                  }}
                >
                  Keep the cart, unlock
                </Button>
              </div>
            </div>
          </section>
        ) : (
          <section className={R.panel}>
            <div className={R.header}>
              <h2 className={R.title}>Pick what you&apos;d like</h2>
              <Legend />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item) => (
                <ItemTile key={item.id} item={item} qty={cart[item.id] ?? 0} onChange={(n) => setQty(item.id, n)} big />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  /** Phone orders waiting at the store table, oldest first. */
  const pickups = summary.orders.filter((o) => o.status === "PICKUP").sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  async function handOver(o: StoreOrderView) {
    setBusy(true);
    const res = await call(`/api/events/store/orders/${o.id}`, { action: "handover" }, "PATCH");
    setBusy(false);
    if (!res.ok) return setError(res.message ?? "That did not save.");
    say(`${o.personName}'s order handed over.`);
    setLastOrder({ id: o.id, name: o.personName });
  }

  async function cancelPickup(o: StoreOrderView) {
    if (!window.confirm(`Cancel ${o.personName}'s phone order and give back ${formatCents(o.totalCents)}?`)) return;
    const res = await call(`/api/events/store/orders/${o.id}`, { action: "cancel" }, "PATCH");
    if (!res.ok) return setError(res.message ?? "Could not cancel it.");
    say(`Canceled ${o.personName}'s phone order; the credit is back.`);
  }

  const shop = (
    <section className={R.panel}>
      <div className={R.header}>
        <div>
          <h2 className={R.title}>Holiday shop</h2>
          <p className={R.lede}>Everyone checked in whose order is not finished. Tap a name, then the pictures.</p>
        </div>
        <Legend />
      </div>

      {pickups.length ? (
        <div className="mt-3 rounded border border-brand-gold/60 bg-brand-gold/5 p-3">
          <p className={R.listTitle}>Ready to hand over ({pickups.length})</p>
          <p className={R.footnote}>Ordered on their phones, oldest first. Pack it, check the name, then press Handed over.</p>
          <ul className="mt-2 divide-y divide-brand-lea/10 dark:divide-white/10">
            {pickups.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-brand-lea dark:text-slate-100">
                    {o.personName} <span className={R.muted}>· {WHEN_SHORT.format(new Date(o.createdAt))}</span>
                  </p>
                  <ul className="mt-0.5 space-y-0.5 text-xs text-brand-grey dark:text-slate-400">
                    {o.lines.map((l, k) => (
                      <li key={k} className="flex items-center gap-1.5">
                        <StockDot on={!l.toOrder} />
                        {l.quantity} × {l.itemName}
                        {l.toOrder ? ` (${l.toOrder} on order, not in the box)` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button size="sm" variant="gold" disabled={busy} onClick={() => void handOver(o)}>
                    Handed over
                  </Button>
                  <Button size="sm" variant="link" onClick={() => void cancelPickup(o)}>
                    Cancel and refund
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {lastOrder ? (
        <div className={clsx(R.note, "flex flex-wrap items-center gap-2")}>
          <Mail className="h-4 w-4 text-brand-eden" />
          <span>
            <span className={R.strong}>{lastOrder.name}</span> is all set.
          </span>
          <Button size="sm" variant="gold" onClick={() => setEmailOrderId(lastOrder.id)}>
            Email {first(lastOrder.name)} the receipt
          </Button>
          <Button size="sm" variant="link" onClick={() => setLastOrder(null)}>
            No thanks
          </Button>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={R.labelPlain}>Shopping now</span>
        {active.length ? (
          active.map((p) => (
            <button
              key={p.newHireId}
              type="button"
              onClick={() => {
                if (p.newHireId !== shopperId) setCart({});
                setShopperId(p.newHireId);
                setError(null);
              }}
              className={clsx(R.segment, "border text-xs font-semibold", shopperId === p.newHireId ? R.segmentOn : clsx(R.segmentOff, "border-brand-lea/15 dark:border-white/10"))}
            >
              {p.name}
            </button>
          ))
        ) : (
          <span className={R.footnote}>Nobody. Check someone in and they appear here.</span>
        )}
        {finished.length ? (
          <select value="" onChange={(e) => e.target.value && lookProps.shopAgain(e.target.value)} className={R.select} aria-label="Reopen a finished order">
            <option value="">Finished ({finished.length}), shop again…</option>
            {finished.map((p) => (
              <option key={p.newHireId} value={p.newHireId}>
                {p.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {!items.length ? <p className={R.note}>No items yet. Add them in Manage store, Items.</p> : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <ItemTile key={item.id} item={item} qty={cart[item.id] ?? 0} onChange={(n) => (shopper ? setQty(item.id, n) : setError("Pick who is shopping first."))} />
          ))}
        </div>
        <aside className={clsx(R.tile, "h-max")}>
          <p className={R.labelPlain}>Shopping</p>
          <p className={R.tileValue}>{shopper ? shopper.name : "Nobody picked"}</p>
          <p className={R.tileSub}>{shopper ? `${formatCents(shopper.balanceCents)} credit` : "Tap a name above"}</p>
          <CartLines cart={cart} items={items} />
          <p className="mt-2 border-t border-brand-lea/10 pt-2 text-sm dark:border-white/10">
            <span className={R.strong}>Total {formatCents(total)}</span>
            {shopper ? <span className={clsx(R.muted, over && "font-semibold text-red-600 dark:text-red-400")}> · {formatCents(shopper.balanceCents - total)} left</span> : null}
          </p>
          {error ? <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p> : null}
          <div className="mt-3 grid gap-2">
            <Button variant="gold" onClick={() => void charge()} disabled={busy}>
              Charge to credit
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                if (!shopper) return setError("Pick who is shopping first.");
                setKiosk(true);
                setHandBack(false);
              }}
            >
              <Lock className="h-3.5 w-3.5" /> Hand the iPad to {shopper ? first(shopper.name) : "them"}
            </Button>
            {shopper ? (
              <Button variant="ghost" size="sm" onClick={() => void nothingToBuy()}>
                Done, nothing to buy
              </Button>
            ) : null}
            {shopper ? <AddCredit key={shopper.newHireId} name={shopper.name} onAdd={addCredit} /> : null}
          </div>
        </aside>
      </div>
    </section>
  );

  const tabs = admin
    ? ([
        ["orders", `Completed orders${summary.orders.length ? ` (${summary.orders.length})` : ""}`],
        ["items", "Items"],
        ["raffle", "Raffle"],
        ["photos", "Photos"],
        ["balances", "Balance sheet"],
        ["settings", "Settings"]
      ] as const)
    : ([
        ["desk", "Check-in desk"],
        ["shop", `Holiday shop${active.length ? ` (${active.length})` : ""}${t.awaitingPickup ? ` · ${t.awaitingPickup} to hand over` : ""}`]
      ] as const);

  return (
    <div className="space-y-4">
      <div className={R.tiles.replace("mt-3 ", "")}>
        {[
          ["Checked in", `${t.checkedIn} of ${people.length}`],
          ["Spent at the party", formatCents(t.spentAtPartyCents)],
          ["Pre-ordered", formatCents(t.preorderedCents)],
          ["Credit left", formatCents(t.leftCents)]
        ].map(([label, value]) => (
          <div key={label} className={clsx(R.tile, "bg-white dark:bg-brand-panel")}>
            <p className={R.labelPlain}>{label}</p>
            <p className={R.tileValue}>{value}</p>
          </div>
        ))}
      </div>

      <div className={clsx(R.tabBar, "items-center")}>
        {admin ? (
          <button type="button" onClick={() => (setStation("desk"), setOrderFor(null))} className={clsx(R.tab, R.segmentOff)}>
            ← Back to the party
          </button>
        ) : null}
        {tabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => (setStation(key), setOrderFor(null))} className={clsx(R.tab, station === key ? R.segmentOn : R.segmentOff)}>
            {label}
          </button>
        ))}
        {!admin ? (
          <button type="button" onClick={() => setStation("orders")} className={clsx(R.smallButton, "ml-auto mr-1")}>
            <Settings className="h-3 w-3" /> Manage store
          </button>
        ) : null}
      </div>

      {notice ? <p className={clsx(R.note, "mt-0 text-emerald-700 dark:text-emerald-300")}>{notice}</p> : null}
      {error && station === "desk" ? <p className={clsx(R.note, "mt-0 text-red-700 dark:text-red-300")}>{error}</p> : null}

      {station === "desk" ? <LookAtelier {...lookProps} options={DESK_OPTIONS} /> : null}
      {station === "shop" ? shop : null}
      {station === "orders" ? (
        <OrdersView summary={summary} call={call} orderFor={orderFor} setOrderFor={setOrderFor} email={setEmailOrderId} say={say} />
      ) : null}
      {station === "items" ? <ItemsAdmin summary={summary} call={call} refresh={refresh} say={say} /> : null}
      {station === "raffle" ? <RaffleTab storeId={storeId} /> : null}
      {station === "photos" ? <PartyPhotosTab storeId={storeId} /> : null}
      {station === "balances" ? <BalanceSheetTab summary={summary} call={call} /> : null}
      {station === "settings" ? <StoreSettingsTab summary={summary} call={call} /> : null}

      {qrFor?.length ? (
        <StoreQrDialog
          storeId={storeId}
          people={qrFor.map((id) => ({ id, name: byId.get(id)?.name ?? "Guest" }))}
          onClose={() => setQrFor(null)}
          onShopHere={(id) => {
            setQrFor(null);
            startShopping(id);
          }}
        />
      ) : null}

      <ReceiptEmailDialog
        orderId={emailOrderId}
        onClose={() => setEmailOrderId(null)}
        onSent={(message) => {
          say(message);
          setLastOrder(null);
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- Completed orders

const WHEN_SHORT = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" });
const WHEN = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function OrdersView({
  summary,
  call,
  orderFor,
  setOrderFor,
  email,
  say
}: {
  summary: StoreSummary;
  call: StoreCall;
  orderFor: string | null;
  setOrderFor: (id: string | null) => void;
  email: (orderId: string) => void;
  say: (t: string) => void;
}) {
  const [view, setView] = useState<"person" | "item">("person");
  const [error, setError] = useState<string | null>(null);
  const shown = orderFor ? summary.orders.filter((o) => o.newHireId === orderFor) : summary.orders;
  const live = summary.orders.filter((o) => o.status !== "CANCELED");

  const byItem = new Map<string, { name: string; fromBox: number; toOrder: number; who: Map<string, number> }>();
  for (const o of live)
    for (const l of o.lines) {
      const row = byItem.get(l.itemId) ?? { name: l.itemName, fromBox: 0, toOrder: 0, who: new Map<string, number>() };
      row.fromBox += l.quantity - l.toOrder;
      row.toOrder += l.toOrder;
      row.who.set(o.personName, (row.who.get(o.personName) ?? 0) + l.quantity);
      byItem.set(l.itemId, row);
    }

  async function act(o: StoreOrderView, action: "cancel" | "fulfill" | "unfulfill") {
    const question =
      o.kind === "CREDIT"
        ? `Take back the ${formatCents(-o.totalCents)} credit from ${o.personName}? It is kept on the list, marked removed.`
        : `Refund ${formatCents(o.totalCents)} to ${o.personName}? Items from the box go back into stock. The receipt is kept, marked refunded.`;
    if (action === "cancel" && !window.confirm(question)) return;
    setError(null);
    const res = await call(`/api/events/store/orders/${o.id}`, { action }, "PATCH");
    if (!res.ok) setError(res.message ?? "That did not save.");
    else if (action === "cancel") say(o.kind === "CREDIT" ? `Removed the credit from ${o.personName}.` : `Refunded ${formatCents(o.totalCents)} to ${o.personName}.`);
  }

  const chip = (o: StoreOrderView) =>
    o.status === "PICKUP" ? "Waiting at the store table" :
    o.kind === "CREDIT" ? (o.status === "CANCELED" ? "Credit removed" : "Credit added") : o.status === "CANCELED" ? "Refunded" : o.kind === "PREORDER" ? (o.status === "PENDING" ? "Pre-order to fill" : "Pre-order picked up") : o.toOrderCount ? "Part on order" : "Complete";

  return (
    <section className={R.panel}>
      <div className={R.header}>
        <div>
          <h2 className={R.title}>{orderFor && shown[0] ? `What ${shown[0].personName} bought` : "Completed orders"}</h2>
          <p className={R.lede}>Every order is kept as a receipt: who, what, when, and the credit it used. A refund keeps the receipt and marks it.</p>
        </div>
        <div className={R.controls}>
          {orderFor ? (
            <button type="button" className={R.smallButton} onClick={() => setOrderFor(null)}>
              Everyone&apos;s orders
            </button>
          ) : (
            <div className={R.segmentGroup}>
              <button type="button" onClick={() => setView("person")} className={clsx(R.segment, view === "person" ? R.segmentOn : R.segmentOff)}>
                By person
              </button>
              <button type="button" onClick={() => setView("item")} className={clsx(R.segment, view === "item" ? R.segmentOn : R.segmentOff)}>
                By item
              </button>
            </div>
          )}
          <a href={`/api/events/store/${summary.store.id}/export?kind=orders`} className={R.smallButton}>
            <Download className="h-3 w-3" /> CSV
          </a>
        </div>
      </div>
      {error ? <p className={clsx(R.note, "text-red-700 dark:text-red-300")}>{error}</p> : null}
      {!summary.orders.length ? <p className={R.note}>No orders yet. Charge someone in the Holiday shop and their receipt appears here.</p> : null}

      {view === "item" && !orderFor ? (
        byItem.size ? (
          <div className={R.tableWrap}>
            <table className={clsx(R.table, R.stackTable.replace(" max-sm:[&_td]:before:uppercase max-sm:[&_td]:before:tracking-[0.14em]", ""))}>
              <thead className={R.theadPlain}>
                <tr>
                  <th className={R.th}>Item</th>
                  <th className={clsx(R.th, "text-right")}>From the box</th>
                  <th className={clsx(R.th, "text-right")}>To order</th>
                  <th className={R.th}>Who</th>
                </tr>
              </thead>
              <tbody className={R.tbody}>
                {[...byItem.entries()].map(([id, r]) => (
                  <tr key={id} className={R.tr}>
                    <td className={clsx(R.td, "font-semibold text-brand-lea dark:text-slate-100")} data-l="Item">
                      <span className="inline-flex items-center gap-1.5">
                        <StockDot on={!r.toOrder} />
                        {r.name}
                      </span>
                    </td>
                    <td className={R.num} data-l="From the box">
                      {r.fromBox}
                    </td>
                    <td className={clsx(R.num, r.toOrder ? "font-semibold text-amber-700 dark:text-amber-300" : "")} data-l="To order">
                      {r.toOrder}
                    </td>
                    <td className={clsx(R.td, R.muted)} data-l="Who">
                      {[...r.who.entries()].map(([n, q]) => `${n} ×${q}`).join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {shown.map((o) => (
            <li key={o.id} className={clsx(R.tile, "bg-white dark:bg-brand-panel", o.status === "CANCELED" && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <button type="button" onClick={() => setOrderFor(o.newHireId)} className={clsx(R.link, "text-sm")}>
                    {o.personName}
                  </button>
                  <p className={R.tileSub}>
                    Receipt #{o.id.slice(-6)} · {WHEN.format(new Date(o.createdAt))}
                    {o.createdBy ? ` · ${o.createdBy === "employee link" ? "their own link" : o.createdBy}` : ""}
                  </p>
                </div>
                <span className={R.chip}>{chip(o)}</span>
              </div>
              {o.kind === "CREDIT" ? (
                <p className="mt-2 text-sm text-brand-lea dark:text-slate-100">
                  {o.note ?? "Credit added"} <span className="font-semibold text-emerald-700 dark:text-emerald-300">+{formatCents(-o.totalCents)}</span>
                </p>
              ) : null}
              <ul className="mt-2 space-y-1 text-sm">
                {o.lines.map((l, k) => (
                  <li key={k} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-brand-lea dark:text-slate-100">
                      <StockDot on={!l.toOrder} />
                      <span className="truncate">
                        {l.quantity} × {l.itemName}
                        {l.toOrder ? <span className={R.muted}> ({l.toOrder} on order)</span> : null}
                      </span>
                    </span>
                    <span className="tabular-nums text-brand-grey dark:text-slate-400">{formatCents(l.unitCents * l.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-brand-lea/10 pt-2 text-sm dark:border-white/10">
                <span className={R.strong}>{o.kind === "CREDIT" ? `Credit +${formatCents(-o.totalCents)}` : `Total ${formatCents(o.totalCents)}`}</span>
                {o.status !== "CANCELED" ? (
                  <span className="flex flex-wrap items-center gap-3">
                    {o.kind === "PREORDER" ? (
                      <Button size="sm" variant="link" onClick={() => void act(o, o.status === "PENDING" ? "fulfill" : "unfulfill")}>
                        {o.status === "PENDING" ? "Mark picked up" : "Not picked up yet"}
                      </Button>
                    ) : null}
                    {o.kind !== "CREDIT" ? (
                      <Button size="sm" variant="link" onClick={() => email(o.id)}>
                        Email receipt
                      </Button>
                    ) : null}
                    <Button size="sm" variant="link" onClick={() => void act(o, "cancel")}>
                      {o.kind === "CREDIT" ? "Remove credit" : "Refund"}
                    </Button>
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Items (admin)

type Draft = { name: string; price: string; count: string; inStock: boolean; active: boolean };

function ItemsAdmin({ summary, call, refresh, say }: { summary: StoreSummary; call: StoreCall; refresh: () => Promise<void>; say: (t: string) => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Draft>({ name: "", price: "", count: "", inStock: true, active: true });
  const [picture, setPicture] = useState<Blob | null>(null);
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const [removePicture, setRemovePicture] = useState(false);
  const [pictureOpen, setPictureOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const item = editing && editing !== "new" ? summary.items.find((i) => i.id === editing) ?? null : null;

  const setPreview = useCallback((blob: Blob | null) => {
    setPictureUrl((old) => {
      if (old?.startsWith("blob:")) URL.revokeObjectURL(old);
      return blob ? URL.createObjectURL(blob) : null;
    });
  }, []);

  function open(id: string | "new") {
    const it = id === "new" ? null : summary.items.find((i) => i.id === id) ?? null;
    setForm({
      name: it?.name ?? "",
      price: it ? String(it.priceCents / 100) : "",
      count: it && it.tracked ? String(it.startingQty) : "",
      inStock: it?.inStock ?? true,
      active: it?.active ?? true
    });
    setPicture(null);
    setRemovePicture(false);
    setPreview(null);
    setFormError(null);
    setEditing(id);
  }

  async function save() {
    const name = form.name.trim();
    if (!name) return setFormError("Enter a name.");
    if (!form.price.trim()) return setFormError("Enter a price, like 20.");
    const countText = form.count.trim();
    if (countText && !/^\d+$/.test(countText)) return setFormError("How many must be a whole number, or leave it blank.");
    setBusy(true);
    setFormError(null);
    const body = { name, price: form.price.trim(), quantity: countText === "" ? null : Number(countText), inStock: form.inStock, active: form.active };
    let itemId = item?.id ?? null;
    if (editing === "new") {
      const res = await call(`/api/events/store/${summary.store.id}/items`, body);
      if (!res.ok) {
        setBusy(false);
        return setFormError(res.message ?? "Could not add it.");
      }
      itemId = typeof res.data?.id === "string" ? res.data.id : null;
    } else if (itemId) {
      const res = await call(`/api/events/store/items/${itemId}`, body, "PATCH");
      if (!res.ok) {
        setBusy(false);
        return setFormError(res.message ?? "That change did not save.");
      }
    }
    try {
      if (itemId && picture) await uploadItemPicture(itemId, picture);
      else if (itemId && removePicture) await removeItemPicture(itemId);
    } catch (e) {
      setBusy(false);
      await refresh();
      return setFormError(`Saved, but the picture did not: ${(e as Error).message}`);
    }
    await refresh();
    setBusy(false);
    say(`${name} saved.`);
    setEditing(null);
    setPreview(null);
  }

  async function remove() {
    if (!item || !window.confirm(`Delete ${item.name}?`)) return;
    const res = await call(`/api/events/store/items/${item.id}`, undefined, "DELETE");
    if (!res.ok) return setFormError(res.message ?? "Could not delete it.");
    say(`${item.name} deleted.`);
    setEditing(null);
  }

  const shownPicture = pictureUrl ?? (removePicture ? null : item?.imageUrl ?? null);

  return (
    <section className={R.panel}>
      <div className={R.header}>
        <div>
          <h2 className={R.title}>Items</h2>
          <p className={R.lede}>What people see in the Holiday shop. Each item is a picture; how many we have is optional.</p>
        </div>
        <div className={R.controls}>
          <button type="button" className={R.smallButton} onClick={() => setScanOpen(true)}>
            <FileText className="h-3 w-3" /> Fill in from an invoice
          </button>
          <a href={`/api/events/store/${summary.store.id}/export?kind=inventory`} className={R.smallButton}>
            <Download className="h-3 w-3" /> CSV
          </a>
        </div>
      </div>
      <Legend />

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {summary.items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => open(it.id)}
            className={clsx(
              "overflow-hidden rounded border bg-white text-left transition hover:shadow-glow dark:bg-brand-panel",
              editing === it.id ? "border-brand-lea ring-1 ring-brand-gold" : "border-brand-lea/10 dark:border-white/10",
              !it.active && "opacity-60"
            )}
          >
            <span className="relative block">
              <Picture item={it} className="h-28" />
              <span className="absolute left-2 top-2">
                <StockDot on={it.haveIt} />
              </span>
            </span>
            <span className="block px-3 py-2">
              <span className="block text-sm font-semibold text-brand-lea dark:text-slate-100">{it.name}</span>
              <span className="block text-xs text-brand-grey dark:text-slate-400">
                {formatCents(it.priceCents)} · {it.tracked ? `${it.onHand} on hand` : "not counted"}
                {it.toOrder ? ` · ${it.toOrder} to order` : ""}
                {!it.active ? " · off sale" : ""}
              </span>
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => open("new")}
          className="flex min-h-[170px] flex-col items-center justify-center gap-1 rounded border border-dashed border-brand-lea/30 text-sm font-semibold text-brand-eden transition hover:shadow-glow dark:border-white/20 dark:text-brand-edenOnDark"
        >
          <Plus className="h-5 w-5" /> Add an item
        </button>
      </div>

      {editing !== null ? (
        <div className={R.box}>
          <p className={R.listTitle}>{editing === "new" ? "Add an item" : `Edit ${item?.name ?? ""}`}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
            <div>
              <button
                type="button"
                onClick={() => setPictureOpen(true)}
                className="group relative block w-full overflow-hidden rounded border border-dashed border-brand-lea/30 transition hover:shadow-glow dark:border-white/20"
              >
                {shownPicture ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a stored upload or a fresh crop
                  <img src={shownPicture} alt="" className="h-40 w-full bg-white object-contain" />
                ) : (
                  <span className="flex h-40 flex-col items-center justify-center gap-1 text-xs font-semibold text-brand-eden dark:text-brand-edenOnDark">
                    <ImagePlus className="h-6 w-6" /> Add a picture
                  </span>
                )}
              </button>
              {shownPicture ? (
                <div className="mt-1 flex gap-3">
                  <Button size="sm" variant="link" onClick={() => setPictureOpen(true)}>
                    Change picture
                  </Button>
                  <Button
                    size="sm"
                    variant="link"
                    onClick={() => {
                      setPicture(null);
                      setPreview(null);
                      setRemovePicture(true);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="grid content-start gap-2 text-sm">
              <label className="grid gap-1">
                <span className={R.labelPlain}>Name</span>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="SkyShare beanie" className={R.input} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1">
                  <span className={R.labelPlain}>Price</span>
                  <input value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="20" inputMode="decimal" className={R.input} />
                </label>
                <label className="grid gap-1">
                  <span className={R.labelPlain}>How many we have · optional</span>
                  <input value={form.count} onChange={(e) => setForm((f) => ({ ...f, count: e.target.value }))} placeholder="Leave blank if unknown" inputMode="numeric" className={R.input} />
                </label>
              </div>
              {form.count.trim() === "" ? (
                <div className={R.segmentGroup}>
                  <button type="button" onClick={() => setForm((f) => ({ ...f, inStock: true }))} className={clsx(R.segment, form.inStock ? R.segmentOn : R.segmentOff)}>
                    We have it
                  </button>
                  <button type="button" onClick={() => setForm((f) => ({ ...f, inStock: false }))} className={clsx(R.segment, !form.inStock ? R.segmentOn : R.segmentOff)}>
                    We will order it
                  </button>
                </div>
              ) : (
                <p className={R.footnote}>With a count, the dot turns amber by itself when it runs out, and anything more is ordered for them.</p>
              )}
              <label className="flex items-center gap-2 text-xs text-brand-grey dark:text-slate-400">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} className="h-4 w-4 accent-brand-gold" />
                For sale
              </label>
              {formError ? <p className="text-xs text-red-600 dark:text-red-400">{formError}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void save()} disabled={busy}>
                  {busy ? "Saving…" : editing === "new" ? "Add to the store" : "Save"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                {item && item.sold + item.held + item.toOrder === 0 ? (
                  <Button size="sm" variant="link" onClick={() => void remove()}>
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <ItemPictureEditor
        open={pictureOpen}
        onClose={() => setPictureOpen(false)}
        onSave={(jpeg) => {
          setPicture(jpeg);
          setPreview(jpeg);
          setRemovePicture(false);
          setPictureOpen(false);
        }}
      />
      <StoreInvoiceScan
        storeId={summary.store.id}
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onAdded={(n) => {
          setScanOpen(false);
          say(`Added ${n} ${n === 1 ? "item" : "items"} from the invoice.`);
          void refresh();
        }}
      />
    </section>
  );
}

export type { StorePersonView };
