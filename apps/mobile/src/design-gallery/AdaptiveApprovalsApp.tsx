import * as React from "react";
import { ActivityIndicator, Platform } from "react-native";
import { useFonts } from "expo-font";
import { C } from "../theme";
import { useFonts as useManrope, Manrope_600SemiBold } from "@expo-google-fonts/manrope";
import { useFonts as useDMSans, DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold } from "@expo-google-fonts/dm-sans";
import AdaptiveApprovalsGallery, { type MobileGalleryInitial } from "./AdaptiveApprovalsGallery";
import { captureCases } from "../../../web/src/app/design-system/adaptive-approvals/specimens";

export default function AdaptiveApprovalsApp() {
  const [headings] = useManrope({ Manrope_600SemiBold });
  const [body] = useDMSans({ DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold });
  const [mono] = useFonts({ JetBrainsMono: require("./assets/JetBrainsMono-Regular.ttf") });
  let initial: MobileGalleryInitial = {};
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    initial = { ...captureCases.find(c => c.id === params.get("case")), locale: params.get("mode") === "ar" ? "ar" : "en", low: params.get("mode") === "low" };
  }
  if (!headings || !body || !mono) return <ActivityIndicator color={C.actionBg} />;
  return <AdaptiveApprovalsGallery {...initial} />;
}
