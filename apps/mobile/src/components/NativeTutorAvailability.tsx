import * as React from "react";
import { View } from "react-native";
import { Text } from "./ApprovedType";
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
  return (
    <View testID={`tutors-card-${tutorKey}-availability-${state}`}>
      {state !== "available" && <Text>{t(state)}</Text>}
    </View>
  );
}
