/**
 * E2E-02 / CC-1: on the parent's homework tab for one child (LearnerDetail →
 * Homework), what the Homework Helper cannot do for the child right now and
 * what the parent can do about it. Read from the parent homework list
 * (`GET /api/tutors/homework/parent/:parentId`, `children[].helper`).
 *
 *   photo reading off      → typed homework and PDFs with text still work
 *   chat needs permission  → the route to Privacy, where the parent allows
 *                            partner AI for this child
 *   chat off for now       → the child can still work through the steps
 *   chat had a problem     → it may work if the child tries again
 *
 * A failed read says so and offers a retry; it never reads as "all on".
 */
import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { ParentCard, ParentPressable as Pressable } from "@mobile/components/mobile-parent";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { getParentHomeworkHelpers, type ChildHomeworkHelper } from "@mobile/lib/homeworkHelper";

export function HomeworkHelperStatus({
  parentId,
  learnerId,
  learnerName,
  onOpenPrivacy,
}: {
  parentId: string;
  learnerId: string;
  learnerName: string;
  onOpenPrivacy: () => void;
}) {
  const t = useTranslations("homeworkHelperAvailability.parent");
  const result = useData<ChildHomeworkHelper[]>(() => getParentHomeworkHelpers(parentId), [parentId], []);
  const name = { name: learnerName };

  if (result.status === "loading") {
    return (
      <ParentCard testID="learner-detail-helper-status">
        <Text style={s.head}>{t("title")}</Text>
        <Text style={s.line} accessibilityLiveRegion="polite">{t("loading")}</Text>
      </ParentCard>
    );
  }

  const child = result.status === "success" ? (result.data ?? []).find((c) => c.learnerId === learnerId) : undefined;
  if (!child) {
    return (
      <ParentCard testID="learner-detail-helper-status">
        <Text style={s.head}>{t("title")}</Text>
        <Text style={s.line} accessibilityRole="alert" testID="learner-detail-helper-load-failed">
          {t("loadFailed", name)}
        </Text>
        <Pressable onPress={result.reload} accessibilityRole="button" testID="learner-detail-helper-retry" style={s.cta}>
          <Text style={s.ctaText}>{t("retry")}</Text>
        </Pressable>
      </ParentCard>
    );
  }

  const chat = child.helperChat;
  // A missing or unreadable chat block is not "on": say it had a problem.
  const chatStep = !chat ? "try_again" : chat.state === "available" ? null : chat.nextStep ?? "try_again";
  const allOn = child.photoReading && chatStep === null;

  return (
    <ParentCard testID="learner-detail-helper-status">
      <Text style={s.head} accessibilityRole="header">{t("title")}</Text>
      {allOn ? (
        <Text style={s.line} testID="learner-detail-helper-all-on">{t("allOn", name)}</Text>
      ) : (
        <View style={s.list}>
          <Text style={s.line} testID="learner-detail-helper-typed-on">{t("typedOn", name)}</Text>
          {!child.photoReading ? (
            <Text style={s.line} testID="learner-detail-helper-photo-off">{t("photoOff", name)}</Text>
          ) : null}
          {chatStep === "ask_grown_up" ? (
            <View style={s.list}>
              <Text style={s.line} testID="learner-detail-helper-chat-needs-permission">{t("chatNeedsPermission", name)}</Text>
              <Pressable
                onPress={onOpenPrivacy}
                accessibilityRole="button"
                testID="learner-detail-helper-open-privacy"
                style={s.cta}
              >
                <Text style={s.ctaText}>{t("openPrivacy")}</Text>
              </Pressable>
            </View>
          ) : null}
          {chatStep === "keep_working" ? (
            <Text style={s.line} testID="learner-detail-helper-chat-off">{t("chatOff", name)}</Text>
          ) : null}
          {chatStep === "try_again" ? (
            <Text style={s.line} testID="learner-detail-helper-chat-try-again">{t("chatTryAgain", name)}</Text>
          ) : null}
        </View>
      )}
    </ParentCard>
  );
}

const s = StyleSheet.create({
  head: { fontFamily: FONT.headingMd, fontSize: 16, color: C.ink, marginBottom: 6 },
  list: { gap: 8 },
  line: { fontSize: 14, color: C.ink, lineHeight: 21, fontFamily: FONT.adultRegular },
  cta: { alignSelf: "flex-start", borderWidth: 1, borderColor: C.actionBg, borderRadius: 8, paddingHorizontal: 13, minHeight: 44, justifyContent: "center" },
  ctaText: { color: C.actionBg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
});
