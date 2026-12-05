import * as React from "react";
import { View, Pressable, Linking, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  getLearnerWork,
  WORK_TABS,
  type LearnerWorkFeed,
  type WorkRow,
  type WorkTab,
} from "@/lib/api/learner-work";
import { dueCopyKey, dueDescriptor } from "@/components/learner/home/due";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations, useLocale } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { navIntent } from "@mobile/routeParity";
import { LxCapabilityLinks } from "@mobile/components/learning-experience/CapabilityLinks";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useParentalGate } from "@mobile/components/ParentalGate";
import { MobileButton, MobileCard, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";

/**
 * My work (design handoff D10, board 4b · web /learner/work parity, screen id
 * "work"). ONE predictable list of everything the learner has to do: synced
 * classwork, AIVO-native homework and teacher quizzes, merged by the SAME
 * shared read module the web WorkFeedClient uses (lib/api/learner-work →
 * getLearnerClasswork + listHomework + listQuizzesForLearner), so the two
 * platforms cannot drift on what the feed contains.
 *
 * Rules carried verbatim from the classroom-sync contract:
 *  · DUAL STATUS. The source submission chip renders ONLY when sourceStatus
 *    is non-null. Null means the school did not grant submission read, and
 *    the row offers the "check in {provider}" outlink instead, never an
 *    empty or guessed chip. The AIVO practice chip is always separate.
 *  · REAL DUE DATES ONLY. A due chip exists only where a server dueAt does
 *    (synced classwork). Past due renders calm neutral slate, never red.
 *  · PROVENANCE ON EVERY ROW: provider chip for synced work, the Aivo chip
 *    for work that started here.
 *  · A source that is off or unreachable never blanks the page: the rest of
 *    the feed still renders with a truthful note about the missing part.
 */
const TAB_LABEL_KEY: Record<WorkTab, string> = {
  today: "tabToday",
  upcoming: "tabUpcoming",
  "needs-a-look": "tabNeedsLook",
  done: "tabDone",
};

/** Brand-neutral provider naming, mirroring web providerLabel (bits.tsx). */
function providerName(provider: string | null): string {
  switch (provider) {
    case "google_classroom":
      return "Google Classroom";
    case "canvas_lms":
      return "Canvas";
    case "schoology":
      return "Schoology";
    default:
      return provider ? provider.replace(/_/g, " ") : "";
  }
}

const KNOWN_SOURCE_STATUSES = ["ASSIGNED", "TURNED_IN", "RETURNED", "RECLAIMED", "NEW", "CREATED"];
const KNOWN_PRACTICE_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "COMPLETE"];

