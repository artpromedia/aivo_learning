import * as React from "react";
import { StyleSheet } from "react-native";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { FONT, SPACE, shadow } from "@mobile/theme";

export const ACCESS = NATIVE_TOKENS.access;
export const AccessSurface = React.createContext(false);

/** Opt-in styles for account access. Do not recolor the rest of Settings. */
export const access = StyleSheet.create({
  page: { flex: 1, backgroundColor: ACCESS.page },
  scroll: {
    flexGrow: 1, justifyContent: "center", paddingHorizontal: SPACE.md,
    // Allow the existing anonymous language picker to sit above the task.
    paddingTop: ACCESS.learnerTarget + SPACE.md, paddingBottom: SPACE.xl,
    backgroundColor: ACCESS.page,
  },
  card: {
    alignSelf: "center", width: "100%", maxWidth: 482, padding: SPACE.lg,
    gap: SPACE.md, borderWidth: 1, borderColor: ACCESS.line, borderRadius: ACCESS.cardRadius,
    backgroundColor: ACCESS.surface, ...shadow(2),
  },
  section: {
    width: "100%", maxWidth: 540, alignSelf: "center", gap: SPACE.md,
    padding: SPACE.md, backgroundColor: ACCESS.surface,
    borderRadius: ACCESS.cardRadius, borderColor: ACCESS.line, borderWidth: 1,
  },
  header: { alignItems: "center", padding: 0, paddingBottom: SPACE.sm, borderBottomWidth: 0, backgroundColor: ACCESS.surface },
  brand: { alignSelf: "center", width: 116, height: 44, marginBottom: SPACE.sm },
  button: { borderRadius: ACCESS.buttonRadius, minHeight: ACCESS.adultTarget, borderWidth: 1 },
  buttonText: { fontFamily: FONT.adultBold },
  label: { fontFamily: FONT.adultBold, color: ACCESS.ink },
  title: { fontFamily: FONT.adultExtraBold, fontSize: 24, color: ACCESS.ink, textAlign: "center" },
  body: { fontFamily: FONT.adult, fontSize: 16, lineHeight: 24, color: ACCESS.muted },
  note: {
    fontFamily: FONT.adult, fontSize: 16, lineHeight: 24, color: ACCESS.ink,
    borderRadius: ACCESS.fieldRadius, padding: SPACE.md, backgroundColor: ACCESS.tint,
  },
  divider: { textAlign: "center", fontFamily: FONT.adultBold, fontSize: 15, color: ACCESS.muted },
  field: {
    minHeight: ACCESS.adultTarget, color: ACCESS.ink, fontFamily: FONT.adult, fontSize: 16,
    backgroundColor: ACCESS.surface, borderRadius: ACCESS.fieldRadius,
  },
  secret: { gap: SPACE.xs },
  reveal: { alignSelf: "flex-end", maxWidth: "100%" },
  focus: { outlineColor: ACCESS.focus, outlineWidth: 3, outlineOffset: 2 },
});
