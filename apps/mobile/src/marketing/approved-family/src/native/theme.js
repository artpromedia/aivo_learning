import { Platform } from "react-native";
import { contains } from "../content/pages";
export const C = {
  paper: "#FFFAF1",
  white: "#FFFFFF",
  ink: "#143F35",
  muted: "#425C52",
  violet: "#6836AA",
  lav: "#E9DCFA",
  sage: "#D9E9D5",
  peach: "#FFD7B9",
  line: "#CED6C9",
  cream: "#FFF3DA",
};
export const F = {
  head: "AivoHeading",
  body: "AivoBody",
  label: "AivoLabel",
  button: "AivoButton",
  eyebrow: "AivoEyebrow",
  serif: Platform.select({ android: "serif", default: "Georgia" }),
};
export const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
export const boxBorder = { borderWidth: 1, borderColor: C.line };
export const rule = { borderBottomWidth: 1, borderBottomColor: C.line };
export const pill = {
  borderRadius: 99,
  minHeight: 44,
  paddingVertical: 7,
  paddingHorizontal: 16,
  justifyContent: "center",
  alignItems: "center",
};
export const wrapRow = {
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
};
export const baseText = {
  fontFamily: F.body,
  fontSize: 17,
  lineHeight: 26.35,
  color: C.ink,
  includeFontPadding: false,
};
const typography = (family, size, ratio = 1.55, color = C.ink, track = 0) => ({
  fontFamily: family,
  fontSize: size,
  lineHeight: size * ratio,
  color,
  letterSpacing: size * track,
});
export function textStyle(n, parent, trail, w) {
  const is = (c) => contains(n, c),
    inside = (c) => trail.includes(c),
    phone = w <= 760,
    tag = n.t;
  let s = { ...baseText };
  if (tag === "p") s.color = C.muted;
  if (tag === "h1" || tag === "h2" || tag === "h3") {
    let size =
      tag === "h1"
        ? clamp(49.6, w * 0.059, 90.4)
        : tag === "h2"
          ? clamp(33.6, w * 0.04, 60.8)
          : clamp(23.2, w * 0.022, 32.8);
    if (tag === "h1" && inside("hero") && phone)
      size = w <= 385 ? 45.6 : clamp(44.8, w * 0.1, 72);
    if (tag === "h2" && (inside("plan") || inside("bandend")))
      size = clamp(28.8, w * 0.03, 44.8);
    if (tag === "h3" && inside("stage-panel"))
      size = clamp(28.8, w * 0.034, 48);
    if (tag === "h3" && inside("fraction-card"))
      size = clamp(22.4, w * 0.0215, 32);
    if (tag === "h3" && inside("pilot-top")) size = clamp(24, w * 0.03, 40);
    if (tag === "h3" && inside("chart")) size = 23.2;
    s = typography(
      F.head,
      size,
      1.07,
      inside("bandend") ? C.white : C.ink,
      -0.052,
    );
  }
  if (is("ey")) s = typography(F.eyebrow, 14.08, 1.55, C.violet, 0.04);
  if (is("lead"))
    s = typography(F.body, clamp(17.28, w * 0.016, 21.12), 1.52, C.muted);
  if (is("example")) s = typography(F.button, 14.08, 1.55, C.violet);
  if (tag === "small" || is("fine"))
    s = typography(F.body, 14.56, 1.55, C.muted);
  if (tag === "blockquote")
    s = typography(F.serif, clamp(21.12, w * 0.021, 30.4), 1.38, C.ink, -0.025);
  if (tag === "figcaption") s = typography(F.body, 15.2, 1.55, C.muted);
  if (tag === "h4")
    s = typography(
      F.button,
      inside("pilot-metric") ? 13.92 : 17.6,
      1.3,
      inside("pilot-metric") ? C.muted : C.ink,
    );
  if (is("price"))
    s = typography(F.head, clamp(40, w * 0.045, 65.6), 1.1, C.ink, -0.065);
  if (is("intro-note") || is("result") || is("comp-hint"))
    s.fontFamily = F.label;
  if (tag === "p" && inside("pilot-metric"))
    s = typography(F.head, clamp(16, w * 0.015, 20.8), 1.35);
  if (is("disclose") || is("pilot-note"))
    s = typography(F.body, 13.44, 1.5, C.muted);
  if (is("file-profile")) s.fontFamily = F.label;
  if (is("file-grade")) s = typography(F.body, 14.4, 1.5, C.muted);
  if (is("file-id")) s = typography(F.head, 16, 1.4, C.violet);
  if (tag === "strong" || tag === "b") s.fontFamily = F.button;
  if (tag === "a" || tag === "button" || tag === "summary")
    s.fontFamily = F.label;
  if (is("btn"))
    s = typography(F.button, 16, 1.25, is("inverse") ? C.ink : C.white);
  if (is("under") || inside("pnav") || inside("sources"))
    Object.assign(s, {
      color: C.violet,
      textDecorationLine: "underline",
      fontFamily: F.button,
    });
  if (inside("footlinks")) Object.assign(s, { fontSize: 15.2, color: C.muted });
  if (inside("audrow")) {
    s.color = tag === "small" ? "#E3ECE4" : C.white;
    if (tag === "strong") s.fontSize = phone ? 17.6 : 19.52;
  }
  return s;
}
export function boxStyle(n, parent, trail, w, index) {
  const s = {},
    is = (c) => contains(n, c),
    inside = (c) => trail.includes(c),
    phone = w <= 760,
    tag = n.t;
  if (is("wrap"))
    Object.assign(s, {
      width: "100%",
      alignSelf: "center",
      maxWidth: is("wide") ? 1460 : 1232,
      paddingHorizontal: clamp(18.4, w * 0.049, 80),
    });
  if (is("section"))
    s.paddingVertical = phone ? 41.6 : clamp(48, w * 0.062, 96);
  if (is("tight")) s.paddingVertical = clamp(40, w * 0.045, 67.2);
  for (const [k, v] of Object.entries({
    bgwhite: C.white,
    bglav: "#EFE5FC",
    bgsage: "#E5EFDF",
    bgpeach: "#FFF0DF",
    audband: C.ink,
    bandend: C.violet,
  }))
    if (is(k)) s.backgroundColor = v;
  if (is("hero"))
    Object.assign(s, { paddingVertical: phone ? 32 : clamp(32, w * 0.04, 72) });
  if (is("pagetop"))
    Object.assign(s, {
      paddingTop: phone ? 32 : 48,
      paddingBottom: 33.6,
      maxWidth: 950,
    });
  if (is("sectionhead")) s.maxWidth = 835;
  if (is("ey")) s.marginBottom = 16;
  if (is("lead"))
    Object.assign(s, {
      marginTop: inside("hero") || inside("pagetop") ? 19.2 : 16,
      maxWidth: inside("hero") ? (phone ? 470 : 460) : 790,
    });
  if (is("act") || is("pnav"))
    Object.assign(s, wrapRow, {
      columnGap: 22,
      rowGap: 10,
      marginTop: is("act") ? 26.4 : 17.6,
    });
  if (is("btn"))
    Object.assign(s, pill, {
      backgroundColor: is("inverse") ? C.cream : C.violet,
      minHeight: 48,
      paddingHorizontal: 23,
      paddingVertical: 11.2,
    });
  if (is("under"))
    Object.assign(s, {
      minHeight: 44,
      justifyContent: "center",
      alignSelf: "flex-start",
    });
  if (is("fine") || (tag === "small" && inside("hero"))) s.marginTop = 12;
  if (is("heroart"))
    Object.assign(s, { paddingRight: 8.8, paddingBottom: 10.4 });
  if (is("audrow")) s.paddingVertical = phone ? 8.8 : 25.6;
  if (tag === "a" && inside("audrow"))
    Object.assign(
      s,
      { paddingHorizontal: phone ? 0 : 15, paddingVertical: phone ? 9.6 : 0 },
      index > 0 && phone
        ? { borderTopWidth: 1, borderTopColor: "#5C756B" }
        : {},
    );
  if (is("stage-picker"))
    Object.assign(s, wrapRow, {
      gap: 8.8,
      marginTop: phone ? 20.8 : 32,
      marginBottom: 25.6,
    });
  if (is("sitefoot"))
    Object.assign(s, {
      paddingVertical: 32,
      borderTopWidth: 1,
      borderTopColor: C.line,
    });
  if (is("footrow") || is("footlinks"))
    Object.assign(
      s,
      wrapRow,
      { columnGap: 24, rowGap: 16 },
      is("footrow") ? { justifyContent: "space-between" } : {},
    );
  if (is("disclose")) s.marginTop = 16;
  if (is("wrap") && inside("bandend"))
    Object.assign(s, {
      paddingVertical: 48,
      gap: 24,
      alignItems: phone ? "flex-start" : "center",
      flexDirection: phone ? "column" : "row",
      justifyContent: "space-between",
    });
  if (is("report") || is("demo"))
    Object.assign(s, boxBorder, {
      backgroundColor: C.white,
      borderRadius: 21,
      padding: clamp(21.6, w * 0.03, 43.2),
    });
  if (tag === "h3" && inside("report"))
    Object.assign(s, { marginTop: 6.4, marginBottom: 17.6 });
  if (is("keyrow"))
    Object.assign(s, rule, {
      flexDirection: "row",
      gap: 16,
      paddingVertical: 12.8,
    });
  if (tag === "p" && contains(parent, "rolecopy") && !is("ey"))
    s.marginTop = 16;
  if (tag === "h3" && inside("stage-panel")) s.marginBottom = 16;
  if (is("homequote"))
    Object.assign(s, {
      borderLeftWidth: 4,
      borderLeftColor: C.violet,
      paddingVertical: phone ? 0 : 16,
      paddingLeft: phone ? 16 : 32,
    });
  if (tag === "figcaption") s.marginTop = 16;
  if (is("plan"))
    Object.assign(s, boxBorder, {
      backgroundColor: is("premium") ? C.lav : C.white,
      borderColor: is("premium") ? "#CBB2E6" : C.line,
      borderRadius: 24,
      padding: clamp(22.4, w * 0.033, 48),
    });
  if (is("price") || tag === "ul") s.marginTop = 20.8;
  if (tag === "li")
    Object.assign(s, {
      borderTopWidth: 1,
      borderTopColor: C.line,
      paddingVertical: 10.4,
    });
  if (is("btn") && inside("plan")) s.marginTop = 16;
  if (is("quote"))
    Object.assign(s, boxBorder, {
      borderRadius: 16,
      padding: clamp(21.6, w * 0.031, 44.8),
      backgroundColor: C.paper,
    });
  if (is("chart"))
    Object.assign(s, boxBorder, {
      backgroundColor: C.white,
      borderRadius: 12,
      padding: clamp(12.8, w * 0.02, 24),
      marginVertical: 24,
    });
  if (is("fraction-card") || is("fraction-compare"))
    Object.assign(s, boxBorder, {
      backgroundColor: is("fraction-card") ? C.white : C.paper,
      borderColor: "#CDBCDE",
      borderRadius: 20,
      padding: clamp(16, w * 0.02, 26),
    });
  if (is("fraction-compare")) s.marginTop = 19;
  if (is("lead") && inside("fraction-lesson")) s.marginBottom = 32;
  if (is("model-meaning"))
    Object.assign(s, { marginTop: 10, marginBottom: 16 });
  if (
    is("fraction-controls") ||
    is("fraction-choices") ||
    is("mini-fractions") ||
    is("comparison-pizzas")
  )
    Object.assign(s, wrapRow, {
      gap: 12,
      justifyContent: is("fraction-controls") ? "flex-start" : "center",
    });
  if (is("pilot-browser"))
    Object.assign(s, boxBorder, {
      marginTop: 26.4,
      borderRadius: 22,
      overflow: "hidden",
      backgroundColor: C.white,
    });
  if (is("pilot-chooser"))
    Object.assign(s, wrapRow, rule, {
      padding: 16,
      gap: 9.6,
      backgroundColor: C.paper,
    });
  if (is("pilot-switch") || is("pilot-chips") || is("pilot-legend"))
    Object.assign(s, wrapRow, { gap: 8, marginBottom: 12 });
  if (is("pilot-top") || is("pilot-body"))
    Object.assign(
      s,
      { padding: clamp(19.2, w * 0.03, 33.6) },
      is("pilot-top") ? { ...rule, backgroundColor: C.paper } : {},
    );
  if (is("pilot-metric") || is("pilot-box"))
    Object.assign(s, boxBorder, {
      padding: clamp(13.6, w * 0.016, 20.8),
      borderRadius: 15,
      backgroundColor: is("pilot-metric")
        ? [C.sage, C.lav, C.paper, C.peach][index % 4]
        : C.white,
    });
  if (is("pilot-plots") || is("pilot-voices") || is("pilot-note"))
    s.marginTop = is("pilot-voices") ? 22.4 : 14;
  if (is("pilot-bar")) s.paddingVertical = 6;
  if (tag === "h4") s.marginBottom = 9;
  if (is("comp-hint") || is("result")) s.marginTop = 11;
  return s;
}
