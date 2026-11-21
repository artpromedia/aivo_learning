import * as React from "react";
import { View, Pressable } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { receiptEvidence } from "@/lib/tutor-stage/surfaceScoring";
import type { SurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";

export function SurfaceReceiptReview({ review, lessonApplyUnavailable = false }: { review: SurfaceSubmission; lessonApplyUnavailable?: boolean }) {
  const t = useTranslations("surfaceScoring");
  const [interpretation, setInterpretation] = React.useState("");
  const evidence = review.receipt ? receiptEvidence(review.receipt) : null;
  const button = { minHeight: 48, justifyContent: "center" as const, padding: 12, borderWidth: 1, borderColor: C.muted, borderRadius: 12, marginTop: 8 };
  return (
    <View testID="surface-receipt-review" accessibilityLabel={t("title")} style={{ padding: 16, marginTop: 12, borderWidth: 1, borderColor: C.muted, borderRadius: 12 }}>
      <Text accessibilityLiveRegion="polite">{t(review.status === "receipt" && evidence ? evidence : review.status)}</Text>
      {!review.artifact && review.canRecover ? <Text>{t("requestReferenceOnly")}</Text> : null}
      {review.receipt ? <Text>{review.receipt.feedback}</Text> : null}
      {review.receipt && !review.receipt.receiptId && evidence === "needs_confirmation" ? <Text>{t("ux_only")}</Text> : null}
      {review.receipt && lessonApplyUnavailable ? <Text>{t("lessonApplyUnavailable")}</Text> : null}
      {review.artifact ? <View><Text>{t("captured")}</Text><Text>{review.artifact.answer !== undefined ? String(review.artifact.answer) : review.artifact.selectedChoiceId ?? t("ink", { count: review.artifact.inkStrokes?.length ?? 0 })}</Text></View> : null}
      {review.receipt?.verdict === "needs_confirmation" ? (
        review.confirmationPolicy !== "text" ? <Text>{t(review.confirmationPolicy)}</Text> :
        <View>
          <Text>{t("interpretation")}</Text>
          <TextInput accessibilityLabel={t("interpretation")} maxLength={4000} value={interpretation} onChangeText={setInterpretation} multiline style={{ minHeight: 96, borderWidth: 1, borderColor: C.muted, padding: 12, borderRadius: 12 }} />
          <Text>{t("confirmationNote")}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !review.canConfirm || !interpretation.trim() }} disabled={!review.canConfirm || !interpretation.trim()} onPress={() => void review.confirm(interpretation)} style={button}><Text>{t("confirm")}</Text></Pressable>
        </View>
      ) : null}
      {review.canRecover ? <Pressable accessibilityRole="button" onPress={() => void review.recover()} style={button}><Text>{t("recover")}</Text></Pressable> : null}
    </View>
  );
}
