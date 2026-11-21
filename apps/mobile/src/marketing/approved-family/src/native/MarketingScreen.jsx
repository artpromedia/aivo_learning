import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
  Platform,
  useWindowDimensions,
  AccessibilityInfo,
} from "react-native";
import { content } from "../content/pages";
import { Content } from "./Content";
import { C, baseText } from "./theme";
import { initialCounts, limits } from "./model";

function Page({ slug, fragment, sequence, go }) {
  const { width } = useWindowDimensions(),
    scroll = useRef(null),
    host = useRef(null),
    anchors = useRef(new Map());
  const [stage, setStage] = useState("preschool"),
    [counts, setCounts] = useState(initialCounts),
    [twelfths, setTwelfths] = useState(false),
    [answer, setAnswer] = useState(null);
  const [pilot, setPilot] = useState("cases"),
    [charts, setCharts] = useState({}),
    [expandedCases, setExpandedCases] = useState(
      fragment.startsWith("case-") ? { [fragment]: true } : {},
    );
  const pending = useRef(fragment);
  const jump = useCallback(() => {
    const id = pending.current,
      el = anchors.current.get(id);
    if (!id || !el || !host.current) return;
    if (Platform.OS === "web" && el.scrollIntoView) {
      el.scrollIntoView({ block: "start" });
      pending.current = "";
      return;
    }
    el.measureLayout(
      host.current,
      (x, y) => {
        if (pending.current === id) {
          scroll.current?.scrollTo({ y, animated: false });
          pending.current = "";
        }
      },
      () => {},
    );
  }, []);
  useEffect(() => {
    pending.current = fragment;
    if (fragment.startsWith("case-")) {
      setPilot("cases");
      setExpandedCases((previous) => ({ ...previous, [fragment]: true }));
    }
    if (!fragment) scroll.current?.scrollTo({ y: 0, animated: false });
    const id = requestAnimationFrame(jump);
    return () => cancelAnimationFrame(id);
  }, [fragment, sequence, jump]);
  const ctx = {
    width,
    stage,
    setStage,
    counts,
    twelfths,
    setTwelfths,
    answer,
    setAnswer,
    pilot,
    setPilot,
    charts,
    setCharts,
    expandedCases,
    setExpandedCases,
    go,
    changeCount: (k, d) =>
      setCounts((prev) => ({
        ...prev,
        [k]: Math.max(0, Math.min(limits[k], prev[k] + d)),
      })),
    anchor: (id, el) => {
      if (el) anchors.current.set(id, el);
      else anchors.current.delete(id);
    },
  };
  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1, backgroundColor: C.paper }}
      onContentSizeChange={jump}
      keyboardShouldPersistTaps="handled"
    >
      <View ref={host} collapsable={false}>
        {content[slug].map((n, i) => (
          <Content key={i} n={n} index={i} ctx={ctx} />
        ))}
      </View>
    </ScrollView>
  );
}
// The host can bind site destinations to its existing native navigation or verified account routes.
export default function MarketingScreen({
  initialPage = "index",
  initialFragment = "",
  onExternalLink,
  onExit,
}) {
  const [stack, setStack] = useState([
    {
      page: content[initialPage] ? initialPage : "index",
      fragment: initialFragment,
      sequence: 0,
    },
  ]);
  const current = stack[stack.length - 1],
    counter = useRef(0),
    [linkError, setLinkError] = useState("");
  const back = useCallback(() => {
    if (stack.length > 1) {
      setStack((s) => s.slice(0, -1));
      return true;
    }
    return onExit?.() === true;
  }, [stack.length, onExit]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [back]);
  async function go(href) {
    setLinkError("");
    if (/^https:\/\//i.test(href)) {
      try {
        if (onExternalLink) await onExternalLink(href);
        else await Linking.openURL(href);
      } catch {
        const msg = "This link could not be opened. Please try again.";
        setLinkError(msg);
        AccessibilityInfo.announceForAccessibility?.(msg);
      }
      return;
    }
    const [name, fragment = ""] = href.split("#"),
      page = name ? name.replace(/\.html$/, "") : current.page;
    if (!content[page]) return;
    const entry = { page, fragment, sequence: ++counter.current };
    setStack((s) => [...s, entry]);
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      {stack.length > 1 && Platform.OS === "ios" && (
        <Pressable
          accessibilityRole="button"
          onPress={back}
          style={{
            alignSelf: "flex-start",
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 16,
          }}
        >
          <Text style={[baseText, { color: C.violet }]}>‹ Back</Text>
        </Pressable>
      )}
      {!!linkError && (
        <Text accessibilityRole="alert" style={[baseText, { padding: 12 }]}>
          {linkError}
        </Text>
      )}
      <Page
        key={current.page}
        slug={current.page}
        fragment={current.fragment}
        sequence={current.sequence}
        go={go}
      />
    </View>
  );
}
