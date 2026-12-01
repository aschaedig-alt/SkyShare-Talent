// Front refuses a message with more than 100 recipients (his note, Dec 1 2026: a party
// reminder to 109 people would not go and had to be split by hand). Any app send that
// blind-copies a crowd goes out in batches of at most BATCH_RECIPIENTS, leaving room
// for the To address. Client-safe: dialogs use batchSizes() to say "2 emails, 90 + 19"
// before anyone presses Send.
export const BATCH_RECIPIENTS = 90;

export function chunkRecipients<T>(list: T[], size = BATCH_RECIPIENTS): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** [90, 19] for 109 people - what the dialog tells HR before sending. */
export function batchSizes(count: number, size = BATCH_RECIPIENTS): number[] {
  return chunkRecipients(Array.from({ length: Math.max(0, count) }), size).map((c) => c.length);
}
