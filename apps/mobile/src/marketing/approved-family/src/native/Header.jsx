import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { elements, words } from "../content/pages";
import { C, F, baseText, boxBorder, pill, wrapRow } from "./theme";
import { art } from "./art";
export function Header({ node, go, width }) {
  const small = width <= 1100,
    [menu, setMenu] = useState(false),
    [group, setGroup] = useState("");
  const nav = elements(elements(node)[0]).find((x) => x.t === "nav");
  const goTo = (href) => {
    setMenu(false);
    setGroup("");
    go(href);
  };
  const control = (label, action, style = {}, text = {}, props = {}) => (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={[{ minHeight: 44, justifyContent: "center" }, style]}
      {...props}
    >
      <Text style={[baseText, { fontFamily: F.label, fontSize: 15 }, text]}>
        {label}
      </Text>
    </Pressable>
  );
  function links() {
    return elements(nav).map((n) => {
      if (n.a.class === "menu-login" && !small) return null;
      if (n.t === "a")
        return (
          <View key={n.a.href}>
            {control(
              words(n),
              () => goTo(n.a.href),
              {},
              n.a["aria-current"]
                ? { color: C.violet, textDecorationLine: "underline" }
                : {},
              { accessibilityRole: "link" },
            )}
          </View>
        );
      const [summary, drop] = elements(n),
        label = words(summary),
        open = group === label;
      return (
        <View key={label} style={{ zIndex: open ? 8 : 0 }}>
          {control(
            label + (open ? " ⌃" : " ⌄"),
            () => setGroup(open ? "" : label),
            {},
            n.a.class.includes("current-group") ? { color: C.violet } : {},
            { accessibilityState: { expanded: open } },
          )}
          {open && (
            <View
              style={[
                boxBorder,
                {
                  backgroundColor: C.white,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                },
                !small && {
                  position: "absolute",
                  top: 44,
                  left: -12,
                  width: 230,
                  zIndex: 9,
                },
              ]}
            >
              {elements(drop).map((a) => (
                <View key={a.a.href}>
                  {control(
                    words(a),
                    () => goTo(a.a.href),
                    {},
                    {},
                    { accessibilityRole: "link" },
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      );
    });
  }
  return (
    <View
      style={{
        zIndex: 20,
        backgroundColor: C.paper,
        borderBottomWidth: 1,
        borderBottomColor: C.line,
      }}
    >
      <View
        style={{
          minHeight: small ? 64 : 76,
          maxWidth: 1460,
          alignSelf: "center",
          width: "100%",
          paddingHorizontal: Math.min(26, Math.max(12, width * 0.015)),
          flexDirection: "row",
          alignItems: "center",
          gap: small ? 9 : 14,
        }}
      >
        <View style={{ flex: 1, alignItems: "flex-start" }}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Aivo Learning homepage"
            onPress={() => goTo("index.html")}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Image
              source={art.logo.source}
              resizeMode="contain"
              style={{
                width: width <= 385 ? 78 : small ? 87 : 103,
                height: 42,
              }}
            />
          </Pressable>
        </View>
        {small ? (
          control(
            "Menu",
            () => {
              setMenu(!menu);
              setGroup("");
            },
            { ...boxBorder, borderRadius: 10, paddingHorizontal: 13 },
            {},
            { accessibilityState: { expanded: menu } },
          )
        ) : (
          <View
            style={[
              wrapRow,
              { gap: Math.min(28, Math.max(12, width * 0.015)) },
            ]}
          >
            {links()}
          </View>
        )}
        <View
          style={[
            wrapRow,
            { gap: 14, justifyContent: "flex-end" },
            !small && { flex: 1 },
          ]}
        >
          {!small &&
            control(
              "Log in",
              () => goTo("https://app.aivolearning.com/signin"),
              {},
              {},
              { accessibilityRole: "link" },
            )}
          {control(
            "Start free",
            () => goTo("https://app.aivolearning.com/signup"),
            { ...pill, backgroundColor: C.violet },
            { color: "white", fontFamily: F.button },
            { accessibilityRole: "link" },
          )}
        </View>
      </View>
      {small && menu && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          {links()}
        </View>
      )}
    </View>
  );
}
