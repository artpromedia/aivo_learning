import * as React from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { Card } from "@mobile/components/ui";
import { useLocale, useTranslations } from "@mobile/i18n";
import {
  getGoalLessonContext,
  type GoalLessonContextSkillWire,
  type GoalLessonContextWire,
} from "@mobile/lib/api/iepCanonical";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";

const UNAVAILABLE_CONTEXT: GoalLessonContextWire = { status: "unavailable", skills: [] };

function formatPercent(value: number, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${Math.round(value * 100)}%`;
  }
}

function formatInteger(value: number, locale: string): string {
  try {
    return new Intl.NumberFormat(locale).format(value);
  } catch {
    return String(value);
  }
}

function formatMediumDate(date: Date, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function SkillPracticeRow({ skill }: { skill: GoalLessonContextSkillWire }) {
  const t = useTranslations("goalLessonPractice");
  const { locale } = useLocale();
  const { estimate, independentCompletions30d, lastPracticedAt } = skill;
  const parsedDate = lastPracticedAt ? new Date(lastPracticedAt) : null;

  const estimateText =
    estimate != null && Number.isFinite(estimate) && estimate >= 0 && estimate <= 1
      ? formatPercent(estimate, locale)
      : t("noEstimate");
  const completionsText = formatInteger(independentCompletions30d, locale);
  const lastPracticeText =
    parsedDate && Number.isFinite(parsedDate.getTime())
      ? formatMediumDate(parsedDate, locale)
      : t("noDate");

  return (
    <View style={s.skillRow} testID={`goal-lesson-practice-skill-${skill.skillId}`}>
      <Text style={s.skillTitle}>{skill.title}</Text>
      <View style={s.metricsList}>
        <View style={s.metricRow}>
          <Text style={s.metricLabel}>{t("estimate")}</Text>
          <Text style={s.metricValue} testID={`lesson-practice-estimate-${skill.skillId}`}>
            {estimateText}
          </Text>
        </View>
        <View style={s.metricRow}>
          <Text style={s.metricLabel}>{t("completions")}</Text>
          <Text style={s.metricValue} testID={`lesson-practice-completions-${skill.skillId}`}>
            {completionsText}
          </Text>
        </View>
        <View style={s.metricRow}>
          <Text style={s.metricLabel}>{t("lastPractice")}</Text>
          <Text style={s.metricValue} testID={`lesson-practice-last-practice-${skill.skillId}`}>
            {lastPracticeText}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Independent lesson practice context shown under (never inside) a goal's
 * measured IEP progress on mobile staff and parent screens. Mirrors web
 * `LessonPracticeCard` (CX2-7 / AG2-10): separate async read that never
 * delays the measured figure, never alters progress status, and never exposes
 * internal `reason` values or error messages.
 */
export function LessonPracticeCard({
  goalId,
  style,
}: {
  goalId: string;
  style?: ViewStyle;
}) {
  const t = useTranslations("goalLessonPractice");
  const [attempt, setAttempt] = React.useState(0);
  const [result, setResult] = React.useState<{
    goalId: string;
    data: GoalLessonContextWire;
  } | null>(null);

  React.useEffect(() => {
    if (typeof getGoalLessonContext !== "function") return;
    let active = true;
    async function load() {
      try {
        const response = await getGoalLessonContext(goalId);
        const data =
          response && response.status === "success" && response.data
            ? response.data
            : UNAVAILABLE_CONTEXT;
        if (active) setResult({ goalId, data });
      } catch {
        if (active) setResult({ goalId, data: UNAVAILABLE_CONTEXT });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [goalId, attempt]);

  const context = result?.goalId === goalId ? result.data : null;
  if (!context || context.status === "not_applicable") return null;

  return (
    <Card
      style={style ? [s.card, style] : s.card}
      testID={`goal-lesson-practice-${goalId}`}
    >
      <Text style={s.heading} accessibilityRole="header">
        {t("title")}
      </Text>
      {context.status === "ready" && context.skills?.length > 0 ? (
        <View style={s.body}>
          <Text style={s.description}>{t("description")}</Text>
          <View style={s.skillList}>
            {context.skills.map((skill) => (
              <SkillPracticeRow
                key={JSON.stringify([skill.skillGraphId, skill.skillId])}
                skill={skill}
              />
            ))}
          </View>
        </View>
      ) : context.status === "no_lesson_data" ? (
        <Text style={s.muted}>{t("empty")}</Text>
      ) : (
        <View style={s.body}>
          <Text
            style={s.muted}
            accessibilityLiveRegion="polite"
            testID={`goal-lesson-practice-unavailable-${goalId}`}
          >
            {t("unavailable")}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("retry")}
            testID={`goal-lesson-practice-retry-${goalId}`}
            style={({ pressed }) => [s.retryBtn, pressed && s.retryBtnPressed]}
            onPress={() => {
              setResult(null);
              setAttempt((previous) => previous + 1);
            }}
          >
            <Text style={s.retryText}>{t("retry")}</Text>
          </Pressable>
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  card: {
    padding: 14,
    gap: 8,
  },
  heading: {
    fontFamily: FONT.adultBold,
    fontSize: 15,
    color: C.ink,
  },
  body: {
    gap: 10,
  },
  description: {
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 20,
    color: C.muted,
  },
  muted: {
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 20,
    color: C.muted,
  },
  skillList: {
    gap: 10,
  },
  skillRow: {
    borderTopWidth: 1,
    borderTopColor: C.divider,
    paddingTop: 10,
    gap: 6,
  },
  skillTitle: {
    fontFamily: FONT.adultBold,
    fontSize: 14,
    color: C.ink,
  },
  metricsList: {
    gap: 4,
  },
  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 12,
  },
  metricLabel: {
    fontFamily: FONT.adultRegular,
    fontSize: 13,
    color: C.muted,
    flexShrink: 1,
  },
  metricValue: {
    fontFamily: FONT.adultBold,
    fontSize: 13,
    color: C.ink,
    textAlign: "right",
  },
  retryBtn: {
    alignSelf: "flex-start",
    minHeight: TARGET.min,
    minWidth: TARGET.min,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    backgroundColor: C.card,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  retryBtnPressed: {
    opacity: 0.85,
  },
  retryText: {
    fontFamily: FONT.adultBold,
    fontSize: 14,
    color: C.ink,
  },
});
