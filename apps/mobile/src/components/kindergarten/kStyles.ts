import { StyleSheet } from "react-native";
import { TIERS } from "@mobile/tierTheme";

/** Early tier (Soft Meadow) with the support-level-3 72 pt targets the K screens are designed at. */
const early = TIERS.early;
export const K_PRIMARY = "#7C3AED";
export const K_TARGET = 72;

export const kStyles = StyleSheet.create({
  page: { gap: 14, padding: 18, backgroundColor: early.bg },
  meter: { flexDirection: "row", gap: 5 },
  seg: { height: 12, borderRadius: 99, flex: 1, backgroundColor: early.surface },
  segDone: { backgroundColor: "#2E8B57" },
  segCurrent: { backgroundColor: K_PRIMARY, flex: 2.2 },
  bubble: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#3B82F6", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 22 },
  say: { flex: 1, backgroundColor: early.card, borderRadius: early.radius, padding: 14 },
  sayText: { fontSize: 20, lineHeight: 27, color: early.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  choice: { minWidth: K_TARGET + 16, minHeight: K_TARGET + 16, borderRadius: early.radius, borderWidth: 3, borderColor: early.surface, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  choiceOn: { borderColor: K_PRIMARY, backgroundColor: "#EDE3FE" },
  choiceText: { fontSize: 32, fontWeight: "800", color: early.text },
  counter: { width: K_TARGET, height: K_TARGET, borderRadius: K_TARGET / 2, backgroundColor: "#e23", borderWidth: 5, borderColor: "transparent" },
  counterOn: { borderColor: K_PRIMARY },
  bin: { flex: 1, minHeight: 96, borderRadius: early.radius, borderWidth: 3, borderStyle: "dashed", borderColor: "#F8C4A0", backgroundColor: early.card, alignItems: "center", justifyContent: "center" },
  pill: { borderRadius: 99, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: early.surface, minHeight: 48, justifyContent: "center" },
  pillText: { fontWeight: "700", fontSize: 15, color: early.text },
  cta: { height: K_TARGET, borderRadius: early.radius, backgroundColor: K_PRIMARY, alignItems: "center", justifyContent: "center" },
  ctaOff: { backgroundColor: "#D9D2E6" },
  ctaSecondary: { backgroundColor: early.surface },
  ctaText: { color: "#fff", fontSize: 22, fontWeight: "800" },
  ctaTextDark: { color: early.text, fontSize: 22, fontWeight: "800" },
  info: { borderRadius: 14, padding: 12, backgroundColor: "#EDE3FE" },
  warn: { borderRadius: 14, padding: 12, backgroundColor: "#FFF1CC" },
  ok: { borderRadius: 14, padding: 12, backgroundColor: "#DDF3E6" },
  noteText: { fontSize: 16, color: early.text },
  title: { fontSize: 26, fontWeight: "800", color: early.text, textAlign: "center" },
  h: { fontSize: 18, fontWeight: "700", color: early.text },
  small: { fontSize: 13, color: early.textMuted },
  card: { backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: "#e4def0", padding: 14, gap: 8 },
  option: { minHeight: 56, borderRadius: 12, borderWidth: 2, borderColor: "#e4def0", padding: 12, justifyContent: "center" },
  optionOn: { borderColor: K_PRIMARY, backgroundColor: "#EDE3FE" },
});
