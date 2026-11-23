import * as React from "react";
import { View } from "react-native";
import { Text } from "./ApprovedType";
import { getEffectiveSources } from "@/lib/api/curriculum-effective-sources";
import type { EffectiveSource, EffectiveSourcesResponse } from "@/lib/api/curriculum-effective-sources";
import { useData } from "@mobile/useData";
import { Card } from "@mobile/components/ui";
import { useLocale, useTranslations } from "@mobile/i18n";
import { PlanButton, PlanNotice, StatusChip, p, shortDate, todayDay } from "@mobile/components/curriculumPlanUi";
import type { ChipTone } from "@mobile/components/curriculumPlanUi";

/**
 * Handoff 5d — "this week per subject" (contract §4).
 *
 * One card per subject from the SERVER-resolved effective view: the same
 * resolver that serves lessons decides which source leads, and this
 * component only labels that decision. It never picks a source itself and
 * never falls back to "the first active plan": when the read fails it shows
 * the degraded banner and renders no card of its own, leaving the existing
 * subject cards below as the only statement on screen.
 *
 * `kind` and `reason` are plain strings on the wire. A value this build does
 * not know renders the neutral chip and a neutral sentence — never success.
 */
const MAX_OBJECTIVES = 3;

const KNOWN_REASONS: ReadonlySet<string> = new Set([
  "class_assignment_active",
  "parent_plan_this_week",
  "class_overrides_parent_plan",
  "no_published_source",
  "plan_needs_correction",
  "plan_in_conflict",
  "outside_effective_window",
]);

/** Reasons that mean a weekly plan is waiting on the adult, not absent. */
const PLAN_NEEDS_ADULT: ReadonlySet<string> = new Set(["plan_needs_correction", "plan_in_conflict"]);

export function CurriculumEffectiveSources({
  learnerId,
  name,
  hubReadOnly,
  subjectLabel,
  reloadRef,
  onAddPlan,
  onReviewPlans,
}: {
  learnerId: string;
  name: string;
  /** The hub's own verdict; either read saying read-only hides the links. */
  hubReadOnly: boolean;
  subjectLabel: (subject: string) => string;
  /** Filled with this view's re-read, so a weekly-plan write can refresh it. */
  reloadRef: React.MutableRefObject<(() => void) | null>;
  onAddPlan: (subject: string) => void;
  onReviewPlans: () => void;
}) {
  const t = useTranslations("mobile.pages.parentCurriculum.effective");
  const tp = useTranslations("parent.curriculum.sourcesPanel");
  const { locale } = useLocale();
  const weekOf = React.useMemo(() => todayDay(), []);
  const read = useData<EffectiveSourcesResponse | null>(
    () => getEffectiveSources(learnerId, weekOf),
    [learnerId, weekOf],
    null,
  );
  // A reload keeps the cards already on screen (no drop back to loading).
  const reload = read.reload;
  React.useEffect(() => {
    reloadRef.current = reload;
    return () => {
      reloadRef.current = null;
    };
  }, [reloadRef, reload]);

  if (read.status === "loading") {
    return (
      <Text style={p.meta} accessibilityLiveRegion="polite" testID="effective-sources-loading">
        {tp("loading")}
      </Text>
    );
  }

  // A failed read, or a 200 that is not an answer (the adapter returns null
  // when the week window or `sources` is absent), is "we cannot check" —
  // not "there is no plan".
  if (read.status !== "success" || !read.data) {
    return (
      <View style={{ gap: 8 }} testID="effective-sources-degraded">
        <PlanNotice warn text={`${t("degradedTitle")} ${t("degradedBody")}`} testID="effective-sources-banner" />
        <PlanButton variant="text" label={t("retry")} onPress={read.reload} testID="effective-sources-retry" />
      </View>
    );
  }

  const data = read.data;
  const readOnly = hubReadOnly || data.readOnly;
  const start = shortDate(locale, data.weekStart);
  const end = shortDate(locale, data.weekEnd);
  const range = start && end ? tp("weekRange", { start, end }) : null;
  const upcoming = data.sources.flatMap((source) =>
    source.comingNext.map((next, index) => ({ source, next, key: `${source.subject}-${index}` })),
  );

  return (
    <View style={{ gap: 14 }} testID="effective-sources">
      {data.degraded ? (
        <PlanNotice warn text={`${t("degradedTitle")} ${t("degradedPartial")}`} testID="effective-sources-banner" />
      ) : null}
      {data.sources.map((source, index) => (
        <SourceCard
          key={source.subject}
          source={source}
          label={subjectLabel(source.subject)}
          name={name}
          kicker={index === 0 && range ? t("thisWeek", { range }) : null}
          readOnly={readOnly}
          onAddPlan={() => onAddPlan(source.subject)}
          onReviewPlans={onReviewPlans}
        />
      ))}
      {upcoming.length > 0 ? (
        <Card style={p.dashedCard} testID="effective-coming-next">
          <Text style={p.kicker} accessibilityRole="header">{t("comingNext")}</Text>
          {upcoming.map(({ source, next, key }) => {
            const date = shortDate(locale, next.effectiveFrom) ?? next.effectiveFrom;
            const subject = subjectLabel(source.subject);
            return (
              <Text key={key} style={p.body}>
                {next.title
                  ? t("comingNextLine", { subject, title: next.title, date })
                  : t("comingNextLineUntitled", { subject, date })}
              </Text>
            );
          })}
        </Card>
      ) : null}
    </View>
  );
}

