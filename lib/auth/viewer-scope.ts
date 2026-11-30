import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { isHrTeam, type RoleName } from "@/lib/auth/roles";
import type { DeptKey } from "@/lib/calendar/departments";
import { parseUserModuleOverrides, type UserModuleOverrides } from "@/lib/auth/user-module-access";
import { inviteIdFromViewAsId } from "@/lib/auth/view-as-token";

// The signed-in user's department/tag scoping, resolved once per page and
// threaded through to whichever data-fetch functions need it (employees,
// candidates, interview/note masking). ADMIN/RECRUITER never carry real
// values here — they're never narrowed by this feature regardless.
export type ViewerScope = {
  role: RoleName;
  userId: string | null;
  email: string | null;
  department: DeptKey | null;
  isExecutive: boolean;
  restrictCandidatesToDepartment: boolean;
  // The hand-picked allowlist. Read lib/auth/candidate-scope.ts rather than
  // testing these two directly — the pairing is easy to get backwards.
  //
  // allowedCandidateIds is null ONLY when this viewer is not allowlist-scoped at
  // all. When restrictCandidatesToAllowlist is true it is ALWAYS an array, even
  // if the read found nothing, so that "the query failed" and "nobody has been
  // picked yet" both land on the safe answer of an empty list rather than on
  // null, which every candidate query in this codebase reads as "unrestricted".
  restrictCandidatesToAllowlist: boolean;
  allowedCandidateIds: string[] | null;
  // May they write notes/scorecards on the candidates they can see? Only
  // meaningful alongside restrictCandidatesToAllowlist.
  allowlistCanAnnotate: boolean;
  // On the HR team, for the purposes of a private HR note. Already resolved
  // through isHrTeam() — the per-person override applied over the role default —
  // so no caller re-derives it.
  isHr: boolean;
  // This user's per-user Module Visibility override, already parsed. Null means
  // "follow the role policy", which is every pre-existing account. Carried here
  // so the page gate, the API gate and the sidebar all share ONE database read
  // per request instead of each doing their own.
  moduleOverrides: UserModuleOverrides | null;
};

// The unrestricted scope, used for ADMIN/RECRUITER and for the local-dev bypass.
// Named rather than inlined so there is exactly one definition of "sees
// everything" to audit.
function unrestrictedScope(
  role: RoleName,
  userId: string | null,
  email: string | null,
  hrTeam: boolean | null
): ViewerScope {
  return {
    role,
    userId,
    email,
    isHr: isHrTeam(role, hrTeam),
    department: null,
    isExecutive: false,
    restrictCandidatesToDepartment: false,
    restrictCandidatesToAllowlist: false,
    allowedCandidateIds: null,
    allowlistCanAnnotate: false,
    moduleOverrides: null
  };
}

// Wrapped in React cache() for the same reason getWorkspaceModuleAccessPolicy is:
// AppShell resolves the viewer on every route to build the sidebar, and the page
// then resolves it AGAIN inside requireModulePageAccess. cache() is per-request
// and per-argument, so the second call reuses the first promise rather than
// making another Neon round trip. Outside a React request scope (an ad-hoc tsx
// script) it degrades to a plain call.
export const resolveViewerScope = cache(async function resolveViewerScope(
  role: RoleName,
  userId: string | null,
  email: string | null
): Promise<ViewerScope> {
  // No user id at all (the local-dev bypass) cannot have an override to read.
  if (!userId) return unrestrictedScope(role, userId, email, null);

  // View as somebody invited who has never signed in: the borrowed id names their
  // INVITE (lib/auth/view-as-token.ts), and the scope is what that invite will
  // apply on first sign-in (lib/auth/invites.ts claimPendingInvite). Fails closed
  // the same way as below: allowlist on with nothing readable is an empty list.
  const inviteId = inviteIdFromViewAsId(userId);
  if (inviteId) {
    const invite = await prisma.userInvite.findUnique({
      where: { id: inviteId },
      select: {
        department: true,
        isExecutive: true,
        restrictCandidatesToDepartment: true,
        restrictCandidatesToAllowlist: true,
        allowlistCanAnnotate: true,
        moduleAccessJson: true,
        candidateIdsJson: true
      }
    });
    if (role === "ADMIN" || role === "RECRUITER") return unrestrictedScope(role, userId, email, null);
    let ids: string[] = [];
    try {
      const parsed = JSON.parse(invite?.candidateIdsJson ?? "[]") as unknown;
      ids = Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
    } catch {
      ids = [];
    }
    const restrict = invite?.restrictCandidatesToAllowlist ?? false;
    return {
      role,
      userId,
      email,
      department: (invite?.department as DeptKey | null) ?? null,
      isExecutive: invite?.isExecutive ?? false,
      restrictCandidatesToDepartment: invite?.restrictCandidatesToDepartment ?? false,
      restrictCandidatesToAllowlist: restrict,
      allowedCandidateIds: restrict ? ids : null,
      allowlistCanAnnotate: restrict ? (invite?.allowlistCanAnnotate ?? false) : false,
      isHr: isHrTeam(role, null),
      moduleOverrides: parseUserModuleOverrides(invite?.moduleAccessJson)
    };
  }

  // Read per request rather than caching the allowlist on the JWT. auth.ts puts
  // only id + role on the token, and deliberately so: a token-cached allowlist
  // would go stale for the token's whole lifetime, meaning an admin removing a
  // candidate would not take effect until that person next signed in.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      department: true,
      isExecutive: true,
      restrictCandidatesToDepartment: true,
      restrictCandidatesToAllowlist: true,
      allowlistCanAnnotate: true,
      hrTeam: true,
      moduleAccessJson: true,
      allowedCandidates: { select: { candidateId: true } }
    }
  });

  // ADMIN and RECRUITER still see every candidate, but the read above now happens
  // for them too. It has to: hrTeam is an override in BOTH directions, so a
  // recruiter deliberately marked "not HR" must actually stop seeing private HR
  // notes. Short-circuiting before the read would have made that switch silently
  // do nothing for exactly the people most likely to have it set. It is one
  // primary-key lookup inside the same request-scoped cache() as before.
  if (role === "ADMIN" || role === "RECRUITER") {
    return unrestrictedScope(role, userId, email, user?.hrTeam ?? null);
  }

  // A missing User row means the id on the token does not resolve — auth.ts falls
  // back to the Google subject when no row exists. Treat that as "no scoping
  // configured", which for a non-admin role is the same unrestricted position
  // they have today; the allowlist below only ever narrows from here.
  const restrictToAllowlist = user?.restrictCandidatesToAllowlist ?? false;

  return {
    role,
    userId,
    email,
    department: (user?.department as DeptKey | null) ?? null,
    isExecutive: user?.isExecutive ?? false,
    restrictCandidatesToDepartment: user?.restrictCandidatesToDepartment ?? false,
    restrictCandidatesToAllowlist: restrictToAllowlist,
    // Fails CLOSED: the flag being on always yields an array. `?? []` is doing
    // real work here, not defensive noise — user is null when the row vanished
    // mid-session, and null would read as unrestricted downstream.
    allowedCandidateIds: restrictToAllowlist ? (user?.allowedCandidates ?? []).map((row) => row.candidateId) : null,
    allowlistCanAnnotate: restrictToAllowlist ? (user?.allowlistCanAnnotate ?? false) : false,
    isHr: isHrTeam(role, user?.hrTeam ?? null),
    moduleOverrides: parseUserModuleOverrides(user?.moduleAccessJson)
  };
});
