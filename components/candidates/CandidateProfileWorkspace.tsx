"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import { FileText, Briefcase, StickyNote, CalendarClock, History, Plane, Clock, Sparkles, Mail, FileSignature, ClipboardList, X } from "lucide-react";
import { Button } from "@/components/ui";
import { CandidateDocuments } from "@/components/candidates/CandidateDocuments";
import { DocumentChecklist } from "@/components/candidates/DocumentChecklist";
import { CurrencyPanel } from "@/components/candidates/CurrencyPanel";
import { ProConPanel } from "@/components/candidates/ProConPanel";
import { CandidateNotes } from "@/components/candidates/CandidateNotes";
import { CandidateActivityTimeline } from "@/components/candidates/CandidateActivityTimeline";
import { HistoricalMatchPanel } from "@/components/candidates/HistoricalMatchPanel";
import { LinkedHistoricalPanel } from "@/components/candidates/LinkedHistoricalPanel";
import { MoveToPreOnboardingPanel } from "@/components/candidates/MoveToPreOnboardingPanel";
import { AddJobToCandidate } from "@/components/candidates/AddJobToCandidate";
import { DeleteCandidateButton } from "@/components/candidates/DeleteCandidateButton";
import { CandidateTagEditor } from "@/components/candidates/CandidateTagEditor";
import { CandidateSearchBox } from "@/components/candidates/CandidateSearchBox";
import { stageOptionsFor } from "@/lib/candidates/stages";
import { OfferControl } from "@/components/candidates/OfferControl";
import { isTestTagged } from "@/lib/testdata/markers";
import { offerStatusLabel } from "@/lib/offers/constants";
import { CandidateTimeline } from "@/components/candidates/CandidateTimeline";
import { AiSummaryCard } from "@/components/candidates/AiSummaryCard";
import { CandidateCommunications } from "@/components/candidates/CandidateCommunications";
import { FlightProfilePanel } from "@/components/candidates/FlightProfilePanel";
import { EditableGrid, type EditablePanel, type GridItem } from "@/components/shared/EditableGrid";
import { ApplicationStatusPicker } from "@/components/candidates/ApplicationStatusPicker";
import { TravelPanel } from "@/components/travel/TravelPanel";
import type { WidgetInstance } from "@/lib/data/page-layout";
import type { CandidateProfileData } from "@/lib/data/candidates";
import type { TravelTripView, TravelerLoyalty } from "@/lib/data/travel";
import type { TravelChecklistRollup } from "@/lib/travel/rollup";
import { TravelChecklistRollup as TravelChecklistRollupPanel } from "@/components/travel/TravelChecklistRollup";
import { InterviewWriteUp } from "@/components/candidates/InterviewWriteUp";
import { LinkPendingIndicator } from "@/components/navigation/LinkPendingIndicator";
import { PaycomLinkControl } from "@/components/candidates/PaycomLinkControl";
import { PreHireChecklistPanel } from "@/components/candidates/PreHireChecklistPanel";
import { LinkApplicationJob, UnlinkApplicationJob } from "@/components/candidates/LinkApplicationJob";
import type { JobSuggestion } from "@/lib/jobs/paycom-title-match";
import type { PreHireChecklistView } from "@/lib/data/prehire";
import { formatMomentDate, formatMomentDateTime, formatMixedDay, zoneForValue } from "@/lib/dates/display";
import { PhoneNumber, PhoneInputError } from "@/components/shared/PhoneNumber";
import { formatPhoneInput } from "@/lib/formatting/phone";
import { CANDIDATE_STATUS_OPTIONS, candidateStatusLabel, candidateStatusPillClass } from "@/lib/candidates/candidate-status";

type CandidateProfileWorkspaceProps = {
  candidate: CandidateProfileData;
  canEdit?: boolean;
  // Narrow grant for a hiring manager restricted to specific candidates: they may
  // record interview write-ups on the candidates they were given, without holding
  // candidates:write. Everything else on this profile stays gated on canEdit.
  canAnnotate?: boolean;
  /** Is the person reading this on the HR team? Gates the private-note controls only. */
  viewerIsHr?: boolean;
  /** False hides the Offers tab: Offers is its own area since Nov 30 2026. The page blanks the offer fields too. */
  canSeeOffers?: boolean;
  canDelete?: boolean;
  canCreateJob?: boolean;
  savedLayout?: GridItem[] | null;
  savedWidgets?: WidgetInstance[] | null;
  travelTrips?: TravelTripView[];
  travelRollup?: TravelChecklistRollup;
  travelLoyalty?: TravelerLoyalty;
  /** The onboarding-checklist sections that start before the offer (PRD), or null
      when the layout marks none. Rendered on the Checklists tab. */
  preHire?: PreHireChecklistView | null;
  /** Suggested jobs for each application that is not linked to one, by id. */
  jobSuggestions?: Record<string, JobSuggestion[]>;
  /** Everyone who can be recorded as an interviewer or @-mentioned. */
  /** @-mention list: Users only, so a mention reaches somebody who can open the app. */
  team?: Array<{ name: string; email: string }>;
  /** Interviewer list: Users PLUS booking hosts, because hiring managers run
      interviews without having an account. Falls back to team when not supplied. */
  interviewers?: Array<{ name: string; email: string }>;
  /** The signed-in user, pre-selected as the interviewer. Null in local dev. */
  me?: { name: string; email: string } | null;
};

