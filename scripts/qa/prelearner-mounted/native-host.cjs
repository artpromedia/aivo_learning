// DOM host for executable React Native interaction tests. It does not simulate OS layout.
const React = require("react");
const h = React.createElement;
function host(tag, extra = {}) {
  return ({
    children,
    testID,
    accessibilityLabel,
    accessibilityRole,
    accessibilityState = {},
    disabled,
    onPress,
    accessibilityLiveRegion,
    onChangeText,
    multiline,
    value,
    ...p
  }) => {
    const attrs = {
      "data-testid": testID,
      "aria-label": accessibilityLabel,
      role: accessibilityRole === "header" ? "heading" : accessibilityRole,
      "aria-checked": accessibilityState.checked,
      "aria-expanded": accessibilityState.expanded,
      "aria-live": accessibilityLiveRegion,
      ...extra,
    };
    if (tag === "button") {
      attrs.type = "button";
      attrs.disabled = disabled;
      attrs.onClick = onPress;
    }
    if (tag === "input") {
      attrs.value = value;
      attrs.onChange = (e) => onChangeText?.(e.target.value);
      return h(multiline ? "textarea" : "input", attrs);
    }
    if (tag === "img")
      return h(tag, { ...attrs, alt: accessibilityLabel ?? "" });
    return h(tag, attrs, children);
  };
}
module.exports = {
  View: host("div"),
  Text: host("span"),
  TextInput: host("input"),
  Image: host("img"),
  Pressable: host("button"),
  ScrollView: host("div"),
  StyleSheet: { create: (x) => x },
  useWindowDimensions: () => ({
    width: 390,
    height: 844,
    scale: 1,
    fontScale: 1,
  }),
  AccessibilityInfo: {
    announceForAccessibility() {},
    setAccessibilityFocus() {},
  },
  findNodeHandle() {
    return null;
  },
  AppState: {
    currentState: "active",
    addEventListener() {
      return { remove() {} };
    },
  },
  BackHandler: {
    addEventListener() {
      return { remove() {} };
    },
  },
};
