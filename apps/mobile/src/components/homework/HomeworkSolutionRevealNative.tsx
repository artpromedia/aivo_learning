import * as React from "react";
import { Modal, Pressable, View, StyleSheet } from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { C, FONT, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import { useErrorText, useSupportRefText, type ResultError } from "@mobile/lib/useErrorText";
import { discoveryFailure } from "@/lib/discovery-hold";
import type {
  HomeworkSolutionRevealBlock,
  HomeworkSolutionRevealItem,
  HomeworkSolutionRevealReply,
} from "@/lib/contracts/types";

export function HomeworkSolutionRevealNative({
  sessionId,
  locale,
  itemNumber,
  questionRevision,
  questionId,
  initialBlock,
  reply,
  onDiscoveryGate,
  onReadAloud,
}: {
  sessionId: string;
  locale: string;
  itemNumber: string;
  questionRevision?: number;
  questionId?: string;
  initialBlock?: HomeworkSolutionRevealBlock;
  reply?: HomeworkSolutionRevealReply | null;
  onDiscoveryGate: (gate: "hold" | "unavailable", retry: () => void) => void;
  onReadAloud?: (text: string) => void;
}) {
  const t = useTranslations("homeworkSolutionReveal");
  const errorText = useErrorText();
  const supportRefText = useSupportRefText();
  const [items, setItems] = React.useState<Record<string, HomeworkSolutionRevealItem>>(
    () => Object.fromEntries(
      Object.values(initialBlock?.items ?? {}).map((item) => [`${item.itemNumber}:${item.questionRevision}`, item]),
    ),
  );
  const [confirming, setConfirming] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [retryAvailable, setRetryAvailable] = React.useState(true);
  const [error, setError] = React.useState<ResultError | null>(null);
  const [showSupportRef, setShowSupportRef] = React.useState(false);
  React.useEffect(() => setRetryAvailable(true), [itemNumber, questionRevision]);

  React.useEffect(() => {
    if (initialBlock) {
      setItems((current) => {
        const merged = { ...current };
        for (const item of Object.values(initialBlock.items)) {
          const key = `${item.itemNumber}:${item.questionRevision}`;
          if (merged[key]?.state === "revealed" && item.state !== "revealed") continue;
          merged[key] = item;
        }
        return merged;
      });
    }
  }, [initialBlock]);
  React.useEffect(() => {
    if (reply) setItems((current) => {
      const key = `${reply.itemNumber}:${reply.questionRevision}`;
      if (current[key]?.state === "revealed" && reply.state !== "revealed") return current;
      return { ...current, [key]: reply };
    });
  }, [reply]);

  const current = questionRevision === undefined ? undefined : items[`${itemNumber}:${questionRevision}`];
  const stale = error?.code === "stale_question_revision" || Object.values(items).some((entry) =>
    questionRevision !== undefined &&
    entry.itemNumber === itemNumber &&
    entry.questionRevision !== questionRevision &&
    entry.state === "revealed",
  );
  const reveal = React.useCallback(async () => {
    if (!current || current.state !== "available" || !current.available || busy) return;
    setBusy(true);
    setError(null);
    const result = await api.revealHomeworkSolution(sessionId, {
      itemNumber,
      questionRevision: current.questionRevision,
      ...(questionId ?? current.itemId ? { questionId: questionId ?? current.itemId } : {}),
      locale,
    });
    setBusy(false);
    if (result.status === "success" && result.data?.solutionReveal) {
      const next = result.data.solutionReveal;
      setItems((value) => ({ ...value, [`${next.itemNumber}:${next.questionRevision}`]: next }));
      setCollapsed(next.replayed !== false);
      return;
    }
    const gate = result.status === "error" ? discoveryFailure(result.error) : null;
    if (gate) {
      onDiscoveryGate(gate, () => void reveal());
      return;
    }
    if (result.status !== "error") return;
    const apiError = result.error;
    if (!apiError) return;
    const code = apiError.code ?? "";
    if (code === "solution_reveal_not_eligible" || code === "unconfirmed_question" ||
      code === "session_already_completed" || code === "assignment_cancelled") {
      setItems((value) => ({
        ...value,
        [`${itemNumber}:${current.questionRevision}`]: { ...current, state: "keep_going", available: false },
      }));
    } else if (code === "stale_question_revision") {
      setError({ code });
    } else if (code === "solution_reveal_in_progress" || code === "solution_reveal_verification_required" ||
      code === "solution_reveal_blocked") {
      const details = apiError.details && typeof apiError.details === "object"
        ? apiError.details as { body?: { error?: unknown }; error?: unknown }
        : {};
      const bodyError = details.body?.error ?? details.error;
      setError({ code, message: typeof bodyError === "string" ? bodyError : apiError.message });
    } else if (code === "solution_reveal_unavailable" || code === "SVC_503" || apiError.ref === "AIVO-TUTOR-503") {
      setError({ code: "solution_reveal_unavailable" });
    }
  }, [current, busy, sessionId, itemNumber, questionId, locale, onDiscoveryGate]);

  const shown = current?.state === "revealed" ? current.revealed : undefined;
  if (!(current?.state === "available" && current.available) && !shown && !stale) return null;
  const verification = (code: string, text: string) =>
    code === "checked_against_answer_key" ? t("checkedAgainstAnswerKey")
      : code === "checked_by_solver" ? t("checkedByCalculator")
        : code === "cross_checked" ? t("crossChecked")
          : code === "not_checked" ? t("notChecked")
              : code === "example_approach" ? t("exampleApproach")
                : text;
  const spokenText = shown
    ? [
        ...shown.steps.map((step) => [step.say, step.work].filter(Boolean).join(" ")),
        shown.finalAnswer !== null ? `${t("answer")}: ${shown.finalAnswer}` : null,
        verification(shown.statement.code, shown.statement.text),
      ].filter(Boolean).join(". ")
    : "";

  return (
    <View style={styles.card} testID="homework-solution-reveal">
      {shown ? (
        <>
          <Pressable accessibilityRole="button" onPress={() => setCollapsed((value) => !value)} style={styles.button}>
            <Text style={styles.buttonText}>{collapsed ? t("resumeCollapsed") : t("collapse")}</Text>
          </Pressable>
          {!collapsed ? (
            <View testID="homework-revealed-solution" accessibilityLiveRegion="polite">
              {shown.steps.map((step, index) => (
                <Text key={index} style={styles.body}>{step.say}{step.work ? ` ${step.work}` : ""}</Text>
              ))}
              {shown.finalAnswer !== null ? <Text style={styles.answer}>{t("answer")}: {shown.finalAnswer}</Text> : null}
              <Text style={styles.note}>{verification(shown.statement.code, shown.statement.text)}</Text>
              {onReadAloud ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("readAloud")}
                  onPress={() => onReadAloud(spokenText)}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>{t("readAloud")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </>
      ) : stale ? (
        <Text accessibilityRole="alert">{t("staleRevision")}</Text>
      ) : (
        <>
          {error ? (
            <View accessibilityLiveRegion="polite">
              <Text>{error.code === "solution_reveal_in_progress" ? t("inProgress")
                : error.code === "solution_reveal_verification_required" ? t("verificationRequired")
                  : error.code === "solution_reveal_unavailable" || error.code === "SVC_503" ? t("unavailable")
                    : error.code === "solution_reveal_blocked" && error.message ? error.message
                      : errorText(error, t("unavailable"))}</Text>
              {supportRefText(error) ? (
                showSupportRef ? (
                  <Text style={styles.note} testID="homework-solution-support-ref">{supportRefText(error)}</Text>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowSupportRef(true)}
                    style={styles.button}
                    testID="homework-solution-tell-grownup"
                  >
                    <Text style={styles.buttonText}>{t("tellGrownUp")}</Text>
                  </Pressable>
                )
              ) : null}
              {(error.code === "solution_reveal_in_progress" || error.code === "solution_reveal_unavailable" || error.code === "SVC_503") && retryAvailable ? (
                <Pressable accessibilityRole="button" onPress={() => { setRetryAvailable(false); setShowSupportRef(false); void reveal(); }} style={styles.button}><Text style={styles.buttonText}>{t("retry")}</Text></Pressable>
              ) : null}
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setConfirming(true)} style={styles.button}>
              <Text style={styles.buttonText}>{t("showFullSolution")}</Text>
            </Pressable>
          )}
          <Modal transparent visible={confirming} animationType="fade" onRequestClose={() => setConfirming(false)}>
            <View style={styles.backdrop}>
              <View style={styles.sheet}>
                <Text style={styles.title}>{t("confirmTitle")}</Text>
                <Text style={styles.body}>{t("confirmBody", { n: itemNumber })}</Text>
                <View style={styles.actions}>
                  <Pressable accessibilityRole="button" onPress={() => setConfirming(false)} style={styles.button}>
                    <Text style={styles.buttonText}>{t("keepWorking")}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setConfirming(false); void reveal(); }} style={styles.primary}>
                    <Text style={styles.primaryText}>{t("showSolution")}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: SPACE.md, padding: SPACE.md, borderRadius: 16, borderWidth: 1, borderColor: C.warmControlBorder, backgroundColor: C.white },
  button: { minHeight: 44, justifyContent: "center" },
  buttonText: { color: C.teal, fontFamily: FONT.bodyBold },
  body: { marginTop: SPACE.sm, color: C.ink },
  answer: { marginTop: SPACE.md, color: C.ink, fontFamily: FONT.bodyBold },
  note: { marginTop: SPACE.md, color: C.warmInkSoft },
  backdrop: { flex: 1, justifyContent: "center", padding: SPACE.lg, backgroundColor: C.modalBackdrop },
  sheet: { padding: SPACE.lg, borderRadius: 18, backgroundColor: C.white },
  title: { color: C.ink, fontFamily: FONT.bodyBold, fontSize: 20 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: SPACE.sm, marginTop: SPACE.lg },
  primary: { minHeight: 44, justifyContent: "center", paddingHorizontal: SPACE.md, borderRadius: 22, backgroundColor: C.teal },
  primaryText: { color: C.white, fontFamily: FONT.bodyBold },
});
