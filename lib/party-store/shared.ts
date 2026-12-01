// Party store — client-safe types and helpers. Server logic: lib/party-store/server.ts.

/** $100 for the 2026 Christmas party (his answer, Nov 24 2026). */
export const DEFAULT_STARTING_CREDIT_CENTS = 10_000;

export function formatCents(cents: number): string {
  const dollars = cents / 100;
  return dollars.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(dollars) ? 0 : 2,
    maximumFractionDigits: 2
  });
}

/** "$12.50" / "12.5" / "12" -> 1250. Null when it is not a sensible price. */
export function parseDollarsToCents(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value * 100);
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

export function partyStoreLinkPath(token: string) {
  return `/store/${encodeURIComponent(token)}`;
}

export type StoreItemView = {
  id: string;
  name: string;
  priceCents: number;
  /** False = no count kept (his rule: how many we have is optional). */
  tracked: boolean;
  /** For an uncounted item: we have it (green) or we will order it (amber). */
  inStock: boolean;
  startingQty: number;
  /** Out of the box: sold at the party or filled. */
  sold: number;
  /** Out of the box but held for an open pre-order. */
  held: number;
  /** Paid for but not in the box: HR orders these. */
  toOrder: number;
  onHand: number;
  /** Green dot: a count above 0, or uncounted and marked in stock. */
  haveIt: boolean;
  imageUrl: string | null;
  active: boolean;
};

export type CreditStatus = "UNUSED" | "AT_PARTY" | "SPENT" | "PREORDERED";

export type StorePersonView = {
  newHireId: string;
  name: string;
  department: string | null;
  email: string | null;
  /** False for someone with store history who is no longer a current employee. */
  current: boolean;
  accountId: string | null;
  startingCents: number;
  saleCents: number;
  preorderCents: number;
  /** Credit added at the party (games, prizes). */
  creditCents: number;
  balanceCents: number;
  checkedInAt: string | null;
  /** Their shopping is finished: off the Holiday shop list, still checked in. */
  doneAt: string | null;
  linkToken: string | null;
  /** Job title, for the check-in desk. */
  role: string | null;
  /** From the party guest list (RSVP sheet), when the store belongs to an event. */
  rsvp: "CONFIRMED" | "DECLINED" | "NO_RESPONSE";
  /** Their plus ones as written ("Kristen Beckman - Wife"), RSVP first then any added at the door. */
  guests: string[];
  status: CreditStatus;
};

export type StoreOrderView = {
  id: string;
  /** CREDIT = credit added at the party; its totalCents is negative and it has no lines. */
  kind: "SALE" | "PREORDER" | "CREDIT";
  status: string;
  totalCents: number;
  /** Why a CREDIT was added ("Ring toss winner"). */
  note: string | null;
  personName: string;
  newHireId: string;
  createdBy: string | null;
  createdAt: string;
  fulfilledAt: string | null;
  lines: { itemId: string; itemName: string; quantity: number; toOrder: number; unitCents: number }[];
  /** How many units on this order HR still has to order. */
  toOrderCount: number;
};

export type StoreSummary = {
  store: {
    id: string;
    name: string;
    eventId: string | null;
    eventName: string | null;
    startingCreditCents: number;
    registerOpen: boolean;
    preordersOpen: boolean;
  };
  items: StoreItemView[];
  people: StorePersonView[];
  orders: StoreOrderView[];
  totals: {
    people: number;
    checkedIn: number;
    issuedCents: number;
    spentAtPartyCents: number;
    preorderedCents: number;
    creditAddedCents: number;
    leftCents: number;
    pendingPreorders: number;
    /** Phone orders waiting at the store table. */
    awaitingPickup: number;
  };
  origin: string;
};

export const CREDIT_STATUS_LABEL: Record<CreditStatus, string> = {
  UNUSED: "Not checked in",
  AT_PARTY: "Checked in",
  SPENT: "Spent in full",
  PREORDERED: "Pre-ordered"
};
