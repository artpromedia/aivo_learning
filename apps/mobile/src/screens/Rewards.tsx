import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
// Namespace import on purpose, mirroring web RecognitionClient: the mobile/web
// parity auditor compares `api.<method>(` call shapes across surfaces, and
// this screen's one read must look identical on both.
import * as api from "@/lib/api/learner-recognition";
import { usableWins, type RecognitionKind, type RecognitionPayload, type RecognitionWin } from "@/lib/api/learner-recognition";
import { KnowledgeCollection } from "@mobile/components/learner-stage/KnowledgeCollection";
import { api as data } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import type { LearnerAgeBand } from "@/components/home/contract";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { Loading, ErrorState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { BackToHome } from "@mobile/components/LearnerBits";
import { Icon } from "@mobile/icons";
import { useLocale, useTranslations } from "@mobile/i18n";

/**
 * Recognition (design handoff D6, boards 3d and 3e). Replaces the rewards
 * stat wall: XP, coins, badge rarities and the burning streak counter.
 *
 * WHAT CHANGED AND WHY (native twin of web RecognitionClient):
 *
 *  1. THE STREAK IS GONE FROM THE LEARNER SURFACE. Not renamed, absent. A
 *     streak is the one number here that could go down, and the service
 *     excludes streak badge keys from the recognition payload entirely.
 *     The streak survives as a private datum adults read elsewhere.
 *  2. NO RAW SERVER STRINGS. The old badge grid rendered the server's rarity
 *     word as sent (untranslated English). Every word here now resolves from
 *     the shared catalog: win kinds map a CLOSED enum to learner.recognition
 *     keys, and an evidence key this build has no words for renders no detail
 *     line at all rather than a guessed one.
 *  3. AGE-BANDED FROM THE D0 RESOLUTION. prek2/g35 get the 3d card grid,
 *     g68 the hybrid (cards + dates), g912 the 3e dated list. The band comes
 *     from the safe presentation resolution (cached envelope on a failed
 *     read), never from a level guess.
 *  4. QUIET MODE IS A REAL PREFERENCE. The chip reflects the served
 *     quietCelebration value and the toggle writes it back through the same
 *     assessment-svc route My Learning Setup uses. Never optimistic: the chip
 *     moves when the write lands, and says so when it does not. Quiet on
 *     means a plain text line, no mark, no animation, no sound.
 */

/** Which board a register renders. 6-8 is the hybrid (HANDOFF section 2). */
export type WinVariant = "card" | "hybrid" | "row";
export function recognitionVariant(ageBand: LearnerAgeBand | null): WinVariant {
  if (ageBand === "g912") return "row";
  if (ageBand === "g68") return "hybrid";
  return "card";
}

/**
 * Per-kind decoration (board 3d tints, board 3e dots) from the shared native
 * token palette. Decorative only: the label always carries the meaning.
 */
const KIND_STYLE: Readonly<Record<RecognitionKind, { emoji: string; tint: string; dot: string }>> = {
  effort: { emoji: "💪", tint: C.warnWashPeach, dot: C.amber },
  revision: { emoji: "✍️", tint: C.infoWashSky, dot: C.infoAccentSky },
  self_advocacy: { emoji: "🗣️", tint: C.primaryWash, dot: C.primary },
  support_use: { emoji: "🧰", tint: C.learnerFloorBg, dot: C.teal },
  persistence: { emoji: "🧗", tint: C.dangerWashRose, dot: C.amber },
  independence: { emoji: "🌟", tint: C.warnWashAmber, dot: C.warnAccent },
  mastery: { emoji: "🏅", tint: C.successWash, dot: C.successAccent },
  personal_goal: { emoji: "🎯", tint: C.dangerWashPink, dot: C.cyanAccent },
};

/**
 * Evidence keys this build has words for (family-svc closed key set, mirrored
 * with web WinCard). Anything else renders as the kind alone: a missing
 * detail line is honest, an invented one is not.
 */
export const KNOWN_EVIDENCE_KEYS: readonly string[] = [
  "badge_first_lesson",
  "badge_lessons_10",
  "badge_lessons_25",
  "milestone_lesson_completed",
];

/** A timestamp only becomes a date when it is one; null renders NO date. */
function winDateText(at: string | null, locale: string): string | null {
  if (!at) return null;
  const parsed = Date.parse(at);
  if (Number.isNaN(parsed)) return null;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(parsed);
  } catch {
    return new Date(parsed).toLocaleDateString();
  }
}

type NoticeKey = "quietSaved" | "celebrationsSaved" | "saveFailed" | null;

