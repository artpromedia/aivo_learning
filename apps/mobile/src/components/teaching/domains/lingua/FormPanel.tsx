import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

export function FormPanel({ form, large, caption }: { form: NonNullable<LinguaState["display"]["form"]>; large?: boolean; caption?: string }) {
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-form">
    <Text style={body} accessibilityLanguage="es" testID="lingua-form-context">{form.context}</Text>
    {!caption?.includes(form.intention) && <Text style={body}>{form.intention}</Text>}
    <Text style={body} accessibilityLanguage="es" testID="lingua-form-cue">{form.cue}</Text>
    <Text style={body} testID="lingua-form-link">{form.link}</Text>
    {!!form.sentence && <View style={s.card}>
      <Text style={body} accessibilityLanguage="es" testID="lingua-form-sentence">{form.sentence}</Text>
      <Text style={body} accessibilityLanguage="es" testID="lingua-form-focus">{form.focus}</Text>
    </View>}
    <Text style={body} testID="lingua-form-features">{form.features}</Text>
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12 }, card: { minWidth: 0, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 } });
