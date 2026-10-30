import * as React from "react";
import { Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import {
  tutorAvailabilityState,
  type AvailabilityResult,
} from "@/lib/api/effective-availability";

export function NativeTutorAvailability({
  result,
  tutorKey,
}: {
  result: AvailabilityResult;
  tutorKey: string;
}) {
  const t = useTranslations("tutorAvailability");
  const state = tutorAvailabilityState(result, tutorKey);
  const coverage =
    result.status === "ready"
      ? result.perTutor[tutorKey]?.reviewedCoverage
      : null;
  return (
    <View testID={`tutors-card-${tutorKey}-availability-${state}`}>
      {state !== "available" && <Text>{t(state)}</Text>}
      {coverage && (
        <Text style={{ fontSize: 12 }}>
          {t("reviewed", {
            n: coverage.reviewedObjectives,
            m: coverage.totalObjectives,
          })}
        </Text>
      )}
    </View>
  );
}