function badgeFor(
  source: EffectiveSource,
  t: (key: string, vals?: Record<string, string | number>) => string,
): { tone: ChipTone; label: string } {
  if (source.kind === "class_source") {
    return {
      tone: "success",
      label: source.classroomName ? t("badge.class", { classroom: source.classroomName }) : t("badge.classNoName"),
    };
  }
  if (source.kind === "parent_weekly_plan") return { tone: "primary", label: t("badge.parent") };
  if (source.kind === "none") return { tone: "neutral", label: t("badge.none") };
  return { tone: "neutral", label: t("badge.unknown") };
}

function SourceCard({
  source,
  label,
  name,
  kicker,
  readOnly,
  onAddPlan,
  onReviewPlans,
}: {
  source: EffectiveSource;
  label: string;
  name: string;
  kicker: string | null;
  readOnly: boolean;
  onAddPlan: () => void;
  onReviewPlans: () => void;
}) {
  const t = useTranslations("mobile.pages.parentCurriculum.effective");
  const tp = useTranslations("parent.curriculum.sourcesPanel");
  const badge = badgeFor(source, t);
  const known = source.kind !== "none";
  const reason = KNOWN_REASONS.has(source.reason) ? t(`reason.${source.reason}`, { name }) : t("reason.unknown");
  const objectives = known ? source.objectives.slice(0, MAX_OBJECTIVES) : [];
  const more = known ? source.objectives.length - objectives.length : 0;
  const needsAdult = PLAN_NEEDS_ADULT.has(source.reason);

  return (
    <Card testID={`effective-source-${source.subject}`}>
      {kicker ? <Text style={p.kicker} accessibilityRole="header">{kicker}</Text> : null}
      <View style={p.headRow}>
        <Text style={p.subjName}>{label}</Text>
        <StatusChip tone={badge.tone} label={badge.label} testID={`effective-badge-${source.subject}`} />
      </View>
      <Text style={p.reason} testID={`effective-reason-${source.subject}`}>{reason}</Text>
      {known && source.unit ? <Text style={p.unitTitle}>{source.unit.title}</Text> : null}
      {objectives.map((objective) => (
        <View key={objective.id} style={p.objRow}>
          <Text style={p.objBullet}>•</Text>
          <Text style={p.objText}>{objective.text}</Text>
        </View>
      ))}
      {more > 0 ? <Text style={p.meta}>{t("moreObjectives", { count: more })}</Text> : null}
      {source.kind === "none" ? (
        <>
          <Text style={p.body}>{tp("noCurrentWeek", { name })}</Text>
          {readOnly ? null : needsAdult ? (
            <PlanButton
              variant="text"
              label={t("reviewPlans")}
              onPress={onReviewPlans}
              testID={`effective-review-${source.subject}`}
            />
          ) : (
            <PlanButton
              variant="text"
              label={tp("addTitle")}
              accessibilityLabel={t("addPlanA11y", { subject: label })}
              onPress={onAddPlan}
              testID={`effective-add-${source.subject}`}
            />
          )}
        </>
      ) : !readOnly && needsAdult ? (
        <PlanButton
          variant="text"
          label={t("reviewPlans")}
          onPress={onReviewPlans}
          testID={`effective-review-${source.subject}`}
        />
      ) : null}
    </Card>
  );
}
