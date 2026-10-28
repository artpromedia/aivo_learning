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
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { getVersion, type CanonicalVersionDetailWire } from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { usePlanVersions } from "../decide/usePlanVersions";
import { StaffIepPermissionDenied } from "../decide/StaffIepPermissionDenied";
import {
  createPresentLevel,
  createVersionGoal,
  listVersionGoals,
  listVersionPresentLevels,
  transitionPlan,
  updatePresentLevel,
  updateVersionGoal,
  type PresentLevelWire,
  type VersionGoalWire,
} from "../decide/canonicalWire";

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

const inputCls =
  "w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function StaffIepAuthoring({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.edit");
  const { state, reload } = usePlanVersions(learnerId);

  if (state.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (state.status === "not_enabled") return <NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} />;
  if (state.status === "denied") return <StaffIepPermissionDenied />;
  if (state.status === "no_plan") return <div className="p-6"><EmptyState title={t("noPlan")} body={t("noPlanBody")} /></div>;
  if (state.status === "error") return <div className="p-6"><ErrorState title={t("loadFailed")} body={state.message} onRetry={reload} /></div>;

  const version = state.versions[0];
  if (!version) return <div className="p-6"><EmptyState title={t("noVersion")} body={t("noVersionBody")} /></div>;

  return (
    <AuthoringBody
      learnerId={learnerId}
      planId={state.plan.id}
      lifecycleState={state.plan.lifecycleState}
      versionId={version.id}
      versionNumber={version.versionNumber}
      versionState={version.state}
      onPlanChanged={reload}
    />
  );
}

