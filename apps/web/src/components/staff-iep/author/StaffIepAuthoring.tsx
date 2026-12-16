"use client";

/**
 * W4 §6.4 — Authoring at `/staff/iep/:learnerId/edit`, over the CANONICAL
 * authoring plane (investigated per the build order: the legacy
 * `IepCreateWizard` writes through `/api/iep/create` into the web-local
 * Living-IEP tables — retired with a typed 410 at cutover — while iep-svc's
 * draft-section routes are the plane that writes canonically; this screen
 * uses THOSE):
 *
 *   - Present levels: `GET/POST /versions/:id/present-levels`,
 *     `PATCH /present-levels/:id` — real narrative/area editing on the
 *     draft version, every save recomputing the version's content hash.
 *   - Goals: `GET/POST /versions/:id/goals`, `PATCH /goals/:goalId` —
 *     statement / domain / baseline / target, same draft-only contract; the
 *     measurement plan links to the real `GoalMeasurementPlanBuilder`
 *     route.
 *   - Review & submit: the REAL lifecycle transition
 *     (`POST /plans/:id/transition` → `team_review`), validated against the
 *     server's legal-transition whitelist.
 *
 * §3.5 save chip: driven ONLY by real save events — in-flight PATCH/POST →
 * "Saving…", 2xx → "Saved" with the response time, failure → the server's
 * message; a 409 `version_not_draft` flips the whole screen into the real
 * read-only state (§3.4-style banner naming the version's actual state).
 *
 * §6.4 grammar divergences (recorded, all because no real endpoint exists):
 *   - Accommodations / Services / Placement / Transition render READ-ONLY
 *     from the version's assembled content — iep-svc ships no accommodation
 *     write route, and the placement/transition writes have no reviewed UI
 *     wave yet; no dead edit controls are rendered for them.
 *   - No goal-quality badges ("Measurable"/"Timebound") — no server-side
 *     quality evaluation exists; fabricating one client-side is banned.
 *   - No "Draft from evidence" / "Plain-language check" buttons — agent
 *     drafting lives in the real Agent workspace (linked), and no
 *     plain-language rendering endpoint exists.
 *   - The evidence rail is omitted — goal evidence refs render inline when
 *     the wire carries them; there is no field-scoped evidence read.
 */
import * as React from "react";
import { useDraftVersion } from "./DraftVersion";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  STAFF_FOCUS,
  STAFF_INPUT,
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  StaffChip,
  StaffNotice,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import {
  createGoalObjective,
  getVersion,
  listGoalObjectives,
  type CanonicalVersionDetailWire,
  type CreateGoalObjectiveInput,
  type GoalObjectiveWire,
} from "@/lib/api/iepCanonical";
import type { Result } from "@/lib/contracts/types";
import { LessonSkillPicker } from "./LessonSkillPicker";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { Pill } from "@/components/iep-canonical/Pill";
import { PLAN_TYPE_META } from "@/components/iep-canonical/tokens";
import {
  isCanonicalPlanType,
  PLAN_TYPE_DESCRIPTIONS,
  type CanonicalPlanType,
} from "@/lib/iep/accommodationMapping";
import { usePlanVersions } from "../decide/usePlanVersions";
import { StaffIepPermissionDenied } from "../decide/StaffIepPermissionDenied";
import {
  createPresentLevel,
  createVersionGoal,
  listVersionAccommodations,
  listVersionGoals,
  listVersionPlacements,
  listVersionPresentLevels,
  listVersionServicePrescriptions,
  listVersionTransitionPlans,
  transitionPlan,
  updatePresentLevel,
  updateVersionGoal,
  type AccommodationWire,
  type GoalSkillRefWire,
  type GoalStandardRefWire,
  type PlacementWire,
  type PresentLevelWire,
  type ServicePrescriptionRowWire,
  type TransitionPlanRowWire,
  type VersionGoalWire,
} from "../decide/canonicalWire";
import {
  AccommodationsSection,
  PlacementSection,
  ServicesSection,
  TransitionSection,
} from "./StaffIepDraftSections";

type SectionId =
  | "learnerTeam"
  | "presentLevels"
  | "goals"
  | "accommodations"
  | "services"
  | "placement"
  | "transition"
  | "review";

const SECTIONS: SectionId[] = [
  "learnerTeam",
  "presentLevels",
  "goals",
  "accommodations",
  "services",
  "placement",
  "transition",
  "review",
];

type SaveChip =
  | { state: "idle" }
  | { state: "saving" }
  | { state: "saved"; at: Date }
  | { state: "error"; message: string };

const inputCls = STAFF_INPUT;

/**
 * iep-svc authoring refusals (routes/drafts.ts, lib/iep-actions.ts) that each
 * tell the author what is actually blocking them — never the generic save
 * failure.
 */
const AUTHORING_REFUSAL_KEYS: Readonly<Record<string, string>> = {
  no_plan_head: "refusal.noPlanHead",
  plan_in_force: "refusal.planInForce",
  draft_under_review: "refusal.underReview",
  IEP_CAPABILITY_REQUIRED: "refusal.notAuthorized",
  invalid_skill_refs: "goals.picker.saveError",
  no_goals_on_504_plan: "refusal.noGoalsOn504",
};

