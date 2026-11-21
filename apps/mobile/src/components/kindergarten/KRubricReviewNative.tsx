import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { rubricComplete, type KResult, type KRubricReviewItem } from "./kModel";
import { kStyles as s } from "./kStyles";

/** K-A2 — teacher rubric review of a K summative (K3); a 409 becomes read-only "already checked". */
export type KReviewDecision = "confirm" | "needs_another_look";

export interface KRubricReviewNativeProps {
  review: KRubricReviewItem;
  onDecide: (scores: Record<string, number>, decision: KReviewDecision) => Promise<KResult<unknown>>;
}

export function KRubricReviewNative({ review, onDecide }: KRubricReviewNativeProps) {
  const t = useTranslations("learner.kindergarten");
  const [scores, setScores] = React.useState<Record<string, number>>({});
  const [state, setState] = React.useState<{ kind: "idle" | "saving" | "decided" | "failed" | "alreadyDecided"; by?: string }>({ kind: "idle" });

  React.useEffect(() => {
    setScores({});
    setState({ kind: "idle" });
  }, [review.responseId]);

  const locked = state.kind === "decided" || state.kind === "alreadyDecided";
  const complete = rubricComplete(review.criteria, scores);

  async function decide(decision: KReviewDecision) {
    if (decision === "confirm" && !complete) return;
    setState({ kind: "saving" });
    const r = await onDecide(scores, decision);
    if (r.ok) setState({ kind: "decided" });
    else if (r.status === 409) setState({ kind: "alreadyDecided", by: r.decidedBy ?? "" });
    else setState({ kind: "failed" });
  }

  return (
    <View style={s.card} testID="k-rubric-review">
      <Text style={s.h}>{review.title} · {review.learnerName}</Text>
      <Text style={s.noteText}>{t("review.answer", { answer: review.answer })}</Text>
      {review.touches != null && review.objects != null ? (
        <Text style={s.small}>{t("review.trace", { touches: String(review.touches), objects: String(review.objects) })}</Text>
      ) : null}
      {review.criteria.map((c) => (
        <View key={c.id} style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={c.description}>
          <Text style={s.pillText}>{c.description}</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {c.levels.map((l) => (
              <Pressable
                key={l.score}
                accessibilityRole="radio"
                accessibilityHint={l.descriptor}
                accessibilityState={{ checked: scores[c.id] === l.score, disabled: locked }}
                disabled={locked}
                testID={`k-rubric-${c.id}-${l.score}`}
                style={[s.option, { flex: 1 }, scores[c.id] === l.score && s.optionOn]}
                onPress={() => setScores((x) => ({ ...x, [c.id]: l.score }))}
              >
                <Text style={[s.pillText, { fontSize: 13, textAlign: "center" }]}>{l.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      {state.kind === "alreadyDecided" ? (
        <View style={s.info} testID="k-review-already"><Text style={s.noteText}>{t("review.alreadyChecked", { name: state.by ?? "" })}</Text></View>
      ) : null}
      {state.kind === "failed" ? <View style={s.warn} accessibilityRole="alert"><Text style={s.noteText}>{t("submitFailed")}</Text></View> : null}
      {!locked ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !complete || state.kind === "saving" }}
            disabled={!complete || state.kind === "saving"}
            testID="k-review-confirm"
            style={[s.cta, { flex: 1, height: 52 }, (!complete || state.kind === "saving") && s.ctaOff]}
            onPress={() => void decide("confirm")}
          >
            <Text style={[s.ctaText, { fontSize: 16 }]}>{t("review.confirm")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={state.kind === "saving"} style={[s.cta, s.ctaSecondary, { flex: 1, height: 52 }]} onPress={() => void decide("needs_another_look")}>
            <Text style={[s.ctaTextDark, { fontSize: 16 }]}>{t("review.anotherLook")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
