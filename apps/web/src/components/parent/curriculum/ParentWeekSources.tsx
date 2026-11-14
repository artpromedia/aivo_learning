"use client";

/**
 * Parent Curriculum hub — "This week & sources" (contract §4–§5).
 *
 *  - This week ........ one card per subject from the server-resolved
 *    effective sources: the class plan, the adult's weekly plan, or no
 *    plan, with the reason it leads. Content that starts later sits under
 *    "Coming next". The page never works out a source from the plan list.
 *  - Weekly plans ..... the learner's saved plans with exact state and
 *    revision, and recovery for the ones that cannot be used yet.
 *  - Add a plan ....... only where the adult holds a real authoring context
 *    for this learner and may make changes. A plan that saves into
 *    "reading" or "needs a detail" stays on screen with what to do next.
 *
 * The two reads fail independently and say so: a resolver outage leaves
 * the plan list and the rest of the hub in place, and neither outage is
 * drawn as "no plans". View-only adults — as reported by the hub, the
 * effective-source read or the plan list — see facts and no controls.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Plus, Upload, X } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { getEffectiveSources } from "@/lib/api/curriculum-effective-sources";
import { getLearningContexts, listWeeklyPlansWithAccess, type WeeklyPlan } from "@/lib/api/weekly-plans";
import { Button, Card } from "@/components/primitives";
import { Loading } from "@/components/states/Loading";
import { WeeklyPlanUpload } from "@/components/teacher/weekly/WeeklyPlanUpload";
import { EffectiveSourceCards, EffectiveSourcesDegraded } from "./EffectiveSourceCards";
import { ParentWeeklyPlans } from "./ParentWeeklyPlans";

const PROCESSING_POLL_MS = 5000;
const PROCESSING_POLL_LIMIT = 12;
const NO_VERSIONS: ReadonlyMap<string, number> = new Map();

/** Today in the viewer's calendar; the server maps it to the learner's week. */
function localDateKey(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The list as read, with any newer copy a write handed back laid over it. */
function mergePlans(listed: WeeklyPlan[], fresh: ReadonlyMap<string, WeeklyPlan>): WeeklyPlan[] {
  const seen = new Set<string>();
  const merged = listed.map((plan) => {
    seen.add(plan.id);
    const newer = fresh.get(plan.id);
    return newer && newer.revision > plan.revision ? newer : plan;
  });
  const unlisted = [...fresh.values()].filter((plan) => !seen.has(plan.id));
  return [...unlisted, ...merged];
}

export interface ParentWeekSourcesProps {
  learnerId: string;
  learnerName: string;
  /** Hub-reported view-only access. */
  readOnly?: boolean;
  /** Curriculum version id → version number, for the class-plan cards. */
  versionNumbers?: ReadonlyMap<string, number>;
}

export function ParentWeekSources(props: ParentWeekSourcesProps) {
  // Remount per learner: nothing typed or saved for one child carries over.
  return <WeekSources key={props.learnerId} {...props} />;
}

function WeekSources({ learnerId, learnerName, readOnly = false, versionNumbers = NO_VERSIONS }: ParentWeekSourcesProps) {
  const t = useTranslations("parent.curriculum.sourcesPanel");
  const tSources = useTranslations("parent.curriculum.effectiveSources");
  const tPlans = useTranslations("parent.curriculum.weeklyPlans");
  const headingId = React.useId();
  const plansId = React.useId();
  const weekOf = React.useMemo(() => localDateKey(new Date()), []);

  const effective = useResult(() => getEffectiveSources(learnerId, weekOf), [learnerId, weekOf], {
    identity: learnerId,
  });
  const listing = useResult(() => listWeeklyPlansWithAccess("LEARNER", learnerId), [learnerId], {
    identity: learnerId,
  });
  // The add form exists only for a context the caller really holds for
  // THIS learner (relationship-based; homeschool and direct included).
  const contexts = useResult(() => getLearningContexts(), [], { enabled: !readOnly });

  const [fresh, setFresh] = React.useState<ReadonlyMap<string, WeeklyPlan>>(new Map());
  const [savedPlanId, setSavedPlanId] = React.useState<string | null>(null);
  const [addFor, setAddFor] = React.useState<{ subject: string | null } | null>(null);

  const reloadEffective = effective.reload;
  const reloadListing = listing.reload;
  const reloadAll = React.useCallback(() => {
    reloadEffective();
    reloadListing();
  }, [reloadEffective, reloadListing]);
  const onPlan = React.useCallback((plan: WeeklyPlan) => {
    setFresh((prev) => {
      const held = prev.get(plan.id);
      if (held && held.revision >= plan.revision) return prev;
      return new Map(prev).set(plan.id, plan);
    });
  }, []);

  const effectiveData = effective.status === "success" ? (effective.data ?? null) : null;
  const listingData = listing.status === "success" ? (listing.data ?? null) : null;
  const plans = mergePlans(listingData?.plans ?? [], fresh);

  const viewOnly = readOnly || effectiveData?.readOnly === true || listingData?.readOnly === true;
  const learnerContext =
    !viewOnly && contexts.status === "success"
      ? ((contexts.data ?? []).find((c) => c.kind === "learner" && c.id === learnerId) ?? null)
      : null;
  const canAdd = !viewOnly && learnerContext !== null;

  // A file being read settles on its own; look again a bounded number of times.
  const processing = plans.some((p) => p.status === "processing");
  const [polls, setPolls] = React.useState(0);
  React.useEffect(() => {
    if (!processing || polls >= PROCESSING_POLL_LIMIT) return;
    const timer = setTimeout(() => {
      setPolls((n) => n + 1);
      reloadAll();
    }, PROCESSING_POLL_MS);
    return () => clearTimeout(timer);
  }, [processing, polls, reloadAll]);

  const planRevisions = new Map(plans.map((p) => [p.id, p.revision]));

  return (
    <section aria-labelledby={headingId} data-testid="curriculum-sources-panel">
      <Card padding="lg">
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-0.5 text-sm text-muted">{t("subtitle", { name: learnerName })}</p>

        <div className="mt-4" data-testid="sources-this-week">
          {effective.status === "loading" ? (
            <Loading card={false} label={tSources("loading")} />
          ) : effectiveData ? (
            <EffectiveSourceCards
              data={effectiveData}
              learnerName={learnerName}
              canAdd={canAdd}
              onAddPlan={(subject) => setAddFor({ subject })}
              planRevisions={planRevisions}
              versionNumbers={versionNumbers}
              plansAnchorId={plansId}
              onRetry={reloadAll}
            />
          ) : (
            // No answer is not "no plan": say the check failed and leave the
            // plan list and the hub's own curriculum cards where they are.
            <EffectiveSourcesDegraded learnerName={learnerName} partial={false} onRetry={reloadAll} />
          )}
        </div>

        <div id={plansId} className="mt-5 scroll-mt-24">
          <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-action">{tPlans("title")}</p>
          {listing.status === "loading" && plans.length === 0 ? (
            <Loading card={false} label={t("loading")} />
          ) : (
            <ParentWeeklyPlans
              plans={plans}
              listed={listingData !== null}
              canMutate={!viewOnly}
              learnerName={learnerName}
              savedPlanId={savedPlanId}
              onPlan={onPlan}
              onReload={reloadAll}
            />
          )}
        </div>

        {canAdd && learnerContext && (
          <div className="mt-3">
            {addFor ? (
              <div data-testid="sources-add-plan" className="rounded-lg border border-default p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                    <Upload className="size-4 text-action" aria-hidden /> {t("addTitle")}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAddFor(null)}
                    className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-hover"
                  >
                    <X className="size-4" aria-hidden />
                    <span className="sr-only">{t("addClose")}</span>
                  </button>
                </div>
                <WeeklyPlanUpload
                  key={`${learnerContext.id}:${addFor.subject ?? ""}`}
                  context={addFor.subject ? { ...learnerContext, subject: addFor.subject } : learnerContext}
                  onSaved={(plan) => {
                    // Keep what the server returned — id, state, revision —
                    // on screen; a plan still being read or missing a detail
                    // shows its next step in the list above.
                    onPlan(plan);
                    setSavedPlanId(plan.id);
                    setAddFor(null);
                    reloadAll();
                  }}
                />
              </div>
            ) : (
              <Button
                variant="ghost"
                shape="rounded"
                fullWidth
                data-testid="sources-add-cta"
                leftIcon={<Plus className="size-4" aria-hidden />}
                onClick={() => setAddFor({ subject: null })}
                className="min-h-[48px] border border-dashed border-default text-action"
              >
                {t("addCta")}
              </Button>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