export function LearnerMyWork({ tablet }: { tablet?: boolean }) {
  const { navigate, role } = useApp();
  const { theme, a11y } = useLearnerProfile();
  const t = useTranslations("learner.work");
  const tf = useTranslations("mobileFoundation");
  const learnerId = useSessionUserId();
  const { runGated, gateElement } = useParentalGate(!role || role === "learner");
  const openExternalLink = React.useCallback(
    (url: string) => {
      runGated(() => {
        void Linking.openURL(url).catch(() => {});
      });
    },
    [runGated],
  );
  const [tab, setTab] = React.useState<WorkTab>("today");
  const feed = useData<LearnerWorkFeed>(
    () => getLearnerWork(learnerId, tab),
    [learnerId, tab],
    { tab, rows: [], sources: { classwork: "ok", homework: "ok", quizzes: "ok" } },
  );
  const hit = Math.max(44, a11y.hitTarget);

  /** One navigation per source, same destinations the deep links resolve to. */
  const open = (row: WorkRow) => {
    if (row.source === "aivo_homework") {
      const assignmentId = row.key.slice("homework-".length);
      navigate("homework-session", {
        intent: navIntent({
          canonicalPath: `/learner/homework/${assignmentId}`,
          role: "learner",
          screen: "homework-session",
          params: { assignmentId },
          parentDestination: "work",
        }),
      });
      return;
    }
    if (row.source === "quiz") {
      const id = row.key.slice("quiz-".length);
      navigate("quizzes", {
        intent: navIntent({
          canonicalPath: `/quiz/${id}`,
          role: null,
          screen: "quizzes",
          params: { id },
          parentDestination: "work",
        }),
      });
      return;
    }
    // Classwork: only entries that carry a real item have a detail to open.
    if (row.href === "/learner/work") return;
    const itemId = row.key.slice("classwork-".length);
    navigate("classwork-item", {
      intent: navIntent({
        canonicalPath: `/learner/classwork/${itemId}`,
        role: "learner",
        screen: "classwork-item",
        params: { itemId },
        parentDestination: "work",
      }),
    });
  };

  const goHomeworkIntake = () =>
    navigate("homework", {
      intent: navIntent({
        canonicalPath: "/learner/homework",
        role: "learner",
        screen: "homework",
        parentDestination: "work",
      }),
    });
  const goQuizzes = () =>
    navigate("quizzes", {
      intent: navIntent({
        canonicalPath: "/learner/quizzes",
        role: "learner",
        screen: "quizzes",
        parentDestination: "work",
      }),
    });

  const feedContent = () => {
    if (feed.status === "loading") {
      return <MobileCard title={tf("loadingTitle")} testID="work-feed-loading"><Text style={s.stateText}>{tf("loadingBody")}</Text></MobileCard>;
    }
    if (feed.status === "error") {
      return (
        <MobileCard title={tf("unavailableTitle")} testID="work-feed-unavailable">
          <Text style={s.stateText}>{tf("unavailableBody")}</Text>
          <MobileButton label={tf("retry")} onPress={feed.reload} variant="outline" testID="work-feed-retry" />
        </MobileCard>
      );
    }
    const data = feed.data as LearnerWorkFeed;
    return (
      <View>
        <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
          {data.sources.classwork === "not_connected" && data.rows.length > 0 ? <SourceNote testID="work-classwork-not-connected">{t("notConnectedBody")}</SourceNote> : null}
          {data.sources.classwork === "unavailable" ? <SourceNote testID="work-classwork-unavailable">{t("classworkUnavailable")}</SourceNote> : null}
          {data.sources.homework === "unavailable" ? <SourceNote testID="work-homework-unavailable">{t("homeworkUnavailable")}</SourceNote> : null}
          {data.sources.quizzes === "unavailable" ? <SourceNote testID="work-quizzes-unavailable">{t("quizzesUnavailable")}</SourceNote> : null}
        </View>

        {data.rows.length === 0 ? (
          data.sources.classwork === "unavailable" ||
          data.sources.homework === "unavailable" ||
          data.sources.quizzes === "unavailable" ? (
            <MobileCard title={tf("unavailableTitle")} testID="work-feed-source-unavailable">
              <Text style={s.stateText}>{tf("unavailableBody")}</Text>
              <MobileButton label={tf("retry")} onPress={feed.reload} variant="outline" testID="work-feed-retry" />
            </MobileCard>
          ) : (
            <MobileCard
              title={data.sources.classwork === "not_connected"
                ? t("notConnectedTitle")
                : tab === "done" ? t("emptyDoneTitle") : t("emptyTitle")}
              testID="work-feed-empty"
            >
              <Text style={s.stateText}>{data.sources.classwork === "not_connected"
                ? t("notConnectedBody")
                : tab === "done" ? t("emptyDoneBody") : t("emptyBody")}</Text>
            </MobileCard>
          )
        ) : (
          <View style={{ gap: 10, marginTop: 6 }} accessibilityLabel={t("listLabel")} testID="work-feed-list">
            {data.rows.map((row) => <WorkFeedRowNative key={row.key} row={row} hit={hit} onOpen={() => open(row)} onOpenExternal={openExternalLink} />)}
          </View>
        )}

        <View style={s.ctaRow}>
          <ScanTarget onActivate={goHomeworkIntake} label={t("addHomework")} radius={RADIUS.md}>
            <MobileButton label={t("addHomework")} onPress={goHomeworkIntake} variant="outline" testID="work-add-homework" />
          </ScanTarget>
          <ScanTarget onActivate={goQuizzes} label={t("openQuizzes")} radius={RADIUS.md}>
            <MobileButton label={t("openQuizzes")} onPress={goQuizzes} variant="outline" testID="work-open-quizzes" />
          </ScanTarget>
        </View>
        <Text style={[s.trust, { color: theme.textMuted }]} testID="work-trust-note">{t("trustNote")}</Text>
      </View>
    );
  };

  return (
    <MobileThemeProvider tone="learner">
      <View style={{ maxWidth: tablet ? 760 : undefined, width: "100%", gap: 12 }} testID="work-feed-root">
        {gateElement}
        <MobileHeader title={t("title")} subtitle={t("subtitle")} />
        <LxCapabilityLinks variant="learner" learnerId={learnerId} />
        <View style={s.tabRow} accessibilityRole="tablist" accessibilityLabel={t("tabsLabel")}>
          {WORK_TABS.map((key) => (
            <ScanTarget key={key} onActivate={() => setTab(key)} label={t(TAB_LABEL_KEY[key])} radius={RADIUS.md}>
              <Pressable
                onPress={() => setTab(key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === key }}
                testID={`work-tab-${key}`}
                style={[
                  s.tabChip,
                  { minHeight: Math.max(44, hit) },
                  tab === key
                    ? { backgroundColor: C.primary, borderColor: C.primary }
                    : { backgroundColor: theme.card, borderColor: theme.cardBorder },
                ]}
              >
                <Text style={[s.tabChipText, { color: tab === key ? "#FFFFFF" : theme.text }]}>
                  {t(TAB_LABEL_KEY[key])}
                </Text>
              </Pressable>
            </ScanTarget>
          ))}
        </View>
        {feedContent()}
      </View>
    </MobileThemeProvider>
  );
}

