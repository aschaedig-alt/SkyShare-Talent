import type { RoleName } from "@/lib/auth/roles";

// Edge-safe half of View as (no Prisma): middleware.ts imports this to enforce
// read-only mode. The database half is lib/auth/view-as.ts.

/** How long a view-as lasts before it ends on its own. */
export const VIEW_AS_MAX_MINUTES = 60;

/** Stored inside the JWT while an ADMIN is viewing as somebody. */
export type ViewAsTokenState = {
  userId: string;
  email: string | null;
  name: string | null;
  role: RoleName;
  startedAt: number;
  expiresAt: number;
};

export function isViewAsActive(state: unknown): state is ViewAsTokenState {
  if (!state || typeof state !== "object") return false;
  const s = state as Partial<ViewAsTokenState>;
  return typeof s.userId === "string" && typeof s.expiresAt === "number" && Date.now() < s.expiresAt;
}

/** Requests that may change data. All of these are refused while view-as is active. */
export function isMutatingMethod(method: string) {
  const m = method.toUpperCase();
  return m !== "GET" && m !== "HEAD" && m !== "OPTIONS";
}

/**
 * View as somebody who has been invited but has never signed in (Aimee, Nov 30
 * 2026). They have no User row yet, so the borrowed identity is the INVITE, under
 * an id of this shape. lib/auth/viewer-scope.ts reads the invite's saved access for
 * it - which is exactly what they will get on first sign-in - and every gate
 * downstream works unchanged. No real User id can collide: those are cuids.
 */
export const INVITE_VIEW_AS_PREFIX = "invite:";

export function inviteIdFromViewAsId(id: string | null | undefined): string | null {
  return id && id.startsWith(INVITE_VIEW_AS_PREFIX) ? id.slice(INVITE_VIEW_AS_PREFIX.length) || null : null;
}
