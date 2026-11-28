import React, { createContext, forwardRef, useContext } from "react";
import { StyleSheet, Text as NativeText, TextInput as NativeInput } from "react-native";
import type { TextInputProps, TextProps, TextStyle } from "react-native";
import { LaunchHeading } from "../launch/launchContext";
import { ACTIVE_WORKSPACE_THEME, FONT } from "../theme";

const InText = createContext(false);
const approvedFaces = new Set(["AivoHeading", "AivoLabel", "AivoButton", "AivoEyebrow", "AivoBody"]);
function typography(style: TextProps["style"], heading: boolean, nested: boolean): TextStyle | undefined {
  if (ACTIVE_WORKSPACE_THEME !== "warm") return;
  const resolved = StyleSheet.flatten(style) || {};
  if (resolved.fontFamily) {
    if (approvedFaces.has(resolved.fontFamily)) return { fontWeight: "normal" };
    return;
  }
  if (nested && !heading && resolved.fontWeight === undefined) return;
  const weight = resolved.fontWeight === "bold" ? 700 : Number(resolved.fontWeight) || 400;
  const display = heading || (!nested && (resolved.fontSize ?? 0) >= 24 && weight >= 600);
  const face = display ? FONT.heading : weight >= 750 ? FONT.adultExtraBold
    : weight >= 700 ? FONT.adultBold : weight >= 500 ? FONT.adultMd : FONT.adultRegular;
  return { fontFamily: face, fontWeight: "normal" };
}

// Preserve native refs, nested emphasis, platform fallbacks and Dynamic Type.
export type Text = NativeText;
export const Text = forwardRef<NativeText, TextProps>(function ApprovedText(props, ref) {
  const nested = useContext(InText);
  const heading = props.accessibilityRole === "header" || props.role === "heading";
  const register = useContext(LaunchHeading);
  const headingRef = React.useCallback((node: NativeText | null) => {
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
    register?.(node);
  }, [ref, register]);
  const style = typography(props.style, heading, nested);
  return <InText.Provider value={true}><NativeText {...props} ref={heading && register ? headingRef : ref} style={[props.style, style]} /></InText.Provider>;
});
export type TextInput = NativeInput;
export const TextInput = Object.assign(forwardRef<NativeInput, TextInputProps>(function ApprovedInput(props, ref) {
  return <NativeInput {...props} ref={ref} style={[props.style, typography(props.style, false, false)]} />;
}), {State: NativeInput.State});