export function StaffIepAuthoring({ learnerId, checkVersions = false }: { learnerId: string; checkVersions?: boolean }) {
  const t = useTranslations("staffIep.author.edit");
  const { state, reload } = usePlanVersions(learnerId);

  if (state.status === "loading") return <StaffPage><StaffPageHeader title={t("loading")} /><StaffStateBlock kind="loading" title={t("loading")} /></StaffPage>;
  if (state.status === "not_enabled") return <StaffPage><StaffPageHeader title={t("title", { version: 0 })} /><NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} /></StaffPage>;
  if (state.status === "denied") return <StaffPage><StaffPageHeader title={t("title", { version: 0 })} /><StaffIepPermissionDenied /></StaffPage>;
  if (state.status === "no_plan") return <StaffPage><StaffPageHeader title={t("title", { version: 0 })} /><StaffStateBlock kind="empty" title={t("noPlan")} body={t("noPlanBody")} /></StaffPage>;
  if (state.status === "error") return <StaffPage><StaffPageHeader title={t("title", { version: 0 })} /><StaffStateBlock kind="unavailable" title={t("loadFailed")} body={state.message} retryLabel="Retry" onRetry={reload} /></StaffPage>;

  const version = state.versions[0];
  if (!version) return <StaffPage><StaffPageHeader title={t("noVersion")} /><StaffStateBlock kind="empty" title={t("noVersion")} body={t("noVersionBody")} /></StaffPage>;

  const planType: CanonicalPlanType = isCanonicalPlanType(state.plan.planType) ? state.plan.planType : "iep";

  return (
    <AuthoringBody
      key={checkVersions ? version.id : undefined}
      checkVersions={checkVersions}
      learnerId={learnerId}
      planId={state.plan.id}
      planType={planType}
      lifecycleState={state.plan.lifecycleState}
      versionId={version.id}
      versionNumber={version.versionNumber}
      versionState={version.state}
      onPlanChanged={reload}
    />
  );
}

// Keep visited draft forms in memory only for this version. Unvisited sections
// must not mount or fetch their data early.
function DraftPanel({ enabled, active, children }: {
  enabled: boolean;
  active: boolean;
  children: React.ReactNode;
}) {
  const [visited, setVisited] = React.useState(active);
  React.useEffect(() => {
    if (enabled && active) setVisited(true);
  }, [enabled, active]);
  if (!enabled) return active ? children : null;
  if (!visited && !active) return null;
  return <div hidden={!active} className="[&_button]:min-h-[44px]">{children}</div>;
}