function SourceNote({ children, testID }: { children: React.ReactNode; testID: string }) {
  return (
    <Text style={s.sourceNote} testID={testID}>
      {children}
    </Text>
  );
}

function WorkFeedRowNative({
  row,
  hit,
  onOpen,
  onOpenExternal,
}: {
  row: WorkRow;
  hit: number;
  onOpen: () => void;
  onOpenExternal: (url: string) => void;
}) {
  const t = useTranslations("learner.work");
  const tq = useTranslations("learner.quizzes");
  const tt = useTranslations("tutors");
  const tcw = useTranslations("learner.classwork");
  const tcs = useTranslations("integrations.classroomSync");
  const { theme } = useLearnerProfile();
  const { locale } = useLocale();
  const due = dueDescriptor(row.dueAt);

  // Titles are real content. Only AIVO homework has none on the wire, and the
  // chrome names it by its real subject rather than inventing a worksheet name.
  const subjectLabel = (subject: string | null): string | null => {
    if (!subject) return null;
    const resolved = tt(`subjects.${subject}`);
    return resolved === `tutors.subjects.${subject}` ? subject : resolved;
  };
  const homeworkSubject = row.source === "aivo_homework" ? subjectLabel(row.context) : null;
  const title =
    row.source === "aivo_homework"
      ? homeworkSubject
        ? t("homeworkTitle", { subject: homeworkSubject })
        : t("homeworkTitleGeneric")
      : (row.title ?? t("untitled"));

  // Second line: the course for synced work, the subject and question count
  // for a quiz, a plain provenance line for tutor homework. Every part is
  // dropped when the server did not send it, never filled with a dash.
  const context =
    row.source === "classwork"
      ? row.context
      : row.source === "quiz"
        ? [
            subjectLabel(row.context),
            row.questionCount === null ? null : tq("questions", { count: row.questionCount }),
          ]
            .filter(Boolean)
            .join(" · ")
        : t("homeworkContext");

  const provider = providerName(row.provider);
  const dueDate = due ? due.at.toLocaleDateString(locale, { month: "short", day: "numeric" }) : "";
  const hasDetail = !(row.source === "classwork" && row.href === "/learner/work");
  const canOpen = hasDetail || Boolean(row.alternateUrl);
  const handleOpen = hasDetail ? onOpen : row.alternateUrl ? () => onOpenExternal(row.alternateUrl!) : undefined;

  return (
    <MobileCard
      style={[s.row, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      testID={`work-row-${row.source}`}
    >
      <ScanTarget onActivate={handleOpen ?? (() => {})} enabled={canOpen} label={title} radius={RADIUS.md} style={{ flexShrink: 1, flexGrow: 1 }}>
        <Pressable
          onPress={handleOpen}
          disabled={!canOpen}
          accessibilityRole={canOpen ? "button" : "text"}
          accessibilityState={canOpen ? undefined : { disabled: true }}
          accessibilityLabel={context ? `${title} · ${context}` : title}
          testID={`work-open-${row.key}`}
          style={[s.rowMain, { minHeight: hit }]}
        >
          {row.source === "classwork" ? (
            <View style={s.providerDot} accessible accessibilityLabel={provider}>
              <Text style={s.providerDotText}>{(provider || "?").charAt(0).toUpperCase()}</Text>
            </View>
          ) : (
            // The Aivo chip (board 4b): the letter is decorative, the
            // accessible name is the word, never the glyph alone.
            <View style={s.aivoChip} accessible accessibilityLabel={t("aivoLabel")} testID="work-aivo-chip">
              <Text style={s.aivoChipText}>{t("aivoShort")}</Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[s.rowTitle, { color: theme.text }, row.removedAtSource && { opacity: 0.7 }]}>
              {title}
            </Text>
            {context || row.removedAtSource ? (
              <Text numberOfLines={1} style={[s.rowSub, { color: theme.textMuted }]}>
                {context}
                {row.removedAtSource ? `${context ? " · " : ""}${t("removedAtSource")}` : ""}
              </Text>
            ) : null}
            <View style={s.chipRow}>
              {/* A due chip exists only where a real deadline does. Past due
                  stays neutral and calm: it is a date, not an alarm. */}
              {due ? (
                <Text
                  style={[s.chip, due.tone === "past" ? s.chipPast : s.chipDue]}
                  testID="work-due-chip"
                >
                  {t(dueCopyKey(due.tone), { date: dueDate })}
                </Text>
              ) : null}

              {/* THE DUAL-STATUS RULE. The source chip renders from the wire's
                  own status and from nothing else: null renders NO chip and
                  the classroom outlink below instead. */}
              {row.sourceStatus ? (
                <Text style={[s.chip, s.chipSource]} testID="work-source-chip">
                  {row.sourceStatus === "TURNED_IN" ? "✓ " : ""}
                  {KNOWN_SOURCE_STATUSES.includes(row.sourceStatus)
                    ? tcs(`source.${row.sourceStatus}`)
                    : row.sourceStatus}
                </Text>
              ) : null}
              {row.practiceStatus ? (
                <Text style={[s.chip, s.chipPractice]} testID="work-practice-chip">
                  {"✦ "}
                  {KNOWN_PRACTICE_STATUSES.includes(row.practiceStatus)
                    ? tcs(`practice.${row.practiceStatus}`)
                    : row.practiceStatus}
                </Text>
              ) : (
                <Text
                  style={[s.chip, row.progress === "done" ? s.chipDone : s.chipProgress]}
                  testID="work-progress-chip"
                >
                  {t(`state.${row.progress}`)}
                </Text>
              )}
            </View>
          </View>
        </Pressable>
      </ScanTarget>

      {/* No submission scope, no invented chip: the classroom itself is the
          honest place to check, so the row offers a real link to it. */}
      {!row.sourceStatus && row.source === "classwork" && row.alternateUrl && row.provider ? (
        <ScanTarget
          onActivate={() => onOpenExternal(row.alternateUrl!)}
          label={tcw("checkInSource", { provider })}
          radius={RADIUS.md}
        >
          <Pressable
            onPress={() => onOpenExternal(row.alternateUrl!)}
            accessibilityRole="link"
            testID="work-check-in-source"
            style={[s.outlink, { minHeight: hit }]}
          >
            <Text style={s.outlinkText}>{tcw("checkInSource", { provider })}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
    </MobileCard>
  );
}

const s = StyleSheet.create({
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  tabChip: {
    borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8,
    alignItems: "center", justifyContent: "center",
  },
  tabChipText: { fontFamily: FONT.bodyBold, fontSize: 14 },
  sourceNote: {
    fontFamily: FONT.bodyBold, fontSize: 16, color: C.stateDegradedFg,
    backgroundColor: C.stateDegradedBg, borderRadius: 6,
    paddingHorizontal: 12, paddingVertical: 8, overflow: "hidden", marginBottom: 6,
  },
  stateText: { fontFamily: FONT.body, fontSize: 16, color: C.muted, lineHeight: 24 },
  row: {
    flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8,
    borderWidth: 1.5, borderRadius: 12, padding: 12,
  },
  rowMain: { flexDirection: "row", alignItems: "center", gap: 12 },
  providerDot: {
    width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: C.border,
    alignItems: "center", justifyContent: "center", backgroundColor: C.card,
  },
  providerDotText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted },
  aivoChip: {
    width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: C.primary,
    alignItems: "center", justifyContent: "center", backgroundColor: C.primaryWash,
  },
  aivoChipText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.primary },
  rowTitle: { fontFamily: FONT.bodyBold, fontSize: 18 },
  rowSub: { fontFamily: FONT.body, fontSize: 16, marginTop: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  chip: {
    fontFamily: FONT.bodyBold, fontSize: 12, borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden",
  },
  chipDue: { backgroundColor: C.stateDegradedBg, color: C.stateDegradedFg },
  chipPast: { backgroundColor: C.slateSurface, color: C.slateMuted },
  chipSource: { backgroundColor: C.successWash, color: C.ink },
  chipPractice: { backgroundColor: C.primaryWash, color: C.primary },
  chipDone: { backgroundColor: C.learnerFloorBg, color: C.learnerFloorFg },
  chipProgress: { backgroundColor: C.primaryWash, color: C.primary },
  ctaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  outlink: {
    borderRadius: 8, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card,
    paddingHorizontal: 12, alignItems: "center", justifyContent: "center",
  },
  outlinkText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted },
  trust: { fontFamily: FONT.body, fontSize: 16, textAlign: "center", marginTop: 16 },
});
