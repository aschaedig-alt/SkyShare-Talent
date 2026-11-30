import { CandidateProfileWorkspace } from "@/components/candidates/CandidateProfileWorkspace";
import { getCandidateProfileData } from "@/lib/data/candidates";
import { getTravelTripsForCandidate, getCandidateLoyalty, getChecklistRollupForTrips } from "@/lib/data/travel";
import { getPreHireChecklist } from "@/lib/data/prehire";
import { getUnlinkedJobSuggestions } from "@/lib/data/application-job-suggestions";
import { requireModulePageAccess } from "@/lib/data/module-access";
import { getPageLayout } from "@/lib/data/page-layout";
import { getTeamMembers, getInterviewers } from "@/lib/data/team";
import { isAdminOrRecruiter, hasPermission } from "@/lib/auth/roles";
import { resolveViewerScope } from "@/lib/auth/viewer-scope";
import { isModuleReachable, resolveUserModuleRule } from "@/lib/auth/user-module-access";
import { notFound } from "next/navigation";

type CandidateDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function CandidateDetailPage({ params }: CandidateDetailPageProps) {
  const access = await requireModulePageAccess("candidates");
  const { id } = await params;
  const viewer = await resolveViewerScope(access.role, access.userId, access.email);
  // One group, not two in series: the travel reads take only id, and the two
  // team reads take no arguments, so none of them needs candidate or layout
  // back first.
  //
  // TWO team lists on purpose. team feeds @-mentions and must stay Users only,
  // so a mention always reaches somebody who can open the app. interviewers
  // also includes booking hosts, because hiring managers run interviews long
  // before they ever sign in. See lib/data/team.ts.
  const [candidate, layout, travelTrips, travelLoyalty, team, interviewers, preHire, jobSuggestions] = await Promise.all([
    getCandidateProfileData(id, viewer),
    getPageLayout("candidate-profile"),
    getTravelTripsForCandidate(id),
    getCandidateLoyalty(id),
    getTeamMembers(),
    getInterviewers(),
    // The checklist sections that start before the offer (PRD). Takes only the id,
    // so it rides in the same group; null when the layout marks none.
    getPreHireChecklist(id),
    // One-click links for applications imported without a job (Applied to tab).
    getUnlinkedJobSuggestions(id)
  ]);

  if (!candidate) {
    notFound();
  }

  // Offers are their own area since Nov 30 2026. Somebody who can see the candidate
  // but not offers gets no Offers tab, and the offer fields are blanked HERE, on the
  // server, so they are not sitting in the page payload either. What stays is the
  // application status itself (e.g. "Offer declined" as a Paycom disposition) -
  // that is the candidate pipeline, which they were granted.
  const canSeeOffers = isModuleReachable(resolveUserModuleRule(access.policy, "offers", access.role, viewer.moduleOverrides));
  if (!canSeeOffers) {
    candidate.applications = candidate.applications.map((a) => ({
      ...a,
      offerStatus: "NONE",
      offerSentAt: null,
      offerSignedAt: null,
      offerDeclinedAt: null,
      offerDeclineReason: null,
      offerNotSentAt: null,
      offerNotSentReason: null,
      offerStartDate: null,
      offerSource: null,
      offerSteps: {}
    }));
  }
  // Whoever is signed in is pre-selected as the interviewer — the common case
  // is recording your own interview, and it also makes "my recent interviews"
  // work without anyone having to remember to set it.
  const me = access.email ? interviewers.find((t) => t.email === access.email.toLowerCase()) ?? null : null;

  // Checklists tab. Loaded after the trips because it needs them; skipped
  // entirely when there is no travel, so a candidate who has never flown out
  // does not pay for a WorkspaceSetting read.
  const travelRollup = travelTrips.length
    ? await getChecklistRollupForTrips(travelTrips, candidate.displayName, `/candidates/${id}`)
    : undefined;

  return (
    <CandidateProfileWorkspace
      candidate={candidate}
      team={team}
      interviewers={interviewers}
      me={me}
      // Recruiters run onboarding, not just admins — the Move-to-onboarding,
      // Link-to-a-job, and offer controls all POST candidates:write, which the
      // RECRUITER role already has. (Set a coordinator's account to RECRUITER.)
      canEdit={isAdminOrRecruiter(access.role)}
      // Creating a job from the link modal needs jobs:write — ADMIN + RECRUITER.
      canCreateJob={hasPermission(access.role, "jobs:write")}
      // Test-data deletion is admin-only and further gated on the TEST tag.
      canDelete={access.role === "ADMIN"}
      // The narrow write path for a hiring manager scoped to specific candidates.
      // Reaching this line already means the allowlist let them open the profile
      // (getCandidateProfileData returns null otherwise), so the only remaining
      // question is whether an admin granted them the annotate right.
      canAnnotate={Boolean(viewer.allowlistCanAnnotate)}
      viewerIsHr={viewer.isHr}
      canSeeOffers={canSeeOffers}
      savedLayout={layout.layout}
      savedWidgets={layout.widgets}
      travelTrips={travelTrips}
      travelRollup={travelRollup}
      travelLoyalty={travelLoyalty}
      preHire={preHire}
      jobSuggestions={jobSuggestions}
    />
  );
}