function AuthoringBody({
  learnerId,
  planId,
  lifecycleState,
  versionId,
  versionNumber,
  versionState,
  onPlanChanged,
}: {
  learnerId: string;
  planId: string;
  lifecycleState: string;
  versionId: string;
  versionNumber: number;
  versionState: string;
  onPlanChanged: () => void;
}) {
  const t = useTranslations("staffIep.author.edit");
  const errorText = useErrorText();
  const [section, setSection] = React.useState<SectionId>("presentLevels");
  const [detail, setDetail] = React.useState<CanonicalVersionDetailWire | null>(null);
  const [presentLevels, setPresentLevels] = React.useState<PresentLevelWire[] | null>(null);
  const [goals, setGoals] = React.useState<VersionGoalWire[] | null>(null);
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
      const [detailResult, plResult, goalsResult] = await Promise.all([
        getVersion(versionId),
        listVersionPresentLevels(versionId),
        listVersionGoals(versionId),
      ]);
      if (!alive) return;
      if (detailResult.status !== "success" || !detailResult.data) {
        setLoadMessage(detailResult.status === "error" ? (detailResult.error?.message ?? null) : null);
        setLoadState("error");
        return;
      }
      setDetail(detailResult.data);
      setPresentLevels(plResult.status === "success" ? (plResult.data ?? []) : null);
      setGoals(goalsResult.status === "success" ? (goalsResult.data ?? []) : null);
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
      if (code === "version_not_draft") {
        // The version left draft while we were editing — flip to the real
        // read-only state and re-read.
        setFrozenState("frozen");
        setTick((n) => n + 1);
      }
      setChip({ state: "error", message: errorText(result.error, t("saveFailed")) });
      return null;
    },
    [t, errorText],
  );

  if (loadState === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (loadState === "error" || !detail) {
    return <div className="p-6"><ErrorState title={t("loadFailed")} body={loadMessage ?? undefined} onRetry={() => setTick((n) => n + 1)} /></div>;
  }

  const content = (detail.content ?? {}) as Record<string, unknown>;
  const sectionRows = (key: string): Record<string, unknown>[] => (Array.isArray(content[key]) ? (content[key] as Record<string, unknown>[]) : []);

  const sectionHasContent: Record<SectionId, boolean> = {
    learnerTeam: true,
    presentLevels: (presentLevels ?? sectionRows("presentLevels")).length > 0,
    goals: (goals ?? []).length > 0,
    accommodations: sectionRows("accommodations").length > 0,
    services: sectionRows("servicePrescriptions").length > 0,
    placement: sectionRows("placements").length > 0,
    transition: sectionRows("transitionPlans").length > 0,
    review: true,
  };
  const filledCount = SECTIONS.filter((s) => s !== "learnerTeam" && s !== "review" && sectionHasContent[s]).length;

  return (
    <div className="mx-auto max-w-[1120px] p-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-extrabold text-ink">{t("title", { version: versionNumber })}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
            <LifecycleStateChip state={lifecycleState} />
            <span>{t("versionState", { state: versionState })}</span>
          </div>
        </div>
        <div role="status" aria-live="polite">
          {readOnly ? (
            <span className="rounded-pill border border-slate-300 bg-slate-100 px-3 py-1 text-[11px] font-extrabold text-slate-700">{t("chip.readOnly")}</span>
          ) : chip.state === "saving" ? (
            <span className="rounded-pill border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-[11px] font-extrabold text-[#92400E]">{t("chip.saving")}</span>
          ) : chip.state === "saved" ? (
            <span className="rounded-pill border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-[11px] font-extrabold text-[#047857]">
              {t("chip.saved", { time: chip.at.toLocaleTimeString() })}
            </span>
          ) : chip.state === "error" ? (
            <span className="rounded-pill border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-[11px] font-extrabold text-[#B91C1C]">{t("chip.error")}</span>
          ) : null}
        </div>
      </header>

      {readOnly && (
        <div role="alert" className="mb-4 rounded-[12px] border-[1.5px] border-[#CBD5E1] bg-[#F1F5F9] px-4 py-3 text-[12.5px] font-bold text-[#334155]">
          {t("readOnlyBanner", { version: versionNumber, state: frozenState === "frozen" ? t("readOnlyFrozen") : (frozenState ?? "") })}
        </div>
      )}
      {chip.state === "error" && (
        <div role="alert" className="mb-4 rounded-[12px] border-[1.5px] border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[12.5px] font-bold text-[#991B1B]">
          {chip.message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[212px_minmax(0,1fr)]">
        <nav aria-label={t("navLabel")} className="rounded-[14px] border border-default bg-card p-2 md:self-start">
          <div className="px-2 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-muted">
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
                    className={`flex w-full items-center gap-2 whitespace-nowrap rounded-[10px] px-2.5 py-2 text-left text-[12.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      current ? "bg-primary/10 font-extrabold text-primary-dark" : "font-semibold text-ink-2 hover:bg-surface"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`grid size-5 shrink-0 place-items-center rounded-full text-[10.5px] font-extrabold ${
                        current ? "bg-primary text-white" : sectionHasContent[s] ? "bg-emerald-100 text-emerald-700" : "bg-default text-ink-2"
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
          <p className="border-t border-hairline px-2 pb-1 pt-2 text-[11px] font-semibold text-muted">
            {t("completeness", { filled: filledCount, total: 6 })}
          </p>
        </nav>

        <main className="min-w-0">
          {section === "learnerTeam" && <LearnerTeamSection learnerId={learnerId} lifecycleState={lifecycleState} />}
          {section === "presentLevels" && (
            <PresentLevelsSection
              versionId={versionId}
              rows={presentLevels}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setPresentLevels(next)}
            />
          )}
          {section === "goals" && (
            <GoalsSection
              learnerId={learnerId}
              versionId={versionId}
              rows={goals}
              readOnly={readOnly}
              runSave={runSave}
              onSaved={(next) => setGoals(next)}
            />
          )}
          {section === "accommodations" && (
            <ReadOnlySection titleKey="accommodations" rows={sectionRows("accommodations")} noteKey="noWriteRoute" />
          )}
          {section === "services" && (
            <ReadOnlySection titleKey="services" rows={sectionRows("servicePrescriptions")} noteKey="noWriteRoute" />
          )}
          {section === "placement" && (
            <ReadOnlySection titleKey="placement" rows={sectionRows("placements")} noteKey="noWriteRoute" />
          )}
          {section === "transition" && (
            <ReadOnlySection titleKey="transition" rows={sectionRows("transitionPlans")} noteKey="transitionReadOnly" />
          )}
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
    </div>
  );
}

/* ------------------------------ Learner & team ----------------------------- */

function LearnerTeamSection({ learnerId, lifecycleState }: { learnerId: string; lifecycleState: string }) {
  const t = useTranslations("staffIep.author.edit");
  return (
    <div className="rounded-[14px] border border-default bg-card p-4">
      <h2 className="text-[14px] font-extrabold text-ink">{t("sections.learnerTeam")}</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">{t("learnerTeamBody")}</p>
      <div className="mt-2 flex items-center gap-2 text-[12px] text-muted">
        <LifecycleStateChip state={lifecycleState} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex min-h-[38px] items-center rounded-pill border border-default bg-card px-4 text-[12px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("openOverview")}
        </Link>
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep/agent`}
          className="inline-flex min-h-[38px] items-center rounded-pill border border-violet-200 bg-card px-4 text-[12px] font-extrabold text-primary-dark hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("openAgent")}
        </Link>
      </div>
      <p className="mt-3 text-[11.5px] font-semibold text-muted">{t("teamReadNote")}</p>
    </div>
  );
}

/* ------------------------------ Present levels ----------------------------- */

function PresentLevelsSection({
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  versionId: string;
  rows: PresentLevelWire[] | null;
  readOnly: boolean;
  runSave: <T,>(op: () => Promise<{ status: string; data?: T; error?: { code: string; message: string } }>) => Promise<T | null>;
  onSaved: (rows: PresentLevelWire[]) => void;
}) {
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
    const updated = await runSave(() => updatePresentLevel(row.id, { area: draft.area, narrative: draft.narrative }));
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
          <div key={row.id} className="rounded-[14px] border border-default bg-card p-4">
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("areaLabel")}</span>
              <input
                value={draft.area}
                readOnly={readOnly}
                onChange={(e) => setDrafts((d) => ({ ...d, [row.id]: { ...draft, area: e.target.value } }))}
                className={inputCls}
              />
            </label>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("narrativeLabel")}</span>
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
                disabled={!dirty}
                onClick={() => void save(row)}
                className="mt-2.5 inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
          className="inline-flex min-h-[40px] w-fit items-center rounded-pill border-[1.5px] border-dashed border-subtle bg-card px-4 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("add")}
        </button>
      )}
      {!readOnly && adding && (
        <div className="rounded-[14px] border-[1.5px] border-dashed border-subtle bg-card p-4">
          <label className="block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("areaLabel")}</span>
            <input value={newArea} onChange={(e) => setNewArea(e.target.value)} className={inputCls} />
          </label>
          <label className="mt-2.5 block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("narrativeLabel")}</span>
            <textarea rows={4} value={newNarrative} onChange={(e) => setNewNarrative(e.target.value)} className={`${inputCls} resize-y leading-relaxed`} />
          </label>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              disabled={!newArea.trim() || !newNarrative.trim()}
              onClick={() => void add()}
              className="inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("create")}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="inline-flex min-h-[40px] items-center rounded-pill px-3 text-[12.5px] font-extrabold text-muted hover:text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
  learnerId,
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  learnerId: string;
  versionId: string;
  rows: VersionGoalWire[] | null;
  readOnly: boolean;
  runSave: <T,>(op: () => Promise<{ status: string; data?: T; error?: { code: string; message: string } }>) => Promise<T | null>;
  onSaved: (rows: VersionGoalWire[]) => void;
}) {
  const t = useTranslations("staffIep.author.edit.goals");
  type GoalDraft = { statement: string; domain: string; baselineStatement: string; targetStatement: string };
  const [drafts, setDrafts] = React.useState<Record<string, GoalDraft>>({});
  const [adding, setAdding] = React.useState(false);
  const [newGoal, setNewGoal] = React.useState<GoalDraft>({ statement: "", domain: "", baselineStatement: "", targetStatement: "" });

  if (rows === null) return <ErrorState title={t("listFailed")} />;

  const draftFor = (g: VersionGoalWire): GoalDraft =>
    drafts[g.id] ?? { statement: g.statement, domain: g.domain, baselineStatement: g.baselineStatement, targetStatement: g.targetStatement };

  const save = async (g: VersionGoalWire) => {
    const draft = draftFor(g);
    const updated = await runSave(() => updateVersionGoal(g.id, draft));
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
    const created = await runSave(() => createVersionGoal(versionId, newGoal));
    if (created) {
      onSaved([...rows, created as VersionGoalWire]);
      setAdding(false);
      setNewGoal({ statement: "", domain: "", baselineStatement: "", targetStatement: "" });
    }
  };

  const goalFields = (
    draft: GoalDraft,
    update: (patch: Partial<GoalDraft>) => void,
    disabled: boolean,
  ) => (
    <>
      <label className="block">
        <span className="mb-1 block text-[11.5px] font-bold text-muted">
          {t("statementLabel")} <span aria-hidden className="text-[#B91C1C]">*</span>
        </span>
        <textarea rows={3} readOnly={disabled} value={draft.statement} onChange={(e) => update({ statement: e.target.value })} className={`${inputCls} resize-y leading-relaxed`} />
      </label>
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("domainLabel")}</span>
          <input readOnly={disabled} value={draft.domain} onChange={(e) => update({ domain: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("baselineLabel")}</span>
          <input readOnly={disabled} value={draft.baselineStatement} onChange={(e) => update({ baselineStatement: e.target.value })} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("targetLabel")}</span>
          <input readOnly={disabled} value={draft.targetStatement} onChange={(e) => update({ targetStatement: e.target.value })} className={inputCls} />
        </label>
      </div>
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && !adding && <EmptyState title={t("empty")} body={readOnly ? t("emptyReadOnly") : t("emptyBody")} variant="compact" />}
      {rows.map((g, i) => {
        const draft = draftFor(g);
        const dirty =
          draft.statement !== g.statement ||
          draft.domain !== g.domain ||
          draft.baselineStatement !== g.baselineStatement ||
          draft.targetStatement !== g.targetStatement;
        return (
          <div key={g.id} className="rounded-[14px] border border-default bg-card p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-extrabold text-ink">{t("goalN", { n: i + 1 })}</h3>
              <div className="flex items-center gap-2">
                {g.measurementPlanId ? (
                  <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700">{t("hasPlan")}</span>
                ) : (
                  <span className="rounded-pill bg-amber-50 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-700">{t("noPlanYet")}</span>
                )}
                <Link
                  href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(g.id)}/plan`}
                  className="text-[11.5px] font-extrabold text-primary-dark underline underline-offset-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("openMeasurementPlan")}
                </Link>
              </div>
            </div>
            {goalFields(draft, (patch) => setDrafts((d) => ({ ...d, [g.id]: { ...draft, ...patch } })), readOnly)}
            {!readOnly && (
              <button
                type="button"
                disabled={!dirty}
                onClick={() => void save(g)}
                className="mt-2.5 inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
          className="inline-flex min-h-[40px] w-fit items-center rounded-pill border-[1.5px] border-dashed border-subtle bg-card px-4 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("add")}
        </button>
      )}
      {!readOnly && adding && (
        <div className="rounded-[14px] border-[1.5px] border-dashed border-subtle bg-card p-4">
          {goalFields(newGoal, (patch) => setNewGoal((g) => ({ ...g, ...patch })), false)}
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              disabled={!newGoal.statement.trim() || !newGoal.domain.trim() || !newGoal.baselineStatement.trim() || !newGoal.targetStatement.trim()}
              onClick={() => void add()}
              className="inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("create")}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="inline-flex min-h-[40px] items-center rounded-pill px-3 text-[12.5px] font-extrabold text-muted hover:text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- Read-only sections --------------------------- */

function ReadOnlySection({
  titleKey,
  rows,
  noteKey,
}: {
  titleKey: string;
  rows: Record<string, unknown>[];
  noteKey: "noWriteRoute" | "transitionReadOnly";
}) {
  const t = useTranslations("staffIep.author.edit");
  return (
    <div className="rounded-[14px] border border-default bg-card p-4">
      <h2 className="text-[14px] font-extrabold text-ink">{t(`sections.${titleKey}`)}</h2>
      <p className="mt-1 text-[11.5px] font-semibold text-muted">{t(noteKey)}</p>
      {rows.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted">{t("readOnlyEmpty")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map((row, i) => {
            const text =
              (typeof row.description === "string" && row.description) ||
              (typeof row.placementDescription === "string" && row.placementDescription) ||
              (typeof row.serviceType === "string" && row.serviceType) ||
              (typeof row.statement === "string" && row.statement) ||
              null;
            return (
              <li key={typeof row.id === "string" ? row.id : i} className="rounded-[10px] bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-ink-2">
                {text ?? t("readOnlyRow", { n: i + 1 })}
              </li>
            );
          })}
        </ul>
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
    <div className="rounded-[14px] border border-default bg-card p-4">
      <h2 className="text-[14px] font-extrabold text-ink">{t("title")}</h2>
      <div className="mt-2 flex items-center gap-2">
        <LifecycleStateChip state={lifecycleState} />
        <span className="text-[12px] text-muted">{t("versionNote", { version: versionNumber })}</span>
      </div>
      {canSubmit ? (
        <>
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-2">{t("body")}</p>
          <label className="mt-3 block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("reasonLabel")}</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
          </label>
          {error && <p role="alert" className="mt-2 text-[12.5px] font-bold text-[#B91C1C]">{error}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit()}
            className="mt-3 inline-flex min-h-[44px] items-center rounded-pill bg-primary px-5 text-[13px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {busy ? t("submitting") : t("submitCta")}
          </button>
        </>
      ) : (
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{t("notDraft", { state: lifecycleState })}</p>
      )}
      <p className="mt-3 text-[11.5px] font-semibold text-muted">{t("humansDecide")}</p>
    </div>
  );
}