// Default arrangement of the Documents-tab boxes (mirrors the current 240px
// sidebar + wide document viewer); admins can drag/resize from here.
const PROFILE_DEFAULT_LAYOUT: GridItem[] = [
  { i: "doc-viewer", x: 3, y: 0, w: 9, h: 34 },
  { i: "flight", x: 0, y: 0, w: 3, h: 8 },
  { i: "checklist", x: 0, y: 8, w: 3, h: 7 },
  { i: "currency", x: 0, y: 15, w: 3, h: 6 },
  { i: "proscons", x: 0, y: 21, w: 3, h: 7 }
];

/**
 * Panels that used to be on the Documents board and have moved off it.
 *
 * "contact" and "record" moved into the header info strip on Oct 26 so they
 * show on every tab (feedback cmvpu6z6r, option C). The saved board (WorkspaceSetting page-layout /
 * candidate-profile) still has a slot for it — at the TOP of the left column,
 * with Flight profile directly under it — and the grid does not compact
 * (compactType null), so dropping the panel alone would leave a hole where it
 * was. Her ask was "move the flight profile up to fill in the missing space".
 *
 * Done here, in code, rather than by rewriting the stored layout: the database
 * is live and shared, and this way her saved board is untouched. The next time
 * anyone saves the layout, the lifted positions are what gets stored, and this
 * becomes a no-op.
 */
const RETIRED_PROFILE_PANELS = new Set(["contact", "record"]);

/** Remove retired slots, lifting whatever sat below each one in its columns. */
function withoutRetiredPanels(layout: GridItem[] | null | undefined): GridItem[] | null | undefined {
  if (!layout) return layout;
  const retired = layout.filter((l) => RETIRED_PROFILE_PANELS.has(l.i));
  if (retired.length === 0) return layout;
  let kept = layout.filter((l) => !RETIRED_PROFILE_PANELS.has(l.i));
  for (const gone of retired) {
    kept = kept.map((l) => {
      const sharesColumns = l.x < gone.x + gone.w && gone.x < l.x + l.w;
      return sharesColumns && l.y >= gone.y + gone.h ? { ...l, y: l.y - gone.h } : l;
    });
  }
  return kept;
}

type ProfileTab = "documents" | "applications" | "offers" | "notes" | "interviews" | "timeline" | "summary" | "communications" | "activity" | "travel" | "checklists";

const PROFILE_TABS = new Set<string>([
  "documents", "applications", "offers", "notes", "interviews", "timeline", "summary", "communications", "activity", "travel", "checklists"
]);

/** ?tab=interviews opens straight to that tab — how the mention email's
    "View their interview notes" link lands somewhere useful instead of the
    default Documents tab. Anything not a real tab id is ignored. */
function tabFromQuery(value: string | null): ProfileTab | null {
  return value && PROFILE_TABS.has(value) ? (value as ProfileTab) : null;
}

type CandidateEditForm = {
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  currentTitle: string | null;
  primaryEmail: string | null;
  primaryPhone: string | null;
  status: string;
  stage: string | null;
  source: string | null;
  owner: string | null;
  paycomPersonId: string | null;
};

// These are all MOMENTS (created/updated, an interview's start), so they render
// in the office timezone explicitly. Left to Intl's default they took whatever
// zone the renderer happened to be in — the browser's on the client, but UTC on
// the server, which is both inconsistent and wrong for anyone outside Mountain.
function formatDate(value: string | null) {
  return value ? formatMomentDate(value) : "Not recorded";
}

function formatDateTime(value: string) {
  return formatMomentDateTime(value);
}

/** "Dec 2025" - when a source was first named. appliedAt is a calendar day on imports and a moment on app-made rows; zoneForValue reads each right. */
function formatMonthYear(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: zoneForValue(value) }).format(new Date(value));
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded border border-brand-lea/10 bg-brand-cloudDancer/45 p-4 text-sm dark:border-white/10 dark:bg-white/5">
      <div className="font-semibold text-brand-lea dark:text-slate-100">{title}</div>
      <p className="mt-1 text-brand-grey dark:text-slate-400">{detail}</p>
    </div>
  );
}

const inputClass =
  "mt-1 w-full rounded border border-brand-lea/20 bg-white px-3 py-2 text-sm text-brand-lea outline-none transition focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/20 dark:border-white/10 dark:bg-brand-panel dark:text-slate-100";
const labelClass = "text-[10px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400";

