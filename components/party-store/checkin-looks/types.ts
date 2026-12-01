// The contract every check-in desk "look" implements (Nov 30 2026). He asked for
// samples of the check-in desk that read as high class and professional - the
// first version crammed the status badge into the name line and four buttons onto
// one row. Each look is ONE file in this folder exporting a component with these
// props; components/party-store/FrontDesk.tsx renders the chosen one (look E). State lives in the parent; a look
// only draws it and calls back.

export type LookRsvp = "CONFIRMED" | "NO_RESPONSE" | "DECLINED";
export type LookFilter = "CONFIRMED" | "NO_RESPONSE" | "DECLINED" | "IN" | "ALL";

export type LookPerson = {
  id: string;
  name: string;
  /** Job title, may be "". */
  role: string;
  rsvp: LookRsvp;
  /** Plus ones: the RSVP guest and/or one added at the door, already worded ("Kristen Beckman - Wife"). */
  guests: string[];
  /** Store credit left, in dollars. */
  credit: number;
  checkedIn: boolean;
  /** Checked in and their order is done. */
  finished: boolean;
  /** Has at least one receipt. */
  hasOrders: boolean;
};

export type CheckInLookProps = {
  /** The people to show, already filtered and searched. */
  people: LookPerson[];
  /** Everyone, for the empty-search wording ("searches all 179"). */
  total: number;
  filter: LookFilter;
  setFilter: (f: LookFilter) => void;
  counts: Record<LookFilter, number>;
  /**
   * The second tier (his ask, Nov 30): under Attending / No answer / Not attending /
   * Everyone, narrow to who has arrived or who has not, to compare quickly.
   * arrivalCounts are inside the chosen RSVP group. Ignored while `query` is set.
   * Looks D-F use this instead of the old "Checked in" top-level filter.
   */
  arrival: ArrivalFilter;
  setArrival: (a: ArrivalFilter) => void;
  arrivalCounts: Record<ArrivalFilter, number>;
  query: string;
  setQuery: (q: string) => void;
  selected: Set<string>;
  toggleSelected: (id: string) => void;
  clearSelected: () => void;
  checkInSelected: () => void;

  checkIn: (id: string) => void;
  undoCheckIn: (id: string) => void;
  shopAgain: (id: string) => void;
  whatTheyBought: (id: string) => void;
  addGuest: (id: string, guestName: string) => void;
  /** Show their shopping QR, so they can order on their own phone (Dec 1 2026). */
  showQr?: (id: string) => void;
};

export type ArrivalFilter = "ALL" | "IN" | "OUT";

/** The top tier for looks D-F: RSVP groups only ("Checked in" moved to the second tier). */
export const RSVP_FILTERS: { key: Exclude<LookFilter, "IN">; label: string }[] = [
  { key: "CONFIRMED", label: "Attending" },
  { key: "NO_RESPONSE", label: "No answer" },
  { key: "DECLINED", label: "Not attending" },
  { key: "ALL", label: "Everyone" }
];

export const ARRIVAL_FILTERS: { key: ArrivalFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "IN", label: "Checked in" },
  { key: "OUT", label: "Not checked in" }
];

export const RSVP_WORD: Record<LookRsvp, string> = { CONFIRMED: "Attending", NO_RESPONSE: "No answer", DECLINED: "Not attending" };

export const FILTERS: { key: LookFilter; label: string }[] = [
  { key: "CONFIRMED", label: "Attending" },
  { key: "NO_RESPONSE", label: "No answer" },
  { key: "DECLINED", label: "Not attending" },
  { key: "IN", label: "Checked in" },
  { key: "ALL", label: "Everyone" }
];

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