/** Learner recognition: wins from real rows only (D6). */
export function Rewards({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("learner.recognition");
  const { locale } = useLocale();
  const { setScreen } = useApp();
  const { theme } = useLearnerProfile();
  const learnerId = useSessionUserId();

  // Age register through the D0 seam: real profile when the read lands, the
  // cached envelope when it does not, safe_unknown otherwise. Never a guess.
  const learner = useData<Learner | undefined>(() => data.getLearner(learnerId), [learnerId], undefined as never);
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const variant = recognitionVariant(resolution.ageBand);

  const recognition = useData<RecognitionPayload | undefined>(
    () => api.getLearnerRecognition(learnerId),
    [learnerId],
    undefined as never,
  );
  const wins = React.useMemo(() => usableWins(recognition.data), [recognition.data]);

  // Quiet mode: the served preference until the learner writes a new one here.
  const [written, setWritten] = React.useState<boolean | null>(null);
  const quiet = written ?? recognition.data?.quietMode === true;
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<NoticeKey>(null);

  const viewed = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (recognition.status !== "success" || !recognition.data) return;
    if (viewed.current === learnerId) return;
    viewed.current = learnerId;
    trackLearnerEvent("recognition_viewed", {
      // The band is reported only when the resolution actually knows it.
      ...(resolution.ageBand ? { band: resolution.ageBand } : {}),
      state: wins.length === 0 ? "empty" : "ready",
      // A structural count of rows already on the screen. Never a score.
      count: Math.min(wins.length, 1000),
    });
  }, [recognition.status, recognition.data, learnerId, resolution.ageBand, wins.length]);

  async function onToggleQuiet() {
    if (saving) return;
    const next = !quiet;
    setSaving(true);
    setNotice(null);
    const res = await api.setQuietCelebration(learnerId, next);
    setSaving(false);
    if (res.status !== "success") {
      // Nothing was applied, so nothing is taken back. The chip has not moved.
      setNotice("saveFailed");
      return;
    }
    setWritten(next);
    setNotice(next ? "quietSaved" : "celebrationsSaved");
    trackLearnerEvent("quiet_mode_toggled", {
      state: next ? "on" : "off",
      ...(resolution.ageBand ? { band: resolution.ageBand } : {}),
    });
  }

  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  const cols = tablet ? 3 : 2;

  return (
    <View>
      <BackToHome />

      <View style={s.headRow}>
        <Text style={[s.title, { color: theme.text }]}>
          {variant === "row" ? t("titleScholar") : t("title")}
        </Text>
        <Pressable
          onPress={() => void onToggleQuiet()}
          accessibilityRole="switch"
          accessibilityState={{ checked: quiet }}
          accessibilityLabel={quiet ? t("celebrationsQuiet") : t("celebrationsOn")}
          testID="quiet-toggle"
          style={[s.quietChip, quiet ? s.quietChipQuiet : s.quietChipOn]}
        >
          <Text style={[s.quietChipText, quiet ? { color: C.muted } : { color: C.warnInk }]}>
            {/* Quiet mode keeps a plain line: the mark renders only when celebrations are on. */}
            {quiet ? t("celebrationsQuiet") : `🎉 ${t("celebrationsOn")}`}
          </Text>
        </Pressable>
      </View>
      <Text style={[s.hint, { color: theme.textMuted }]}>{t("quietHint")}</Text>

      {/* The one honest line a toggle attempt can leave behind. Announced,
          never animated: quiet mode's celebration is words. */}
      {notice ? (
        <View accessibilityLiveRegion="polite" style={s.noticeRow}>
          {notice === "saveFailed" ? (
            <Text style={s.noticeError}>{t("saveFailed")}</Text>
          ) : (
            <Text style={[s.noticeText, { color: theme.text }]}>
              {notice === "quietSaved" ? t("quietSaved") : `🎉 ${t("celebrationsSaved")}`}
            </Text>
          )}
        </View>
      ) : null}

      {recognition.status === "loading" ? <Loading /> : null}
      {recognition.status === "error" ? <ErrorState onRetry={recognition.reload} /> : null}
      {recognition.status === "success" && recognition.data ? (
        wins.length === 0 ? (
          <Text testID="recognition-empty" style={[s.empty, { color: theme.textMuted }]}>{t("empty")}</Text>
        ) : (
          <View
            testID="recognition-list"
            accessibilityLabel={t("listLabel")}
            style={variant === "row" ? s.rows : s.grid}
          >
            {/* Keyed by position: the service already ordered these, and two
                genuine rows can legitimately share kind, evidence and time. */}
            {wins.map((win, index) => (
              <WinItem
                key={`${index}-${win.kind}-${win.evidenceKey}`}
                win={win}
                variant={variant}
                locale={locale}
                t={t}
                cardStyle={cardStyle}
                width={variant === "row" ? undefined : `${100 / cols - 3}%`}
              />
            ))}
          </View>
        )
      ) : null}

      {recognition.status === "success" && <KnowledgeCollection collection={recognition.data?.collection} />}
      <View style={s.footer}>
        <Text style={[s.footerText, { color: theme.textMuted }]}>{t("privacy")}</Text>
        <View style={s.footerRow}>
          <Text style={[s.footerText, { color: theme.textMuted }]}>{t("optional")}</Text>
          {/* Quiet-mode management lives on My Learning Setup (screen id
              "setup", screens/LearnerSetup.tsx · D4). */}
          <Pressable onPress={() => setScreen("setup")} accessibilityRole="button" testID="recognition-manage">
            <Text style={s.manage}>{t("manage")}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function WinItem({
  win,
  variant,
  locale,
  t,
  cardStyle,
  width,
}: {
  win: RecognitionWin;
  variant: WinVariant;
  locale: string;
  t: (key: string, vals?: Record<string, string | number>) => string;
  cardStyle: { backgroundColor: string; borderColor: string };
  width?: `${number}%`;
}) {
  const style = KIND_STYLE[win.kind];
  // The 9-12 register uses the adult word for the same kind; the younger
  // registers use the plain-language one. Same row, same evidence.
  const label = variant === "row" ? t(`kindPlain.${win.kind}`) : t(`kind.${win.kind}`);
  const detail = KNOWN_EVIDENCE_KEYS.includes(win.evidenceKey) ? t(`evidence.${win.evidenceKey}`) : null;
  const dateText = winDateText(win.at, locale);

  if (variant === "row") {
    return (
      <View style={[s.rowItem, cardStyle]}>
        <View style={[s.rowDot, { backgroundColor: style.dot }]} />
        <Text style={s.rowLabel}>{label}</Text>
        {detail ? <Text style={s.rowDetail} numberOfLines={1}>{detail}</Text> : null}
        {dateText ? <Text style={s.rowDate}>{dateText}</Text> : null}
      </View>
    );
  }

  return (
    <View style={[s.card, cardStyle, width ? { width } : null]}>
      <View style={[s.cardMark, { backgroundColor: style.tint }]}>
        <Icon name="rewards" size={22} color={C.ink} strokeWidth={1.75} />
      </View>
      <Text style={s.cardLabel}>{label}</Text>
      {detail ? <Text style={s.cardDetail}>{detail}</Text> : null}
      {variant === "hybrid" && dateText ? <Text style={s.cardDate}>{dateText}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 6 },
  title: { fontFamily: FONT.heading, fontSize: 21, color: C.ink },
  quietChip: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8 },
  quietChipOn: { backgroundColor: C.warnWashAmber, borderColor: C.warnBorder },
  quietChipQuiet: { backgroundColor: C.card, borderColor: C.border },
  quietChipText: { fontWeight: "800", fontSize: 13 },
  hint: { fontSize: 12.5, fontFamily: FONT.body, marginBottom: 10 },
  noticeRow: { marginBottom: 10 },
  noticeText: { fontSize: 13, fontFamily: FONT.body },
  noticeError: { fontSize: 13, fontFamily: FONT.body, color: C.dangerInk },
  empty: { fontSize: 14, fontFamily: FONT.body, paddingVertical: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  card: { flexGrow: 1, alignItems: "center", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, paddingVertical: 16, paddingHorizontal: 8, ...shadow(3) },
  cardMark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  cardLabel: { fontWeight: "800", fontSize: 13, color: C.ink, textAlign: "center" },
  cardDetail: { marginTop: 2, fontSize: 11.5, color: C.muted, textAlign: "center", fontFamily: FONT.body },
  cardDate: { marginTop: 4, fontSize: 11.5, color: C.muted2, textAlign: "center", fontFamily: FONT.body },
  rows: { gap: 8 },
  rowItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowDot: { width: 8, height: 8, borderRadius: 4 },
  rowLabel: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  rowDetail: { flex: 1, fontSize: 13, color: C.muted, fontFamily: FONT.body },
  rowDate: { fontSize: 12, color: C.muted2, fontFamily: FONT.body },
  footer: { marginTop: 24, borderTopWidth: 1, borderTopColor: C.borderSoft, paddingTop: 12, gap: 4 },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  footerText: { fontSize: 12.5, fontFamily: FONT.body, color: C.muted },
  manage: { fontSize: 12.5, fontWeight: "800", color: C.primary, textDecorationLine: "underline" },
});
