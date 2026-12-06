import React, { createContext, forwardRef, useContext } from "react";
import { StyleSheet, Text as NativeText, TextInput as NativeInput } from "react-native";
import type { TextInputProps, TextProps, TextStyle } from "react-native";
import { LaunchHeading } from "../launch/launchContext";
import { ACTIVE_WORKSPACE_THEME, DYSLEXIA_FONT, FONT } from "../theme";

const InText = createContext(false);
const LearnerReadingCtx = createContext<{ dyslexiaFriendlyFont: boolean; largeText: boolean }>({
  dyslexiaFriendlyFont: false,
  largeText: false,
});

/** Provides canonical learner reading prefs to every ApprovedType Text below. */
export function LearnerReadingProvider({
  dyslexiaFriendlyFont,
  largeText,
  children,
}: {
  dyslexiaFriendlyFont: boolean;
  largeText: boolean;
  children: React.ReactNode;
}) {
  const value = React.useMemo(
    () => ({ dyslexiaFriendlyFont, largeText }),
    [dyslexiaFriendlyFont, largeText],
  );
  return <LearnerReadingCtx.Provider value={value}>{children}</LearnerReadingCtx.Provider>;
}

const approvedFaces = new Set(["AivoHeading", "AivoLabel", "AivoButton", "AivoEyebrow", "AivoBody"]);
function typography(
  style: TextProps["style"],
  heading: boolean,
  nested: boolean,
  reading: { dyslexiaFriendlyFont: boolean; largeText: boolean },
): TextStyle | undefined {
  const resolved = StyleSheet.flatten(style) || {};
  const weight = resolved.fontWeight === "bold" ? 700 : Number(resolved.fontWeight) || 400;

  if (reading.dyslexiaFriendlyFont) {
    const face = heading || weight >= 600 ? DYSLEXIA_FONT.bold : DYSLEXIA_FONT.regular;
    const baseSize = typeof resolved.fontSize === "number" ? resolved.fontSize : undefined;
    const lineHeight =
      typeof resolved.lineHeight === "number"
        ? Math.max(resolved.lineHeight, baseSize ? Math.round(baseSize * 1.6) : resolved.lineHeight)
        : baseSize
          ? Math.round(baseSize * 1.6)
          : undefined;
    return {
      fontFamily: face,
      fontWeight: "normal",
      letterSpacing: Math.max(typeof resolved.letterSpacing === "number" ? resolved.letterSpacing : 0, 0.5),
      ...(lineHeight !== undefined ? { lineHeight } : {}),
    };
  }

  if (ACTIVE_WORKSPACE_THEME !== "warm") return;
  if (resolved.fontFamily) {
    if (approvedFaces.has(resolved.fontFamily)) return { fontWeight: "normal" };
    return;
  }
  if (nested && !heading && resolved.fontWeight === undefined) return;
  const display = heading || (!nested && (resolved.fontSize ?? 0) >= 24 && weight >= 600);
  const face = display ? FONT.heading : weight >= 750 ? FONT.adultExtraBold
    : weight >= 700 ? FONT.adultBold : weight >= 500 ? FONT.adultMd : FONT.adultRegular;
  return { fontFamily: face, fontWeight: "normal" };
}

// Preserve native refs, nested emphasis, platform fallbacks and Dynamic Type.
export type Text = NativeText;
export const Text = forwardRef<NativeText, TextProps>(function ApprovedText(props, ref) {
  const nested = useContext(InText);
  const reading = useContext(LearnerReadingCtx);
  const heading = props.accessibilityRole === "header" || props.role === "heading";
  const register = useContext(LaunchHeading);
  const headingRef = React.useCallback((node: NativeText | null) => {
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
    register?.(node);
  }, [ref, register]);
  const style = typography(props.style, heading, nested, reading);
  return <InText.Provider value={true}><NativeText {...props} ref={heading && register ? headingRef : ref} style={[props.style, style]} /></InText.Provider>;
});
export type TextInput = NativeInput;
export const TextInput = Object.assign(forwardRef<NativeInput, TextInputProps>(function ApprovedInput(props, ref) {
  const reading = useContext(LearnerReadingCtx);
  return <NativeInput {...props} ref={ref} style={[props.style, typography(props.style, false, false, reading)]} />;
}), {State: NativeInput.State});