export function CandidateProfileWorkspace({
  candidate: initialCandidate,
  canEdit = false,
  canAnnotate = false,
  viewerIsHr = false,
  canSeeOffers = true,
  canDelete = false,
  canCreateJob = false,
  savedLayout = null,
  savedWidgets = null,
  travelTrips = [],
  travelRollup,
  travelLoyalty,
  preHire = null,
  jobSuggestions = {},
  team = [],
  interviewers,
  me = null
}: CandidateProfileWorkspaceProps) {
  const [candidate, setCandidate] = useState<CandidateProfileData>(initialCandidate);
  // The pre-offer steps still at To do, for the Checklists badge. Kept here so a
  // click on that tab updates the badge without a reload.
  const [preHireOutstanding, setPreHireOutstanding] = useState(preHire?.outstanding ?? 0);
  // The Applied to tab reads newest application first. The query orders by
  // updatedAt, and every imported row was updated on the day of the import, so
  // that order said nothing about when anybody applied.
  const applicationsNewestFirst = useMemo(
    () =>
      [...candidate.applications].sort((a, b) => {
        if (!a.appliedAt && !b.appliedAt) return 0;
        if (!a.appliedAt) return 1;
        if (!b.appliedAt) return -1;
        return b.appliedAt.localeCompare(a.appliedAt);
      }),
    [candidate.applications]
  );
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => tabFromQuery(searchParams.get("tab")) ?? "documents");
  // Adding, removing, recolouring and the historical group all live in
  // CandidateTagEditor now. The two-click removal it uses is the same pattern
  // that was here before — but it is no longer a one-way door, since a tag taken
  // off by mistake can now be added straight back.
  const [openApp, setOpenApp] = useState<string | null>(null);
  const [armedApplication, setArmedApplication] = useState<string | null>(null);
  const [removingApplication, setRemovingApplication] = useState<string | null>(null);
  const [applicationError, setApplicationError] = useState<string | null>(null);

  async function removeApplication(applicationId: string) {
    setRemovingApplication(applicationId);
    setApplicationError(null);
    try {
      const res = await fetch(`/api/candidate-applications/${applicationId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id })
      });
      if (res.ok) {
        setCandidate({ ...candidate, applications: candidate.applications.filter((a) => a.id !== applicationId) });
      } else {
        const payload = (await res.json().catch(() => null)) as { message?: string } | null;
        setApplicationError(payload?.message ?? "Couldn't remove this link.");
      }
    } finally {
      setRemovingApplication(null);
      setArmedApplication(null);
    }
  }
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [formData, setFormData] = useState<CandidateEditForm>(() => ({
    displayName: initialCandidate.displayName,
    firstName: initialCandidate.firstName,
    lastName: initialCandidate.lastName,
    currentTitle: initialCandidate.currentTitle,
    primaryEmail: initialCandidate.primaryEmail,
    primaryPhone: initialCandidate.primaryPhone,
    status: initialCandidate.status,
    stage: initialCandidate.stage,
    source: initialCandidate.source,
    owner: initialCandidate.owner,
    paycomPersonId: initialCandidate.paycomPersonId
  }));

  // Sync local state when server data refreshes (e.g. after a document add/delete)
  useEffect(() => {
    setCandidate(initialCandidate);
  }, [initialCandidate]);

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/candidates/${initialCandidate.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || "Failed to update candidate");
      }
      const updated = await response.json();
      setCandidate(updated);
      setIsEditing(false);
      setSuccess("Candidate updated.");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      setTimeout(() => setError(null), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      displayName: candidate.displayName,
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      currentTitle: candidate.currentTitle,
      primaryEmail: candidate.primaryEmail,
      primaryPhone: candidate.primaryPhone,
      status: candidate.status,
      stage: candidate.stage,
      source: candidate.source,
      owner: candidate.owner,
      paycomPersonId: candidate.paycomPersonId
    });
    setIsEditing(false);
    setError(null);
  };

  const tabs: Array<{ id: ProfileTab; label: string; icon: typeof FileText; count: number }> = [
    { id: "documents", label: "Documents", icon: FileText, count: candidate.files.length },
    { id: "applications", label: "Applied to", icon: Briefcase, count: candidate.applications.length },
    ...(canSeeOffers
      ? [{ id: "offers" as const, label: "Offers", icon: FileSignature, count: candidate.applications.filter((a) => (a.offerStatus ?? "NONE") !== "NONE").length }]
      : []),
    { id: "notes", label: "Notes", icon: StickyNote, count: candidate.notes.length },
    { id: "interviews", label: "Interviews", icon: CalendarClock, count: candidate.interviews.length },
    { id: "timeline", label: "Timeline", icon: Clock, count: candidate.timeline.length },
    { id: "communications", label: "Communication", icon: Mail, count: candidate.communicationCount },
    { id: "summary", label: "AI summary", icon: Sparkles, count: candidate.aiSummary ? 1 : 0 },
    { id: "travel", label: "Travel", icon: Plane, count: travelTrips.length },
    // Sits next to Travel because that is what it summarises. The count is what
    // is OUTSTANDING, not how many trips exist — a tab reading 3 when everything
    // is done would be noise, and this one is meant to be a nudge.
    // Travel steps still open, plus the pre-offer (PRD) steps still at To do.
    { id: "checklists", label: "Checklists", icon: ClipboardList, count: (travelRollup?.totals.outstanding ?? 0) + preHireOutstanding },
    { id: "activity", label: "Activity", icon: History, count: candidate.activity.length }
  ];


  // Hoisted out of the JSX and memoized so EditableGrid receives a stable array.
  // As an inline literal it was a brand-new array on every re-render, and this
  // component re-renders on a TIMER — the save/error toasts clear themselves via
  // setTimeout — so an admin's saved Documents layout used to rearrange itself a
  // few seconds after every save. It only depends on the candidate record.
  const documentPanels: EditablePanel[] = useMemo(
    () => [
      {
        id: "doc-viewer",
        title: "Documents",
        node: (
          <div className="h-full overflow-auto [&>*]:min-h-full">
            <CandidateDocuments candidateId={candidate.id} files={candidate.files} />
          </div>
        )
      },
      {
        id: "flight",
        fit: true,
        title: "Flight profile",
        node: (
          <div className="h-full overflow-auto [&>*]:min-h-full">
            <FlightProfilePanel candidateId={candidate.id} metrics={candidate.metrics} hasDocuments={candidate.files.length > 0} />
          </div>
        )
      },
      {
        id: "checklist",
        fit: true,
        title: "Document checklist",
        node: (
          <div className="h-full overflow-auto [&>*]:min-h-full">
            <DocumentChecklist files={candidate.files} />
          </div>
        )
      },
      {
        id: "currency",
        fit: true,
        title: "Currency",
        node: (
          <div className="h-full overflow-auto [&>*]:min-h-full">
            <CurrencyPanel files={candidate.files} />
          </div>
        )
      },
      {
        id: "proscons",
        fit: true,
        title: "Pros & cons",
        node: (
          <div className="h-full overflow-auto [&>*]:min-h-full">
            <ProConPanel candidateId={candidate.id} initialPros={candidate.pros} initialCons={candidate.cons} />
          </div>
        )
      }
    ],
    [candidate]
  );

  // Memoized for the same reason as the panels: EditableGrid re-runs its layout
  // init when this array's identity changes.
  const boardLayout = useMemo(() => withoutRetiredPanels(savedLayout), [savedLayout]);

  return (
    <div className="space-y-4 px-3 py-3 sm:px-5 sm:py-5 lg:px-8">
      {error && <div className="rounded border border-red-500/30 bg-red-50 dark:bg-red-500/15 p-3 text-sm text-red-700 dark:text-red-300">{error}</div>}
      {success && <div className="rounded border border-green-500/30 bg-green-50 dark:bg-emerald-500/15 p-3 text-sm text-green-700 dark:text-emerald-300">{success}</div>}

      {/* Header */}
      <section className="rounded bg-white p-4 shadow-panel ring-1 ring-brand-lea/10 sm:p-5 dark:bg-brand-panel dark:ring-white/10">
        {/* A real target, not bare words. As a plain text link the clickable area
            was exactly the width of the letters, so a near-miss did nothing and
            read as the link being broken — the last open piece of the "Back to
            candidates feels broken" report. Now it is a padded, bordered box
            that highlights on hover, so where to click is visible before you
            click and anywhere inside it works. NO negative margin: it used to
            pull the box 8.75px left so its text lined up with the content
            below, which left it 9px from the card edge while Search sat 18px
            from the other edge. His ask, Oct 26: the same distance on both
            sides. */}
        {/* Back link and search share one row. The search is here, on the row you
            already look at to leave the page, because leaving to search was the
            whole problem: looking up a second person meant back, retype, open.
            Now the name goes straight in from here.

            Kept to ONE row and no taller than the back link, deliberately — this
            page already spends a lot of height on chrome before any of the actual
            record, and a search strip is not worth pushing the person further
            down the screen. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/candidates"
            className="inline-flex items-center gap-1.5 rounded border border-brand-lea/15 px-2.5 py-1.5 text-xs font-semibold text-brand-eden transition hover:border-brand-gold hover:bg-brand-gold/10 hover:text-brand-lea hover:shadow-glow dark:border-white/10 dark:text-slate-300 dark:hover:bg-brand-gold/15 dark:hover:text-slate-100"
          >
            ← Back to candidates
            {/* The click already worked before this existed — what was missing
                was any sign of it. See the component doc. */}
            <LinkPendingIndicator />
          </Link>
          <CandidateSearchBox
            tone="light"
            placeholder="Search another candidate…"
            className="w-full sm:w-[22rem]"
          />
        </div>
        <div className="mt-3 flex flex-wrap items-start gap-3 sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-sweet/25 text-base font-semibold sm:h-14 sm:w-14 sm:text-lg text-brand-lea dark:text-slate-100">
            {initials(candidate.displayName) || "?"}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-xl font-semibold text-brand-lea sm:text-2xl dark:text-slate-100">{candidate.displayName}</h1>
            <p className="mt-1 text-xs font-semibold text-brand-grey dark:text-slate-400">
              {[candidate.currentTitle, candidate.stage].filter(Boolean).join(" · ") || "No title recorded"}
            </p>
            <CandidateTagEditor
              candidateId={candidate.id}
              chips={candidate.tagChips}
              canEdit={canEdit}
              onChange={(chips) =>
                setCandidate({ ...candidate, tagChips: chips, tags: chips.map((c) => c.label) })
              }
            />
          </div>
          {/* On a phone this row goes under the name instead of beside it. Beside
              it, the name column was squeezed to ~120px, so the name broke onto
              two lines and "Show historical tags" onto three (Aimee, Nov 13). */}
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <PaycomLinkControl candidateId={candidate.id} paycomLink={candidate.paycomLink} canEdit={canEdit} />
            <span
              className={clsx("rounded px-3 py-1 text-xs font-semibold", candidateStatusPillClass(candidate.status))}
            >
              {candidateStatusLabel(candidate.status)}
            </span>
            <button
              onClick={() => (isEditing ? handleCancel() : setIsEditing(true))}
              disabled={isSaving}
              className="rounded bg-brand-gold px-4 py-2 text-sm font-semibold text-brand-black transition hover:bg-brand-gold/90 disabled:opacity-50 dark:text-slate-100"
            >
              {isEditing ? "Cancel" : "Edit"}
            </button>
            {/* Test-data teardown — admin only, and only for a TEST-tagged record. */}
            {canDelete && !isEditing && isTestTagged(candidate.tags) && (
              <DeleteCandidateButton
                candidateId={candidate.id}
                candidateName={candidate.displayName}
                hasHire={Boolean(candidate.preOnboarding.hireId)}
              />
            )}
          </div>
        </div>
        {/* Option C, chosen Oct 26 (feedback cmvpu6z6r): contact and the old
            Record box as one strip in the header, so they show on EVERY tab.
            Both used to be boxes on the Documents board and vanished on Notes,
            Interviews and the rest. */}
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-brand-lea/10 pt-3 sm:grid-cols-3 xl:grid-cols-6 dark:border-white/10">
          {[
            { label: "Email", value: <span className="break-words">{candidate.primaryEmail ?? "No email"}</span> },
            { label: "Phone", value: <PhoneNumber value={candidate.primaryPhone} empty="No phone" /> },
            { label: "Owner", value: candidate.owner ?? "Unassigned" },
            { label: "Source", value: candidate.source ?? "Not recorded" },
            { label: "Created", value: formatDate(candidate.createdAt) },
            { label: "Updated", value: formatDate(candidate.updatedAt) }
          ].map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className={labelClass}>{f.label}</dt>
              <dd className="mt-0.5 text-xs font-semibold text-brand-lea dark:text-slate-100">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Historical Candidate Archive — match banner (Jazz history present) */}
      {!isEditing && candidate.isHistorical && candidate.historicalMatch && (
        <HistoricalMatchPanel
          match={candidate.historicalMatch}
          jazzCandidateNumber={candidate.jazzCandidateNumber}
          onViewTimeline={() => setActiveTab("timeline")}
        />
      )}

      {/* New candidate ↔ separate historical (Jazz) profile — view / merge / dismiss */}
      {!isEditing && candidate.linkedHistorical && (
        <LinkedHistoricalPanel keepId={candidate.id} link={candidate.linkedHistorical} canEdit={canEdit} />
      )}

      {/* Move to pre-onboarding — link once moved; otherwise only on live candidates */}
      {!isEditing &&
        (candidate.preOnboarding.hireId ||
          (candidate.status !== "ARCHIVED" && candidate.status !== "MERGED")) && (
          <MoveToPreOnboardingPanel candidate={candidate} canEdit={canEdit} />
        )}

      {isEditing ? (
        /* Edit form */
        <section className="rounded bg-white p-5 shadow-panel ring-1 ring-brand-lea/10 dark:bg-brand-panel dark:ring-white/10">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-gold">Edit candidate</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Display name</label>
              <input value={formData.displayName} onChange={(e) => setFormData({ ...formData, displayName: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Current title</label>
              <input value={formData.currentTitle ?? ""} onChange={(e) => setFormData({ ...formData, currentTitle: e.target.value || null })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>First name</label>
              <input value={formData.firstName ?? ""} onChange={(e) => setFormData({ ...formData, firstName: e.target.value || null })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Last name</label>
              <input value={formData.lastName ?? ""} onChange={(e) => setFormData({ ...formData, lastName: e.target.value || null })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Email</label>
              <input type="email" value={formData.primaryEmail ?? ""} onChange={(e) => setFormData({ ...formData, primaryEmail: e.target.value || null })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input
                type="tel"
                value={formData.primaryPhone ?? ""}
                placeholder="111.111.1111"
                onChange={(e) => setFormData({ ...formData, primaryPhone: e.target.value || null })}
                onBlur={(e) => setFormData({ ...formData, primaryPhone: formatPhoneInput(e.target.value) || null })}
                className={inputClass}
              />
              <PhoneInputError value={formData.primaryPhone} />
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className={inputClass}>
                {/* Hired / Former employee are set automatically from the linked
                    employee record (lib/candidates/hire-lifecycle.ts), and can
                    still be picked by hand. A stored value not on the list is kept
                    as its own option so opening this never rewrites it. */}
                {CANDIDATE_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
                {formData.status && !CANDIDATE_STATUS_OPTIONS.some((o) => o.value === formData.status) && (
                  <option value={formData.status}>{candidateStatusLabel(formData.status)}</option>
                )}
              </select>
            </div>
            <div>
              <label className={labelClass}>Stage</label>
              {/* A picked list, not a free-text box — typing this field is how
                  the pipeline ended up with one-off stages nothing can filter
                  on. The candidate's existing stage is always among the options
                  (stageOptionsFor adds it under "Current" when it is not one of
                  ours), so opening this can never rewrite an imported value. */}
              <select
                value={formData.stage ?? ""}
                onChange={(e) => setFormData({ ...formData, stage: e.target.value || null })}
                className={inputClass}
              >
                <option value="">No stage</option>
                {stageOptionsFor(formData.stage).map((group) => (
                  <optgroup key={group.group} label={group.group}>
                    {group.values.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Owner</label>
              <input value={formData.owner ?? ""} onChange={(e) => setFormData({ ...formData, owner: e.target.value || null })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Source</label>
              <input value={formData.source ?? ""} onChange={(e) => setFormData({ ...formData, source: e.target.value || null })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Paycom ID</label>
              <input
                value={formData.paycomPersonId ?? ""}
                inputMode="numeric"
                placeholder="e.g. 320080"
                onChange={(e) => setFormData({ ...formData, paycomPersonId: e.target.value || null })}
                className={inputClass}
              />
              {/* Paycom quotes this in its Offer Accepted emails and it is the only
                  EXACT key we get for a person — matching on name is what made the
                  duplicates. Nothing can read it yet; it is stored now so the
                  inbound Paycom automation has something real to match on later. */}
              <p className="mt-1 text-[11px] text-brand-grey dark:text-slate-400">
                From Paycom. Lets us match their Paycom emails to this person exactly.
              </p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving…" : "Save changes"}
            </Button>
            <button onClick={handleCancel} disabled={isSaving} className="rounded border border-brand-lea/20 px-4 py-2 text-sm font-semibold text-brand-lea hover:bg-brand-cloudDancer/30 dark:border-white/10 dark:text-slate-100 dark:bg-white/5">
              Cancel
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Profile tabs */}
          {/* WRAPS onto a second line rather than scrolling sideways: nine tabs
              are ~760px and a phone has ~310 (always-works-on-mobile; Aimee,
              "you know i hate the sideways scroll bar", Nov 17 2026). */}
          <div className="flex flex-wrap gap-1 border-b border-brand-lea/15 dark:border-white/10">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={clsx(
                    "flex shrink-0 flex-col items-center gap-0.5 border-b-2 px-2.5 py-1.5 text-xs font-semibold leading-tight transition hover:shadow-glow",
                    active ? "border-brand-lea text-brand-lea" : "border-transparent text-brand-grey hover:text-brand-lea dark:text-slate-400"
                  )}
                >
                  <span className="flex items-center gap-1">
                    <Icon className="h-4 w-4" />
                    <span className="text-[10px] font-bold tabular-nums">{tab.count}</span>
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Documents tab — the same boxes as before, now a resizable board (Edit layout) */}
          {activeTab === "documents" && (
            <EditableGrid
              pageKey="candidate-profile"
              canEdit={canEdit}
              savedLayout={boardLayout}
              savedWidgets={savedWidgets}
              defaultLayout={PROFILE_DEFAULT_LAYOUT}
              panels={documentPanels}
            />
          )}

          {/* Applications tab */}
          {activeTab === "applications" && (
            <section className="rounded bg-white p-4 shadow-panel ring-1 ring-brand-lea/10 dark:bg-brand-panel dark:ring-white/10">
              {/* Every source they gave, across every application - his rule, Sep 29:
                  "if someone lists more than one source we need to note all of them".
                  Tidy names from Reports > Sources; each card below says which. */}
              <p className="mb-3 text-sm text-brand-grey dark:text-slate-400">
                How they found us:{" "}
                {candidate.foundUs.length ? (
                  candidate.foundUs.map((f, i) => (
                    <span key={f.name}>
                      {i ? ", " : ""}
                      <span className="font-semibold text-brand-lea dark:text-slate-100">{f.name}</span>
                      {f.first || f.times > 1
                        ? ` (${[f.first ? formatMonthYear(f.first) : null, f.times > 1 ? `${f.times} applications` : null].filter(Boolean).join(", ")})`
                        : ""}
                    </span>
                  ))
                ) : (
                  <span>not recorded</span>
                )}{" "}
                <Link href="/reports/hiring/sources" className="text-xs font-semibold text-brand-eden underline-offset-2 hover:underline dark:text-slate-300">
                  all sources →
                </Link>
              </p>
              {/* Link to a job right here — no detour to the Jobs page. Once linked,
                  the offer for it can be worked on the Offers tab. */}
              {canEdit && (
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-xs text-brand-grey dark:text-slate-400">Jobs this candidate has applied to or been linked to.</p>
                  <AddJobToCandidate candidateId={candidate.id} canCreateJob={canCreateJob} />
                </div>
              )}
              {applicationError && (
                <p className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  {applicationError}
                </p>
              )}
              <div className="space-y-2">
                {applicationsNewestFirst.length > 0 ? (
                  applicationsNewestFirst.map((application) => (
                    <div key={application.id} className="rounded border border-brand-lea/10 bg-brand-cloudDancer/45 p-3 dark:border-white/10 dark:bg-white/5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          {application.job ? (
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              <Link href={`/recruiting-jobs?id=${application.job.id}`} className="font-semibold text-brand-lea hover:text-brand-eden dark:text-slate-100">
                                {application.job.title}
                              </Link>
                              {/* An imported application linked by hand keeps Paycom's
                                  own wording in view, so the link can be checked
                                  against what the person actually applied for. */}
                              {application.sourceApplicationId && application.historicalJobTitle && application.historicalJobTitle !== application.job.title ? (
                                <span className="text-xs text-brand-grey dark:text-slate-400">Paycom: {application.historicalJobTitle}</span>
                              ) : null}
                              {application.sourceApplicationId ? (
                                <UnlinkApplicationJob applicationId={application.id} candidateId={candidate.id} canEdit={canEdit} />
                              ) : null}
                            </div>
                          ) : (
                            // WHAT THEY APPLIED FOR, not "Unlinked job". Her words
                            // (feedback cmubt2fgb, Sep 21): "i really need to know
                            // what jobs the candidate has applied to before. this info
                            // is pretty useless." The title was on every imported row
                            // all along; only the job LINK was missing.
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="font-semibold text-brand-lea dark:text-slate-100">
                                {application.historicalJobTitle ?? "Job not recorded"}
                              </span>
                              <span className="rounded border border-brand-lea/15 bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-grey dark:border-white/10 dark:bg-brand-panel dark:text-slate-400">
                                Not linked to a job here
                              </span>
                            </div>
                          )}
                          {/* The STATUS is no longer part of this line, because it
                              is now editable directly below — printing it twice
                              would repeat itself the way the candidates list used
                              to say "Hired" under a Hired pill. WHEN they applied is
                              on it now: "applied to before" is a question about
                              time as much as about which job. */}
                          <div className="mt-1 text-xs text-brand-grey dark:text-slate-400">
                            {[
                              application.stage,
                              application.job?.location,
                              // appliedAt holds BOTH kinds of date: a calendar day at UTC
                              // midnight on imported rows, a real moment on rows made
                              // in the app. formatMixedDay reads each the right way;
                              // formatDate would put an import on the day before.
                              application.appliedAt ? `Applied ${formatMixedDay(application.appliedAt)}` : null,
                              application.sourceApplicationId ? `Paycom application ${application.sourceApplicationId}` : null
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                          {application.foundVia.length || application.referralName ? (
                            <div className="mt-0.5 text-xs text-brand-grey dark:text-slate-400">
                              {application.foundVia.map((f, i) => (
                                <span key={f.name} title={f.spelled ? `Paycom spelled it "${f.spelled}"` : undefined}>
                                  {i ? " · " : ""}
                                  {f.how === "Said" ? "Said " : "Arrived from "}
                                  <span className="font-semibold text-brand-lea dark:text-slate-200">{f.name}</span>
                                </span>
                              ))}
                              {application.referralName ? `${application.foundVia.length ? " · " : ""}Referred by ${application.referralName}` : null}
                            </div>
                          ) : null}
                          {!application.job ? (
                            <LinkApplicationJob
                              applicationId={application.id}
                              candidateId={candidate.id}
                              suggestions={jobSuggestions[application.id] ?? []}
                              canEdit={canEdit}
                            />
                          ) : null}
                          {/* Mark this application hired, rejected or saved for
                              later without leaving the person's own page. */}
                          <ApplicationStatusPicker
                            applicationId={application.id}
                            candidateId={candidate.id}
                            value={application.status ?? null}
                            canEdit={canEdit}
                          />
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {application.pilotRequirement ? (
                            <Link href={`/pilot-requirements?id=${application.pilotRequirement.id}`} className="rounded bg-brand-sweet/25 px-2 py-1 text-[11px] font-semibold text-brand-lea dark:text-slate-100">
                              {application.pilotRequirement.title}
                            </Link>
                          ) : null}
                          {/* Undo a job linked by mistake. Not offered once the
                              application has real offer progress on it — see
                              the route for why: deleting it would silently
                              throw that progress away too. */}
                          {canEdit && (application.offerStatus ?? "NONE") === "NONE" && (
                            <button
                              onClick={() =>
                                armedApplication === application.id ? removeApplication(application.id) : setArmedApplication(application.id)
                              }
                              onBlur={() => setArmedApplication((cur) => (cur === application.id ? null : cur))}
                              disabled={removingApplication === application.id}
                              aria-label={armedApplication === application.id ? `Confirm removing the link to ${application.job?.title ?? "this job"}` : `Remove the link to ${application.job?.title ?? "this job"}`}
                              className={clsx(
                                "shrink-0 rounded p-1 transition disabled:opacity-40",
                                armedApplication === application.id
                                  ? "bg-red-600 text-white"
                                  : "text-brand-grey hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-300"
                              )}
                              title={armedApplication === application.id ? "Click again to remove" : "Remove this job link"}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* The offer for this application lives on the Offers tab —
                          keep this tab about which jobs they applied to. */}
                      {(application.offerStatus ?? "NONE") !== "NONE" && (
                        <button
                          onClick={() => setActiveTab("offers")}
                          className="mt-1 text-[11px] font-semibold text-brand-eden underline-offset-2 hover:underline dark:text-brand-sweet"
                        >
                          {offerStatusLabel(application.offerStatus)} — manage in Offers →
                        </button>
                      )}
                      {application.questionnaire.length > 0 && (
                        <div className="mt-2">
                          <button
                            onClick={() => setOpenApp(openApp === application.id ? null : application.id)}
                            className="text-xs font-semibold text-brand-eden transition hover:text-brand-lea dark:text-slate-300"
                          >
                            {openApp === application.id ? "Hide" : "Show"} questionnaire ({application.questionnaire.length})
                          </button>
                          {openApp === application.id && (
                            <dl className="mt-2 space-y-2 border-t border-brand-lea/10 pt-2 dark:border-white/10">
                              {application.questionnaire.map((q, idx) => (
                                <div key={idx}>
                                  <dt className="text-xs font-semibold text-brand-lea dark:text-slate-200">{q.question}</dt>
                                  <dd className="whitespace-pre-wrap text-xs text-brand-grey dark:text-slate-400">{q.answer || "—"}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <EmptyState title="No applications yet" detail={canEdit ? "Use “Link to a job” above to attach this candidate to a role — then work the offer on the Offers tab." : "Application history appears here after imports or manual linking."} />
                )}
              </div>
            </section>
          )}

          {/* Offers tab — one place to work every offer, per job. An offer is the
              last act of recruiting, so it gets its own home rather than hiding
              inside the application list. */}
          {activeTab === "offers" && canSeeOffers && (
            <section className="rounded bg-white p-4 shadow-panel ring-1 ring-brand-lea/10 dark:bg-brand-panel dark:ring-white/10">
              <div className="space-y-3">
                {candidate.applications.length > 0 ? (
                  candidate.applications.map((application) => (
                    <div key={application.id} className="rounded border border-brand-lea/10 bg-brand-cloudDancer/45 p-3 dark:border-white/10 dark:bg-white/5">
                      {application.job ? (
                        <Link href={`/recruiting-jobs?id=${application.job.id}`} className="font-semibold text-brand-lea hover:text-brand-eden dark:text-slate-100">
                          {application.job.title}
                        </Link>
                      ) : (
                        <div className="font-semibold text-brand-lea dark:text-slate-100">
                          {application.historicalJobTitle ?? "Job not recorded"}
                          <span className="ml-2 text-xs font-normal text-brand-grey dark:text-slate-400">not linked to a job here</span>
                        </div>
                      )}
                      <OfferControl application={application} canEdit={canEdit} />
                    </div>
                  ))
                ) : (
                  <EmptyState title="No applications to offer against" detail={canEdit ? "An offer is made for a specific job. Open the “Applied to” tab and use “Link to a job” to attach one, then come back here to work the offer." : "An offer is made for a specific job. Once this candidate is linked to a role, its offer appears here."} />
                )}
              </div>
            </section>
          )}

          {/* Notes tab */}
          {activeTab === "notes" && (
            <CandidateNotes
              candidateId={candidate.id}
              initialNotes={candidate.notes}
              people={team}
              interviewWriteUps={candidate.interviews}
              viewerIsHr={viewerIsHr}
            />
          )}

          {/* Timeline tab — unified candidate lifecycle (live + historical) */}
          {activeTab === "timeline" && <CandidateTimeline events={candidate.timeline} />}

          {/* Communication history tab — archived email/messages */}
          {activeTab === "communications" && (
            <CandidateCommunications communications={candidate.communications} total={candidate.communicationCount} />
          )}

          {/* AI summary tab */}
          {activeTab === "summary" && (
            <AiSummaryCard candidateId={candidate.id} summary={candidate.aiSummary} isHistorical={candidate.isHistorical} canEdit={canEdit} />
          )}

          {/* Travel tab — pre-hire fly-outs and any other travel for this candidate */}
          {activeTab === "travel" && (
            <TravelPanel subjectType="candidate" subjectId={candidate.id} initialTrips={travelTrips} loyalty={travelLoyalty} />
          )}

          {/* Activity tab */}
          {/* Checklists — what is still outstanding on this person's trips.
              The same information existed only inside each trip's own panel on
              the Travel tab, so answering "is anything left for them?" meant
              expanding every trip. Shares the Travel page's roll-up component,
              so the two can never disagree. */}
          {/* The pre-offer steps (the PRD section) lead, because they come first
              in time: they are worked before an offer, and a trip usually comes
              after one. */}
          {activeTab === "checklists" && (
            <div className="space-y-4">
              {preHire ? (
                <PreHireChecklistPanel
                  candidateId={candidate.id}
                  view={preHire}
                  canEdit={canEdit}
                  onOutstandingChange={setPreHireOutstanding}
                />
              ) : null}
              {travelRollup && travelRollup.totals.trips > 0 ? (
                <TravelChecklistRollupPanel rollup={travelRollup} />
              ) : (
                <EmptyState
                  title="No trips to check off"
                  detail="Trip checklists come from this candidate's travel. Add a trip on the Travel tab and its checklist will show up here."
                />
              )}
            </div>
          )}

          {activeTab === "activity" && <CandidateActivityTimeline items={candidate.activity} />}

          {/* Interviews tab — write-ups pasted in after the fact, since
              interviews are still run in Paycom. */}
          {activeTab === "interviews" && (
            <InterviewWriteUp
              candidateId={candidate.id}
              interviews={candidate.interviews}
              people={interviewers ?? team}
              me={me}
              canEdit={canEdit}
              canAnnotate={canAnnotate}
            />
          )}
        </>
      )}
    </div>
  );
}