function AuthoringBody({
  checkVersions,
  learnerId,
  planId,
  planType,
  lifecycleState,
  versionId,
  versionNumber,
  versionState,
  onPlanChanged,
}: {
  learnerId: string;
  planId: string;
  planType: CanonicalPlanType;
  lifecycleState: string;
  versionId: string;
  versionNumber: number;
  versionState: string;
  checkVersions: boolean;
  onPlanChanged: () => void;
}) {
  const t = useTranslations("staffIep.author.edit");
  const errorText = useErrorText();
  const [section, setSection] = React.useState<SectionId>("presentLevels");
  const [detail, setDetail] = React.useState<CanonicalVersionDetailWire | null>(null);
  const [presentLevels, setPresentLevels] = React.useState<PresentLevelWire[] | null>(null);
  const [goals, setGoals] = React.useState<VersionGoalWire[] | null>(null);
  const [accommodations, setAccommodations] = React.useState<AccommodationWire[]>([]);
  const [services, setServices] = React.useState<ServicePrescriptionRowWire[]>([]);
  const [placements, setPlacements] = React.useState<PlacementWire[]>([]);
  const [transitionPlans, setTransitionPlans] = React.useState<TransitionPlanRowWire[]>([]);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadMessage, setLoadMessage] = React.useState<string | null>(null);
  const [chip, setChip] = React.useState<SaveChip>({ state: "idle" });
  // Real read-only truth: the wire said the version is not draft — either on
  // load, or via a 409 `version_not_draft` on a save.
  const [frozenState, setFrozenState] = React.useState<string | null>(versionState !== "draft" ? versionState : null);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setLoadState("loading");
    void (async () => {
      const [detailResult, plResult, goalsResult, accomResult, svcResult, plcResult, transResult] = await Promise.all([
        getVersion(versionId),
        listVersionPresentLevels(versionId),
        listVersionGoals(versionId),
        listVersionAccommodations(versionId),
        listVersionServicePrescriptions(versionId),
        listVersionPlacements(versionId),
        listVersionTransitionPlans(versionId),
      ]);
      if (!alive) return;
      if (detailResult.status !== "success" || !detailResult.data) {
        setLoadMessage(detailResult.status === "error" ? (detailResult.error?.message ?? null) : null);
        setLoadState("error");
        return;
      }
      const rawContent = (detailResult.data.content ?? {}) as Record<string, unknown>;
      const fallback = <T,>(key: string): T[] => (Array.isArray(rawContent[key]) ? (rawContent[key] as T[]) : []);
      setDetail(detailResult.data);
      setPresentLevels(plResult.status === "success" ? (plResult.data ?? []) : null);
      setGoals(goalsResult.status === "success" ? (goalsResult.data ?? []) : null);
      setAccommodations(accomResult.status === "success" ? (accomResult.data ?? []) : fallback<AccommodationWire>("accommodations"));
      setServices(svcResult.status === "success" ? (svcResult.data ?? []) : fallback<ServicePrescriptionRowWire>("servicePrescriptions"));
      setPlacements(plcResult.status === "success" ? (plcResult.data ?? []) : fallback<PlacementWire>("placements"));
      setTransitionPlans(transResult.status === "success" ? (transResult.data ?? []) : fallback<TransitionPlanRowWire>("transitionPlans"));
      setLoadState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [versionId, tick]);

  const readOnly = frozenState !== null;

  /** Wraps every real save so the §3.5 chip only ever reflects real events. */
  const runSave = React.useCallback(
    async <T,>(op: () => Promise<{ status: string; data?: T; error?: { code: string; message: string } }>): Promise<T | null> => {
      setChip({ state: "saving" });
      const result = await op();
      if (result.status === "success") {
        setChip({ state: "saved", at: new Date() });
        return (result.data as T) ?? null;
      }
      const code = result.error?.code;
      if (checkVersions && code === "STALE_VERSION") {
        // The affected row owns the alert and recovery action.
        setChip({ state: "idle" });
        return null;
      }
      if (code === "version_not_draft") {
        // The version left draft while we were editing — flip to the real
        // read-only state and re-read.
        setFrozenState("frozen");
        setTick((n) => n + 1);
      }
      const refusal = code ? AUTHORING_REFUSAL_KEYS[code] : undefined;
      setChip({ state: "error", message: refusal ? t(refusal) : errorText(result.error, t("saveFailed")) });
      return null;
    },
    [t, errorText, checkVersions],
  );

  if (loadState === "loading") return <StaffPage><StaffPageHeader title={t("title", { version: versionNumber })} /><StaffStateBlock kind="loading" title={t("loading")} /></StaffPage>;
  if (loadState === "error" || !detail) {
    return <StaffPage width="default"><StaffPageHeader title={t("title", { version: versionNumber })} /><StaffStateBlock kind="unavailable" title={t("loadFailed")} body={loadMessage ?? undefined} retryLabel="Retry" onRetry={() => setTick((n) => n + 1)} /></StaffPage>;
  }

  const content = (detail.content ?? {}) as Record<string, unknown>;
  const sectionRows = (key: string): Record<string, unknown>[] => (Array.isArray(content[key]) ? (content[key] as Record<string, unknown>[]) : []);

  const sectionHasContent: Record<SectionId, boolean> = {
    learnerTeam: true,
    presentLevels: (presentLevels ?? sectionRows("presentLevels")).length > 0,
    goals: (goals ?? []).length > 0,
    accommodations: accommodations.length > 0,
    services: services.length > 0,
    placement: placements.length > 0,
    transition: transitionPlans.length > 0,
    review: true,
  };
  const filledCount = SECTIONS.filter((s) => s !== "learnerTeam" && s !== "review" && sectionHasContent[s]).length;

  return (
    <StaffPage width="wide">
      <StaffPageHeader
        title={t("title", { version: versionNumber })}
        purpose={t("versionState", { state: versionState })}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Pill visual={PLAN_TYPE_META[planType]} />
            <LifecycleStateChip state={lifecycleState} />
          </div>
        }
        actions={
        <div role="status" aria-live="polite">
          {readOnly ? (
            <StaffChip tone="neutral">{t("chip.readOnly")}</StaffChip>
          ) : chip.state === "saving" ? (
            <StaffChip tone="warning">{t("chip.saving")}</StaffChip>
          ) : chip.state === "saved" ? (
            <StaffChip tone="success">
              {t("chip.saved", { time: chip.at.toLocaleTimeString() })}
            </StaffChip>
          ) : chip.state === "error" ? (
            <StaffChip tone="danger">{t("chip.error")}</StaffChip>
          ) : null}
        </div>
        }
      />

      {readOnly && (
        <StaffNotice role="alert" tone="neutral">
          {t("readOnlyBanner", { version: versionNumber, state: frozenState === "frozen" ? t("readOnlyFrozen") : (frozenState ?? "") })}
        </StaffNotice>
      )}
      {chip.state === "error" && (
        <StaffNotice role="alert" tone="danger">
          {chip.message}
        </StaffNotice>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[212px_minmax(0,1fr)]">
        <nav aria-label={t("navLabel")} tabIndex={0} className="min-w-0 overflow-x-auto rounded-card border border-default bg-card p-2 md:self-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-action">
          <div className="px-2 py-1.5 text-xs font-bold text-muted-strong">
            {t("stepOf", { step: SECTIONS.indexOf(section) + 1, total: SECTIONS.length })}
          </div>
          <ul className="flex flex-row gap-1 overflow-x-auto md:flex-col">
            {SECTIONS.map((s, i) => {
              const current = s === section;
              return (
                <li key={s} className="shrink-0">
                  <button
                    type="button"
                    aria-current={current ? "step" : undefined}
                    onClick={() => setSection(s)}
                    className={`${checkVersions ? "min-h-[44px] text-start" : "text-left"} flex w-full items-center gap-2 whitespace-nowrap rounded-input px-2.5 py-2 text-xs ${STAFF_FOCUS} ${
                      current ? "bg-action/10 font-bold text-action" : "font-semibold text-ink-2 hover:bg-surface"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`grid size-5 shrink-0 place-items-center rounded-full text-xs font-extrabold ${
                        current ? "bg-action text-white" : sectionHasContent[s] ? "bg-success/10 text-success" : "bg-default text-ink-2"
                      }`}
                    >
                      {sectionHasContent[s] && !current ? "✓" : i + 1}
                    </span>
                    {t(`sections.${s}`)}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-hairline px-2 pb-1 pt-2 text-xs font-semibold text-muted-strong">
            {t("completeness", { filled: filledCount, total: 6 })}
          </p>
        </nav>

        <main className="min-w-0">
          {section === "learnerTeam" && (
            <LearnerTeamSection learnerId={learnerId} planType={planType} lifecycleState={lifecycleState} />
          )}
          <DraftPanel enabled={checkVersions} active={section === "presentLevels"}>
            <PresentLevelsSection
              checkVersions={checkVersions}
              versionId={versionId}
              rows={presentLevels}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setPresentLevels(next)}
            />
          </DraftPanel>
          <DraftPanel enabled={checkVersions} active={section === "goals"}>
            <GoalsSection
              checkVersions={checkVersions}
              key={`${planId}:${versionId}`}
              planId={planId}
              learnerId={learnerId}
              versionId={versionId}
              planType={planType}
              rows={goals}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setGoals(next)}
            />
          </DraftPanel>
          <DraftPanel enabled={checkVersions} active={section === "accommodations"}>
            <AccommodationsSection
              checkVersions={checkVersions}
              learnerId={learnerId}
              planId={planId}
              planType={planType}
              versionId={versionId}
              rows={accommodations}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setAccommodations(next)}
            />
          </DraftPanel>
          {section === "services" && (
            <ServicesSection
              versionId={versionId}
              rows={services}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setServices(next)}
            />
          )}
          {section === "placement" && (
            <PlacementSection
              versionId={versionId}
              rows={placements}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setPlacements(next)}
            />
          )}
          <DraftPanel enabled={checkVersions} active={section === "transition"}>
            <TransitionSection
              checkVersions={checkVersions}
              versionId={versionId}
              rows={transitionPlans}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setTransitionPlans(next)}
            />
          </DraftPanel>
          {section === "review" && (
            <ReviewSubmitSection
              planId={planId}
              lifecycleState={lifecycleState}
              versionNumber={versionNumber}
              readOnly={readOnly}
              onTransitioned={onPlanChanged}
            />
          )}
        </main>
      </div>
    </StaffPage>
  );
}

/* ------------------------------ Learner & team ----------------------------- */

function LearnerTeamSection({
  learnerId,
  planType,
  lifecycleState,
}: {
  learnerId: string;
  planType: CanonicalPlanType;
  lifecycleState: string;
}) {
  const t = useTranslations("staffIep.author.edit");
  return (
    <div className="rounded-lg border border-default bg-card p-4">
      <h2 className="text-sm font-extrabold text-ink">{t("sections.learnerTeam")}</h2>
      <p className="mt-1.5 text-xs leading-relaxed text-ink-2">{t("learnerTeamBody")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <Pill visual={PLAN_TYPE_META[planType]} />
        <LifecycleStateChip state={lifecycleState} />
      </div>
      <p className="mt-2 text-xs text-ink-2">{PLAN_TYPE_DESCRIPTIONS[planType]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex min-h-[38px] items-center rounded-chip border border-default bg-card px-4 text-xs font-extrabold text-ink-2 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          {t("openOverview")}
        </Link>
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep/agent`}
          className={STAFF_LINK}
        >
          {t("openAgent")}
        </Link>
      </div>
      <p className="mt-3 text-xs font-semibold text-muted">{t("teamReadNote")}</p>
    </div>
  );
}

/* ------------------------------ Present levels ----------------------------- */

function PresentLevelsSection({
  checkVersions = false,
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  checkVersions?: boolean;
  versionId: string;
  rows: PresentLevelWire[] | null;
  readOnly: boolean;
  runSave: <T,>(op: () => Promise<{ status: string; data?: T; error?: { code: string; message: string } }>) => Promise<T | null>;
  onSaved: (rows: PresentLevelWire[]) => void;
}) {
  const version = useDraftVersion(checkVersions, versionId, listVersionPresentLevels);
  const t = useTranslations("staffIep.author.edit.presentLevels");
  const [drafts, setDrafts] = React.useState<Record<string, { area: string; narrative: string }>>({});
  const [adding, setAdding] = React.useState(false);
  const [newArea, setNewArea] = React.useState("");
  const [newNarrative, setNewNarrative] = React.useState("");

  if (rows === null) {
    return <ErrorState title={t("listFailed")} />;
  }

  const draftFor = (row: PresentLevelWire) => drafts[row.id] ?? { area: row.area, narrative: row.narrative };

  const save = async (row: PresentLevelWire) => {
    const draft = draftFor(row);
    const updated = await runSave(() => version.patch(row, (...match) =>
      updatePresentLevel(row.id, { area: draft.area, narrative: draft.narrative }, ...match),
    ));
    if (updated) {
      onSaved(rows.map((r) => (r.id === row.id ? (updated as PresentLevelWire) : r)));
      setDrafts((d) => {
        const next = { ...d };
        delete next[row.id];
        return next;
      });
    }
  };

  const add = async () => {
    if (!newArea.trim() || !newNarrative.trim()) return;
    const created = await runSave(() => createPresentLevel(versionId, { area: newArea.trim(), narrative: newNarrative.trim() }));
    if (created) {
      onSaved([...rows, created as PresentLevelWire]);
      setAdding(false);
      setNewArea("");
      setNewNarrative("");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && !adding && <EmptyState title={t("empty")} body={readOnly ? t("emptyReadOnly") : t("emptyBody")} variant="compact" />}
      {rows.map((row) => {
        const draft = draftFor(row);
        const dirty = draft.area !== row.area || draft.narrative !== row.narrative;
        return (
          <div key={row.id} className="rounded-lg border border-default bg-card p-4">
            {!readOnly && version.notice(row, (fresh) => {
              onSaved(rows.map((item) => item.id === fresh.id ? fresh : item));
              setDrafts((prev) => {
                const next = { ...prev };
                delete next[fresh.id];
                return next;
              });
            })}
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("areaLabel")}</span>
              <input
                value={draft.area}
                readOnly={readOnly}
                onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...draft, area: e.target.value } }))}
                className={inputCls}
              />
            </label>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("narrativeLabel")}</span>
              <textarea
                rows={4}
                value={draft.narrative}
                readOnly={readOnly}
                onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...draft, narrative: e.target.value } }))}
                className={`${inputCls} resize-y leading-relaxed`}
              />
            </label>
            {!readOnly && (
              <button
                type="button"
                disabled={!dirty || version.blocked(row)}
                onClick={() => void save(row)}
                className={`${STAFF_PRIMARY_BUTTON} mt-2.5 text-xs`}
              >
                {t("save")}
              </button>
            )}
          </div>
        );
      })}

      {!readOnly && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-[40px] w-fit items-center rounded-chip border-[1.5px] border-dashed border-subtle bg-card px-4 text-xs font-extrabold text-ink-2 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          {t("add")}
        </button>
      )}
      {!readOnly && adding && (
        <div className="rounded-lg border-[1.5px] border-dashed border-subtle bg-card p-4">
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted">{t("areaLabel")}</span>
            <input value={newArea} onChange={(e) => setNewArea(e.target.value)} className={inputCls} />
          </label>
          <label className="mt-2.5 block">
            <span className="mb-1 block text-xs font-bold text-muted">{t("narrativeLabel")}</span>
            <textarea rows={4} value={newNarrative} onChange={(e) => setNewNarrative(e.target.value)} className={`${inputCls} resize-y leading-relaxed`} />
          </label>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              disabled={!newArea.trim() || !newNarrative.trim()}
              onClick={() => void add()}
              className={`${STAFF_PRIMARY_BUTTON} text-xs`}
            >
              {t("create")}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="inline-flex min-h-[40px] items-center rounded-chip px-3 text-xs font-extrabold text-muted hover:text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------- Goals ---------------------------------- */

function GoalsSection({
  planId,
  learnerId,
  checkVersions = false,
  versionId,
  planType,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  planId: string;
  learnerId: string;
  checkVersions?: boolean;
  versionId: string;
  planType: CanonicalPlanType;
  rows: VersionGoalWire[] | null;
  readOnly: boolean;
  runSave: <T,>(op: () => Promise<{ status: string; data?: T; error?: { code: string; message: string } }>) => Promise<T | null>;
  onSaved: (rows: VersionGoalWire[]) => void;
}) {
  const version = useDraftVersion(checkVersions, versionId, listVersionGoals);
  const t = useTranslations("staffIep.author.edit.goals");
  type GoalDraft = {
    statement: string;
    domain: string;
    baselineStatement: string;
    targetStatement: string;
    standardRefs: GoalStandardRefWire[];
    skillRefs: GoalSkillRefWire[];
    objectivesRequired: boolean;
  };
  const emptyGoalDraft = (): GoalDraft => ({
    statement: "",
    domain: "",
    baselineStatement: "",
    targetStatement: "",
    standardRefs: [],
    skillRefs: [],
    objectivesRequired: false,
  });

  const [drafts, setDrafts] = React.useState<Record<string, GoalDraft>>({});
  const [adding, setAdding] = React.useState(false);
  const [newGoal, setNewGoal] = React.useState<GoalDraft>(emptyGoalDraft);
  const [objectivesByGoal, setObjectivesByGoal] = React.useState<Record<string, GoalObjectiveWire[]>>({});
  const [addingObjectiveFor, setAddingObjectiveFor] = React.useState<string | null>(null);
  const emptyObjective = () => ({ statement: "", criterion: "", targetDate: "", skillRefs: [] as GoalSkillRefWire[] });
  const [objDraft, setObjDraft] = React.useState(emptyObjective);
  const [rejections, setRejections] = React.useState<Record<string, GoalSkillRefWire[] | undefined>>({});

  React.useEffect(() => {
    if (!rows || rows.length === 0) return;
    let alive = true;
    void (async () => {
      const entries = await Promise.all(
        rows.map(async (g) => {
          const r = await listGoalObjectives(g.id);
          return [g.id, r.status === "success" ? (r.data ?? []) : []] as const;
        }),
      );
      if (!alive) return;
      setObjectivesByGoal(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
    };
  }, [rows]);

  if (planType === "section_504") {
    return (
      <StaffNotice role="status" tone="neutral">
        {t("section504Notice")}
      </StaffNotice>
    );
  }

  if (rows === null) return <ErrorState title={t("listFailed")} />;

  const draftFor = (g: VersionGoalWire): GoalDraft =>
    drafts[g.id] ?? {
      statement: g.statement,
      domain: g.domain,
      baselineStatement: g.baselineStatement,
      targetStatement: g.targetStatement,
      standardRefs: g.standardRefs ?? [],
      skillRefs: g.skillRefs ?? [],
      objectivesRequired: g.objectivesRequired ?? false,
    };

  const cleanStandards = (refs: GoalStandardRefWire[]) =>
    refs
      .filter((r) => r.framework.trim() && r.code.trim())
      .map((r) => ({
        framework: r.framework.trim(),
        code: r.code.trim(),
        ...(r.description?.trim() ? { description: r.description.trim() } : {}),
      }));

  // A refusal belongs to the draft that was sent, even if another goal uses the same skill.
  const saveWithSkills = <T,>(row: string, op: () => Promise<Result<T>>) =>
    runSave(async () => {
      const result = await op();
      const invalid = result.error?.details?.invalidSkillRefs;
      let rejected: GoalSkillRefWire[] | undefined;
      if (result.error?.code === "invalid_skill_refs") {
        rejected = Array.isArray(invalid) ? invalid.filter((ref): ref is GoalSkillRefWire =>
          typeof ref?.skillGraphId === "string" && typeof ref?.skillId === "string",
        ) : [];
      }
      setRejections((prev) => ({ ...prev, [row]: rejected }));
      return result;
    });

  const skillPicker = (row: string, refs: GoalSkillRefWire[], update: (refs: GoalSkillRefWire[]) => void) => (
    <LessonSkillPicker
      planId={planId}
      value={refs}
      readOnly={readOnly}
      rejected={rejections[row]}
      onChange={(next) => {
        setRejections((prev) => {
          const remaining = prev[row]?.filter((item) => next.some((ref) =>
            ref.skillGraphId === item.skillGraphId && ref.skillId === item.skillId,
          ));
          return { ...prev, [row]: remaining?.length ? remaining : undefined };
        });
        update(next);
      }}
    />
  );

  const save = async (g: VersionGoalWire) => {
    const draft = draftFor(g);
    const updated = await saveWithSkills(g.id, () =>
      version.patch(g, (...match) => updateVersionGoal(g.id, {
        statement: draft.statement,
        domain: draft.domain,
        baselineStatement: draft.baselineStatement,
        targetStatement: draft.targetStatement,
        standardRefs: cleanStandards(draft.standardRefs),
        skillRefs: draft.skillRefs,
        objectivesRequired: draft.objectivesRequired,
      }, ...match)),
    );
    if (updated) {
      onSaved(rows.map((r) => (r.id === g.id ? (updated as VersionGoalWire) : r)));
      setDrafts((d) => {
        const next = { ...d };
        delete next[g.id];
        return next;
      });
    }
  };

  const add = async () => {
    if (!newGoal.statement.trim() || !newGoal.domain.trim() || !newGoal.baselineStatement.trim() || !newGoal.targetStatement.trim()) return;
    const created = await saveWithSkills("new", () =>
      createVersionGoal(versionId, {
        statement: newGoal.statement,
        domain: newGoal.domain,
        baselineStatement: newGoal.baselineStatement,
        targetStatement: newGoal.targetStatement,
        standardRefs: cleanStandards(newGoal.standardRefs),
        skillRefs: newGoal.skillRefs,
        objectivesRequired: newGoal.objectivesRequired,
      }),
    );
    if (created) {
      onSaved([...rows, created as VersionGoalWire]);
      setAdding(false);
      setNewGoal(emptyGoalDraft());
    }
  };

  const addObjective = async (goalId: string) => {
    if (!objDraft.statement.trim() || !objDraft.criterion.trim()) return;
    const existing = objectivesByGoal[goalId] ?? [];
    const nextSequence = existing.reduce((maxSeq, o) => Math.max(maxSeq, o.sequence), 0) + 1;
    const input: CreateGoalObjectiveInput = {
      statement: objDraft.statement.trim(),
      sequence: nextSequence,
      criterion: objDraft.criterion.trim(),
      targetDate: objDraft.targetDate || undefined,
      skillRefs: objDraft.skillRefs,
    };
    const created = await saveWithSkills(`objective:${goalId}`, () => createGoalObjective(goalId, input));
    if (created) {
      setObjectivesByGoal((prev) => ({
        ...prev,
        [goalId]: [...(prev[goalId] ?? []), created as GoalObjectiveWire],
      }));
      setAddingObjectiveFor(null);
      setObjDraft(emptyObjective());
    }
  };

  const goalFields = (
    row: string,
    draft: GoalDraft,
    update: (patch: Partial<GoalDraft>) => void,
    disabled: boolean,
  ) => (
    <>
      <label className="block">
        <span className="mb-1 block text-xs font-bold text-muted">
          {t("statementLabel")} <span aria-hidden className="text-journey-status-failure-fg">*</span>
        </span>
        <textarea rows={3} readOnly={disabled} value={draft.statement} onChange={(e) => update({ statement: e.target.value })} className={`${inputCls} resize-y leading-relaxed`} />
      </label>
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted">{t("domainLabel")}</span>
          <input readOnly={disabled} value={draft.domain} onChange={(e) => update({ domain: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted">{t("baselineLabel")}</span>
          <input readOnly={disabled} value={draft.baselineStatement} onChange={(e) => update({ baselineStatement: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted">{t("targetLabel")}</span>
          <input readOnly={disabled} value={draft.targetStatement} onChange={(e) => update({ targetStatement: e.target.value })} className={inputCls} />
        </label>
      </div>

      {/* Linked standards (AG8) */}
      <div className="mt-3 rounded-md border border-default bg-surface/60 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-muted">{t("standardsLabel")}</span>
          {!disabled && (
            <button
              type="button"
              onClick={() => update({ standardRefs: [...draft.standardRefs, { framework: "CCSS", code: "" }] })}
              className="text-xs font-bold text-action underline underline-offset-2"
            >
              {t("addStandard")}
            </button>
          )}
        </div>
        {draft.standardRefs.length === 0 ? (
          <p className="mt-1 text-xs text-muted">{t("noStandards")}</p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {draft.standardRefs.map((ref, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-[120px_160px_1fr_auto]">
                <input
                  readOnly={disabled}
                  aria-label={t("standardFrameworkLabel")}
                  placeholder={t("standardFrameworkLabel")}
                  value={ref.framework}
                  onChange={(e) => {
                    const next = [...draft.standardRefs];
                    next[idx] = { ...next[idx]!, framework: e.target.value };
                    update({ standardRefs: next });
                  }}
                  className={inputCls}
                />
                <input
                  readOnly={disabled}
                  aria-label={t("standardCodeLabel")}
                  placeholder={t("standardCodeLabel")}
                  value={ref.code}
                  onChange={(e) => {
                    const next = [...draft.standardRefs];
                    next[idx] = { ...next[idx]!, code: e.target.value };
                    update({ standardRefs: next });
                  }}
                  className={inputCls}
                />
                <input
                  readOnly={disabled}
                  aria-label={t("standardDescLabel")}
                  placeholder={t("standardDescLabel")}
                  value={ref.description ?? ""}
                  onChange={(e) => {
                    const next = [...draft.standardRefs];
                    next[idx] = { ...next[idx]!, description: e.target.value };
                    update({ standardRefs: next });
                  }}
                  className={inputCls}
                />
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => update({ standardRefs: draft.standardRefs.filter((_, i) => i !== idx) })}
                    className="text-xs font-bold text-muted underline"
                  >
                    {t("removeLink")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {skillPicker(row, draft.skillRefs, (skillRefs) => update({ skillRefs }))}

      <label className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-ink-2">
        <input
          type="checkbox"
          disabled={disabled}
          checked={draft.objectivesRequired}
          onChange={(e) => update({ objectivesRequired: e.target.checked })}
        />
        {t("objectivesRequiredLabel")}
      </label>
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && !adding && <EmptyState title={t("empty")} body={readOnly ? t("emptyReadOnly") : t("emptyBody")} variant="compact" />}
      {rows.map((g, i) => {
        const draft = draftFor(g);
        const goalObjectives = objectivesByGoal[g.id] ?? [];
        const dirty =
          draft.statement !== g.statement ||
          draft.domain !== g.domain ||
          draft.baselineStatement !== g.baselineStatement ||
          draft.targetStatement !== g.targetStatement ||
          draft.objectivesRequired !== (g.objectivesRequired ?? false) ||
          JSON.stringify(draft.standardRefs) !== JSON.stringify(g.standardRefs ?? []) ||
          JSON.stringify(draft.skillRefs) !== JSON.stringify(g.skillRefs ?? []);
        return (
          <div key={g.id} className="rounded-lg border border-default bg-card p-4">
            {!readOnly && version.notice(g, (fresh) => {
              onSaved(rows.map((item) => item.id === fresh.id ? fresh : item));
              setDrafts((prev) => {
                const next = { ...prev };
                delete next[fresh.id];
                return next;
              });
            })}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-ink">{t("goalN", { n: i + 1 })}</h3>
              <div className="flex items-center gap-2">
                {g.measurementPlanId ? (
                  <span className="rounded-chip bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700">{t("hasPlan")}</span>
                ) : (
                  <span className="rounded-chip bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">{t("noPlanYet")}</span>
                )}
                <Link
                  href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(g.id)}/plan`}
                  className={STAFF_LINK}
                >
                  {t("openMeasurementPlan")}
                </Link>
              </div>
            </div>
            {goalFields(g.id, draft, (patch) => setDrafts((d) => ({ ...d, [g.id]: { ...draft, ...patch } })), readOnly)}
            {!readOnly && (
              <button
                type="button"
                disabled={!dirty || version.blocked(g)}
                onClick={() => void save(g)}
                className={`${STAFF_PRIMARY_BUTTON} mt-2.5 text-xs`}
              >
                {t("save")}
              </button>
            )}

            {/* Short-term objectives (AG8) */}
            <div className="mt-4 border-t border-default pt-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-muted">{t("objectivesHeading")}</h4>
                {!readOnly && addingObjectiveFor !== g.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setRejections((prev) => ({ ...prev, [`objective:${g.id}`]: undefined }));
                      setAddingObjectiveFor(g.id);
                      setObjDraft(emptyObjective());
                    }}
                    className="text-xs font-bold text-action underline underline-offset-2"
                  >
                    {t("addObjective")}
                  </button>
                )}
              </div>
              {goalObjectives.length === 0 ? (
                <p className="mt-1 text-xs text-muted">{t("noObjectives")}</p>
              ) : (
                <ol className="mt-2 flex flex-col gap-1.5">
                  {goalObjectives.map((obj) => (
                    <li key={obj.id} className="rounded-md bg-surface px-3 py-2 text-xs text-ink-2">
                      <span className="font-bold text-ink">{obj.sequence}. {obj.statement}</span>
                      <span className="ml-2 text-muted">— {obj.criterion}</span>
                      {obj.targetDate && <span className="ml-2 text-muted">({obj.targetDate})</span>}
                    </li>
                  ))}
                </ol>
              )}
              {!readOnly && addingObjectiveFor === g.id && (
                <div className="mt-2.5 flex flex-col gap-2 rounded-md border border-dashed border-subtle bg-surface p-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold text-muted">{t("objectiveStatementLabel")}</span>
                    <input
                      value={objDraft.statement}
                      onChange={(e) => setObjDraft((o) => ({ ...o, statement: e.target.value }))}
                      className={inputCls}
                    />
                  </label>
                  <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
                    <label className="block">
                      <span className="mb-1 block text-xs font-bold text-muted">{t("objectiveCriterionLabel")}</span>
                      <input
                        value={objDraft.criterion}
                        onChange={(e) => setObjDraft((o) => ({ ...o, criterion: e.target.value }))}
                        className={inputCls}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-bold text-muted">{t("objectiveTargetDateLabel")}</span>
                      <input
                        type="date"
                        value={objDraft.targetDate}
                        onChange={(e) => setObjDraft((o) => ({ ...o, targetDate: e.target.value }))}
                        className={inputCls}
                      />
                    </label>
                  </div>
                  {skillPicker(`objective:${g.id}`, objDraft.skillRefs, (skillRefs) =>
                    setObjDraft((draft) => ({ ...draft, skillRefs })),
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!objDraft.statement.trim() || !objDraft.criterion.trim()}
                      onClick={() => void addObjective(g.id)}
                      className={`${STAFF_PRIMARY_BUTTON} text-xs`}
                    >
                      {t("createObjective")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingObjectiveFor(null)}
                      className={STAFF_SECONDARY_BUTTON}
                    >
                      {t("cancel")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {!readOnly && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-[40px] w-fit items-center rounded-chip border-[1.5px] border-dashed border-subtle bg-card px-4 text-xs font-extrabold text-ink-2 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          {t("add")}
        </button>
      )}
      {!readOnly && adding && (
        <div className="rounded-lg border-[1.5px] border-dashed border-subtle bg-card p-4">
          {goalFields("new", newGoal, (patch) => setNewGoal((g) => ({ ...g, ...patch })), false)}
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              disabled={!newGoal.statement.trim() || !newGoal.domain.trim() || !newGoal.baselineStatement.trim() || !newGoal.targetStatement.trim()}
              onClick={() => void add()}
              className={`${STAFF_PRIMARY_BUTTON} text-xs`}
            >
              {t("create")}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="inline-flex min-h-[40px] items-center rounded-chip px-3 text-xs font-extrabold text-muted hover:text-ink-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ----------------------------- Review & submit ----------------------------- */

function ReviewSubmitSection({
  planId,
  lifecycleState,
  versionNumber,
  readOnly,
  onTransitioned,
}: {
  planId: string;
  lifecycleState: string;
  versionNumber: number;
  readOnly: boolean;
  onTransitioned: () => void;
}) {
  const t = useTranslations("staffIep.author.edit.review");
  const errorText = useErrorText();
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const canSubmit = lifecycleState === "draft" && !readOnly;

  const submit = async () => {
    setError(null);
    if (!reason.trim()) {
      setError(t("reasonRequired"));
      return;
    }
    setBusy(true);
    const result = await transitionPlan(planId, { toState: "team_review", reason: reason.trim(), expectedFromState: "draft" });
    setBusy(false);
    if (result.status === "success") {
      onTransitioned(); // re-read the plan; the new lifecycle state comes from the wire
      return;
    }
    setError(errorText(result.error, t("submitFailed")));
  };

  return (
    <div className="rounded-lg border border-default bg-card p-4">
      <h2 className="text-sm font-extrabold text-ink">{t("title")}</h2>
      <div className="mt-2 flex items-center gap-2">
        <LifecycleStateChip state={lifecycleState} />
        <span className="text-xs text-muted">{t("versionNote", { version: versionNumber })}</span>
      </div>
      {canSubmit ? (
        <>
          <p className="mt-3 text-xs leading-relaxed text-ink-2">{t("body")}</p>
          <label className="mt-3 block">
            <span className="mb-1 block text-xs font-bold text-muted">{t("reasonLabel")}</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
          </label>
          {error && <p role="alert" className="mt-2 text-xs font-bold text-journey-status-failure-fg">{error}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className={STAFF_PRIMARY_BUTTON}
          >
            {busy ? t("submitting") : t("submitCta")}
          </button>
        </>
      ) : (
        <p className="mt-3 text-xs leading-relaxed text-muted">{t("notDraft", { state: lifecycleState })}</p>
      )}
      <p className="mt-3 text-xs font-semibold text-muted">{t("humansDecide")}</p>
    </div>
  );
}
