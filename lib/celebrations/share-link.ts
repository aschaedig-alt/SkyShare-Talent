import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

// The token that gates the PUBLIC birthday celebration page (/celebrate/<YYYY-MM>)
// and its banner image (/api/celebrate/banner/<YYYY-MM>).
//
// Both have to be reachable without a login: the monthly email goes to
// company@skyshare.com, so the reader is every employee, most of whom have no
// account in this app, and Gmail's image proxy fetches the banner anonymously.
// What we want is "unguessable and revocable", the same property as the new-hire
// contacts link (lib/new-hire-contacts/share-link.ts), which this copies.
//
// The page shows first names, last names, departments and the DAY of a birthday:
// exactly what the email itself already sends to the whole company, nothing more
// (never a birth year). Rotating the token takes every old link back.

const SCOPE = "celebrations";
const KEY = "share-token";

function newToken(): string {
  return randomBytes(12).toString("base64url");
}

export async function getCelebrationShareToken(): Promise<string | null> {
  const row = await prisma.workspaceSetting.findFirst({ where: { scope: SCOPE, key: KEY }, select: { valueJson: true } });
  const value = row?.valueJson?.trim();
  return value ? value : null;
}

/** ADMIN / SEND PATHS ONLY. Public routes use isValidCelebrationToken, which fails closed. */
export async function ensureCelebrationShareToken(): Promise<string> {
  const existing = await getCelebrationShareToken();
  if (existing) return existing;
  return rotateCelebrationShareToken();
}

/** Replace the token: every celebration link already emailed stops working. */
export async function rotateCelebrationShareToken(): Promise<string> {
  const token = newToken();
  await prisma.workspaceSetting.upsert({
    where: { scope_key: { scope: SCOPE, key: KEY } },
    create: { scope: SCOPE, key: KEY, valueJson: token },
    update: { valueJson: token }
  });
  return token;
}

/** Fails closed: no stored token or none presented means no. */
export async function isValidCelebrationToken(presented: string | null | undefined): Promise<boolean> {
  if (typeof presented !== "string" || !presented) return false;
  const stored = await getCelebrationShareToken();
  if (!stored) return false;
  const a = createHash("sha256").update(stored, "utf8").digest();
  const b = createHash("sha256").update(presented, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function celebrationPageUrl(origin: string, monthKey: string, token: string): string {
  return `${origin}/celebrate/${monthKey}?t=${encodeURIComponent(token)}`;
}

export function celebrationBannerUrl(origin: string, monthKey: string, token: string, version: string): string {
  // v= changes when the banner is re-rendered, so a mail client's image cache
  // can never show a stale banner after a redraft.
  return `${origin}/api/celebrate/banner/${monthKey}?t=${encodeURIComponent(token)}&v=${encodeURIComponent(version)}`;
}

/** One person's swinging ticket GIF in the email (index = their place in the draft). */
export function celebrationTicketUrl(origin: string, monthKey: string, token: string, version: string, index: number): string {
  return `${origin}/api/celebrate/ticket/${monthKey}/${index}?t=${encodeURIComponent(token)}&v=${encodeURIComponent(version)}`;
}
