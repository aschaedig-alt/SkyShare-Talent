"use client";

import { EDITABLE_MODULES, MODULE_LABELS, TOGGLEABLE_MODULES } from "@/lib/auth/scoping-options";
import type { AccessLevel, ModuleId } from "@/lib/navigation/modules";
import type { UserModuleOverrides } from "@/lib/auth/user-module-access";

type ModuleAccessTogglesProps = {
  // null means "follow the role policy" — the state every existing account is in.
  value: UserModuleOverrides | null;
  onChange: (next: UserModuleOverrides | null) => void;
  /**
   * What this person's ROLE gives them today, area by area. Switching the custom
   * panel on starts from this, so ticking the box changes nothing until a button is
   * changed. It used to start from "Candidates only", which read as the editor
   * forgetting what somebody had (Aimee, Nov 30 2026).
   */
  startingPoint: UserModuleOverrides;
  disabled?: boolean;
};

type Choice = "OFF" | "VIEW" | "EDIT";

function choiceOf(level: AccessLevel | undefined): Choice {
  if (!level || level === "HIDDEN") return "OFF";
  if (level === "EDIT" || level === "FULL_ACCESS") return "EDIT";
  return "VIEW";
}

const segBase =
  "px-2.5 py-1 text-[11.5px] font-semibold transition border-l border-brand-lea/15 first:border-l-0 dark:border-white/10";
const segOn = "bg-brand-lea text-white shadow-[inset_0_-2px_0_#eaaa00] dark:bg-brand-gold dark:text-brand-black dark:shadow-none";
const segOff =
  "bg-white text-brand-lea hover:bg-brand-gold/10 dark:bg-[#13293f] dark:text-slate-100 dark:hover:bg-brand-gold/15";
const segDisabled = "cursor-not-allowed bg-slate-50 text-slate-300 dark:bg-white/5 dark:text-slate-600";

// Per-user module access, layered over the workspace Module Visibility policy.
//
// The workspace policy is per-ROLE, so narrowing it to contain one person narrows
// it for everyone sharing that role. These buttons apply to ONE account.
//
// Each area is Off, View or Edit. Edit is offered only on the areas in
// EDITABLE_MODULES, where the grant has been wired through the API gate and every
// route behind it checked for private data (lib/auth/scoping-options.ts). Edit
// NEVER changes what somebody can read: interview notes, scorecards, manager
// reviews and private HR notes stay decided by role, department, the Executive and
// HR-team switches and the candidate allowlist, none of which this touches.
export function ModuleAccessToggles({ value, onChange, startingPoint, disabled = false }: ModuleAccessTogglesProps) {
  const custom = value !== null;

  function set(moduleId: ModuleId, choice: Choice) {
    if (!value) return;
    onChange({
      ...value,
      [moduleId]:
        choice === "OFF"
          ? { accessLevel: "HIDDEN", showInSidebar: false }
          : { accessLevel: choice === "EDIT" ? "EDIT" : "VIEW_ONLY", showInSidebar: true }
    });
  }

  const onCount = value ? TOGGLEABLE_MODULES.filter((m) => choiceOf(value[m]?.accessLevel) !== "OFF").length : 0;
  const editCount = value
    ? TOGGLEABLE_MODULES.filter((m) => EDITABLE_MODULES.includes(m) && choiceOf(value[m]?.accessLevel) === "EDIT").length
    : 0;

  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2 text-xs text-brand-grey dark:text-slate-400">
        <input
          type="checkbox"
          checked={custom}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? { ...startingPoint } : null)}
          className="mt-0.5"
        />
        <span>
          <span className="font-semibold text-brand-lea dark:text-slate-100">Choose which areas this person can open</span>
          <span className="mt-0.5 block">
            Off, they get whatever their role gets. On, each area is set below — for this account only, without changing
            anybody else with the same role. It starts from what their role gives them now.
          </span>
        </span>
      </label>

      {custom && (
        <div className="rounded border border-brand-lea/10 bg-brand-cloudDancer/30 p-3 dark:border-white/10 dark:bg-white/5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-grey dark:text-slate-400">
              {onCount} of {TOGGLEABLE_MODULES.length} areas on{editCount ? ` · ${editCount} can edit` : ""}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                const next: UserModuleOverrides = {};
                for (const moduleId of TOGGLEABLE_MODULES) {
                  next[moduleId] = { accessLevel: "HIDDEN", showInSidebar: false };
                }
                onChange(next);
              }}
              className="rounded border border-brand-lea/20 px-2 py-0.5 text-[11px] font-semibold text-brand-lea transition hover:bg-brand-gold/10 disabled:opacity-50 dark:border-white/10 dark:text-slate-100"
            >
              Turn all off
            </button>
          </div>

          <div className="space-y-0.5">
            {TOGGLEABLE_MODULES.map((moduleId) => {
              const current = choiceOf(value?.[moduleId]?.accessLevel);
              // Edit is offered where a per-person grant is wired (EDITABLE_MODULES), and
              // also wherever this person's ROLE already gives edit - the workspace
              // policy hands hiring managers Edit on Candidates, Calendar and more - so
              // an admin can keep what the role gives after switching to View.
              const editable = EDITABLE_MODULES.includes(moduleId) || choiceOf(startingPoint[moduleId]?.accessLevel) === "EDIT";
              return (
                <div
                  key={moduleId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded px-1.5 py-1 transition hover:bg-brand-gold/10"
                >
                  <span className="min-w-0 text-xs text-brand-lea dark:text-slate-200">{MODULE_LABELS[moduleId]}</span>
                  <span
                    role="radiogroup"
                    aria-label={`${MODULE_LABELS[moduleId]} access`}
                    className="inline-flex shrink-0 overflow-hidden rounded border border-brand-lea/20 dark:border-white/15"
                  >
                    {(["OFF", "VIEW", "EDIT"] as const).map((choice) => {
                      const blocked = choice === "EDIT" && !editable && current !== "EDIT";
                      return (
                        <button
                          key={choice}
                          type="button"
                          role="radio"
                          aria-checked={current === choice}
                          disabled={disabled || blocked}
                          title={blocked ? "View only for now - a per-person Edit is not available on this area yet" : undefined}
                          onClick={() => set(moduleId, choice)}
                          className={`${segBase} ${current === choice ? segOn : blocked ? segDisabled : segOff}`}
                        >
                          {choice === "OFF" ? "Off" : choice === "VIEW" ? "View" : "Edit"}
                        </button>
                      );
                    })}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="mt-2 text-[11px] leading-4 text-brand-grey dark:text-slate-400">
            A per-person Edit is available on Events for now (career fairs, company events, the party store). Elsewhere,
            Edit is offered only where their role already has it. Edit never widens what they can READ: interview notes, scorecards,
            manager reviews and private HR notes stay governed by the department, Executive and HR-team settings and the
            candidate list above. Settings stays admin-only. Turning an area off hides its pages AND refuses its API
            routes for this account, so a saved link will not get round it.
          </p>
        </div>
      )}
    </div>
  );
}
