import React, { useState } from "react";
import { View, Text, Image, Pressable, ScrollView } from "react-native";
import { art } from "./art";
import { classes, contains, words, elements } from "../content/pages";
import {
  C,
  F,
  baseText,
  boxStyle,
  textStyle,
  boxBorder,
  clamp,
  pill,
  rule,
  wrapRow,
} from "./theme";
import { countWords, denom, limits, twelfthsHint, answers } from "./model";
import { Header } from "./Header";
const inlineTags = new Set(["span", "strong", "small", "em", "b", "a"]);
const textTags = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "p",
  "blockquote",
  "small",
  "strong",
  "b",
  "li",
  "span",
  "figcaption",
]);
export function Content({
  n,
  parent = null,
  trail = [],
  index = 0,
  ctx,
  model = null,
  caseId = null,
}) {
  const [opened, setOpened] = useState(false),
    a = n.a,
    t = n.t,
    w = ctx.width,
    phone = w <= 760,
    is = (c) => contains(n, c),
    inside = (c) => trail.includes(c);
  const submodel = a["data-model"] || model,
    subcase = a["data-case"] || caseId,
    ancestry = [...trail, ...classes(n)];
  const box = boxStyle(n, parent, trail, w, index),
    typography = textStyle(n, parent, trail, w);
  function child(c, i) {
    return (
      <Content
        key={i}
        n={c}
        parent={n}
        index={i}
        trail={ancestry}
        ctx={ctx}
        model={submodel}
        caseId={subcase}
      />
    );
  }
  const kids = elements(n);
  const anchor = a.id
    ? { collapsable: false, ref: (el) => ctx.anchor(a.id, el) }
    : {};
  function rich(item, k) {
    if (typeof item === "string") return item.replace(/\s+/g, " ");
    const txt =
      item.t === "em"
        ? { fontFamily: F.serif, fontStyle: "italic", color: C.violet }
        : item.t === "strong" || item.t === "b"
          ? { fontFamily: F.button }
          : item.t === "a"
            ? { color: C.violet, textDecorationLine: "underline" }
            : {};
    return (
      <Text
        key={k}
        style={txt}
        onPress={item.t === "a" ? () => ctx.go(item.a.href) : undefined}
        accessibilityRole={item.t === "a" ? "link" : undefined}
      >
        {item.c?.map(rich)}
      </Text>
    );
  }
  function label(value = undefined, extra = {}, role) {
    return (
      <Text
        accessibilityRole={role || (/^h[1-4]$/.test(t) ? "header" : undefined)}
        aria-level={/^h[1-4]$/.test(t) ? Number(t[1]) : undefined}
        accessibilityLiveRegion={
          a["aria-live"] === "polite" || a.role === "status"
            ? "polite"
            : undefined
        }
        style={[typography, extra]}
      >
        {value === undefined ? n.c.map(rich) : value}
      </Text>
    );
  }
  function pictured(key, style, alt, mode = "contain") {
    const asset = art[key];
    if (!asset) throw Error("Missing approved art " + key);
    return (
      <Image
        source={asset.source}
        resizeMode={mode}
        accessible={!!alt}
        accessibilityLabel={alt || undefined}
        style={[{ width: "100%", aspectRatio: asset.ratio }, style]}
      />
    );
  }
  if (is("skip") || t === "source") return null;
  if (is("stage-panel") && a.id !== "panel-" + ctx.stage) return null;
  if (
    (a.id === "pilot-cohort" && ctx.pilot !== "cohort") ||
    (a.id === "pilot-cases" && ctx.pilot !== "cases")
  )
    return null;
  if (a["data-plot"] && a["data-plot"] !== (ctx.charts[caseId] || "radar"))
    return null;
  if (is("equiv") && !ctx.twelfths) return null;
  if (is("sitehead")) return <Header node={n} go={ctx.go} width={w} />;
  if (is("comp-hint") || is("result")) {
    const msg = is("result")
      ? answers[ctx.answer]
      : ctx.twelfths
        ? twelfthsHint
        : "";
    return msg ? <View style={box}>{label(msg)}</View> : null;
  }
  if (t === "picture") return <>{kids.map(child)}</>;
  if (t === "art") {
    const key = a.key || a.model + "-" + ctx.counts[a.model];
    return pictured(
      key,
      a.model
        ? {
            width: "100%",
            height: a.model === "cake" && w <= 540 ? 95 : phone ? 120 : 136,
            aspectRatio: undefined,
          }
        : { maxHeight: 258 },
      undefined,
    );
  }
  if (is("fraction-art"))
    return (
      <View style={{ width: "100%", marginTop: 16, marginBottom: 10 }}>
        {kids.map(child)}
      </View>
    );
  if (t === "img") {
    let key = a.src
      .split("/")
      .pop()
      .replace(/\.(webp|svg|png)$/, "")
      .replace(/-\d+$/, "");
    if (a["data-compare"] && ctx.twelfths) key += "-twelfths";
    if (key === "logo")
      return pictured(
        key,
        { width: 102, height: 41, aspectRatio: undefined },
        a.alt,
      );
    if (is("hero-photo"))
      return pictured(
        key,
        {
          height: phone ? clamp(240, w * 0.63, 365) : clamp(330, w * 0.36, 510),
          aspectRatio: undefined,
          borderTopLeftRadius: 5,
          borderTopRightRadius: phone ? 64 : 112,
          borderBottomRightRadius: 5,
          borderBottomLeftRadius: phone ? 32 : 48,
        },
        a.alt,
        "cover",
      );
    if (is("photoblock"))
      return pictured(
        key,
        {
          aspectRatio: key === "early-primary" ? 1.5 : 4 / 3,
          maxHeight:
            key === "early-primary"
              ? undefined
              : inside("stage-panel")
                ? 322
                : undefined,
          borderTopLeftRadius: 5,
          borderTopRightRadius: 57.6,
          borderBottomLeftRadius: 32,
          borderBottomRightRadius: 5,
        },
        a.alt,
        key === "early-primary" ? "contain" : "cover",
      );
    return pictured(
      key,
      inside("mini-fractions") ? { width: 76 } : undefined,
      a["data-compare"] && ctx.twelfths
        ? (a["data-compare"] === "quarters" ? "9" : "8") +
            " of 12 equal pizza slices included"
        : a.alt,
    );
  }
  if (is("heroart"))
    return (
      <View style={box}>
        <View
          style={{
            position: "absolute",
            left: 27,
            top: 24,
            right: 0,
            bottom: 0,
            backgroundColor: C.lav,
            borderTopRightRadius: phone ? 64 : 112,
            borderBottomLeftRadius: phone ? 32 : 48,
          }}
        />
        {kids.map(child)}
      </View>
    );
  if (t === "details") {
    const file = is("case-file"),
      open = file ? Boolean(ctx.expandedCases[a.id]) : opened;
    const summary = kids[0];
    return (
      <View {...anchor} style={rule}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={words(summary).trim()}
          accessibilityState={{ expanded: open }}
          onPress={() =>
            file
              ? ctx.setExpandedCases((cases) => ({ ...cases, [a.id]: !open }))
              : setOpened(!open)
          }
          style={{
            minHeight: 44,
            paddingVertical: 14,
            paddingHorizontal: file ? 18 : 0,
            backgroundColor: file && open ? C.lav : "transparent",
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <View style={{ flex: 1 }}>
            {file ? (
              elements(summary)
                .filter((x) => !contains(x, "file-chevron"))
                .map((x, i) => (
                  <Text key={i} style={textStyle(x, summary, ancestry, w)}>
                    {words(x)}
                  </Text>
                ))
            ) : (
              <Text style={[baseText, { fontFamily: F.button }]}>
                {words(summary)}
              </Text>
            )}
          </View>
          <Text style={{ color: C.violet, fontSize: 17 }}>
            {open ? "⌃" : "⌄"}
          </Text>
        </Pressable>
        {open && (
          <View style={file ? {} : { paddingBottom: 12 }}>
            {kids.slice(1).map(child)}
          </View>
        )}
      </View>
    );
  }
  if (t === "table") {
    const rows = kids.flatMap((group) =>
      elements(group).map((n) => ({ n, head: group.t === "thead" })),
    );
    const cols = elements(rows[0]?.n || {}).length;
    const horizontal =
      inside("family-comparison") ||
      (!inside("pilot-box") && w < 430 && cols > 2);
    const grid = (
      <View
        style={{
          marginTop: inside("pilot-box") ? 4 : 24,
          minWidth: horizontal ? (inside("family-comparison") ? 640 : 510) : 0,
        }}
      >
        {rows.map(({ n: row, head }, j) => (
          <View
            key={j}
            style={[
              rule,
              {
                flexDirection: "row",
                backgroundColor: head ? C.sage : "transparent",
              },
            ]}
          >
            {elements(row).map((cell, i) => (
              <Text
                key={i}
                style={[
                  baseText,
                  {
                    flex: 1,
                    paddingVertical: 9,
                    paddingHorizontal: 6,
                    fontFamily: head || cell.t === "th" ? F.label : F.body,
                    fontSize: inside("pilot-box") ? 13.5 : 15,
                    lineHeight: 21,
                  },
                ]}
              >
                {words(cell)}
              </Text>
            ))}
          </View>
        ))}
      </View>
    );
    return horizontal ? (
      <ScrollView
        horizontal
        accessibilityLabel={parent?.a?.["aria-label"] || "Comparison table"}
      >
        {grid}
      </ScrollView>
    ) : (
      grid
    );
  }
  if (is("reading-number")) {
    const ss = kids.find((x) => contains(x, "stacked"));
    let [top, bottom] = ss ? elements(ss).map(words) : ["", ""];
    let wholes = 0;
    if (model) {
      const count = ctx.counts[model];
      bottom = denom[model];
      wholes = model === "cake" ? Math.floor(count / 4) : 0;
      top = model === "cake" ? count % 4 : count;
    }
    const num = {
      fontFamily: F.head,
      color: C.ink,
      fontSize: 23,
      textAlign: "center",
    };
    return (
      <View
        accessible
        accessibilityLabel={
          wholes
            ? String(wholes) + (top ? " and " + top + " over " + bottom : "")
            : top + " over " + bottom
        }
        style={{
          minHeight: model ? 59 : 42,
          flexDirection: "row",
          justifyContent: model ? "flex-start" : "center",
          alignItems: "center",
          gap: 4,
        }}
      >
        {!!wholes && <Text style={[num, { fontSize: 32 }]}>{wholes}</Text>}
        {(!wholes || !!top) && (
          <View>
            <Text
              style={[
                num,
                {
                  borderBottomWidth: 2,
                  borderColor: C.ink,
                  paddingHorizontal: 3,
                },
              ]}
            >
              {top}
            </Text>
            <Text style={num}>{bottom}</Text>
          </View>
        )}
      </View>
    );
  }
  if (is("model-meaning"))
    return (
      <View style={box}>{label(countWords(model, ctx.counts[model]))}</View>
    );
  if (t === "button") {
    let fn,
      selected = false,
      disabled = false;
    const tab = a.role === "tab",
      delta = a["data-delta"];
    if (tab) {
      const id = a["aria-controls"].replace("panel-", "");
      selected = ctx.stage === id;
      fn = () => ctx.setStage(id);
    } else if (delta) {
      const step = Number(delta),
        count = ctx.counts[model];
      disabled = step < 0 ? count === 0 : count === limits[model];
      fn = () => ctx.changeCount(model, step);
    } else if (a.id === "show-twelfths") {
      selected = ctx.twelfths;
      fn = () => ctx.setTwelfths((x) => !x);
    } else if (a["data-answer"]) {
      selected = ctx.answer === a["data-answer"];
      fn = () => ctx.setAnswer(a["data-answer"]);
    } else if (a["data-pilot-view"]) {
      selected = ctx.pilot === a["data-pilot-view"];
      fn = () => ctx.setPilot(a["data-pilot-view"]);
    } else if (a["data-chart"]) {
      selected = (ctx.charts[caseId] || "radar") === a["data-chart"];
      fn = () => ctx.setCharts((x) => ({ ...x, [caseId]: a["data-chart"] }));
    }
    const pilot = !!(a["data-chart"] || a["data-pilot-view"]);
    return (
      <Pressable
        accessibilityRole={tab ? "tab" : "button"}
        accessibilityLabel={a["aria-label"] || words(n)}
        accessibilityState={{ disabled, selected }}
        disabled={disabled}
        onPress={fn}
        style={[
          pill,
          boxBorder,
          {
            alignSelf: "flex-start",
            borderColor: "#899C8D",
            backgroundColor: selected
              ? tab
                ? C.ink
                : pilot
                  ? C.violet
                  : C.lav
              : pilot
                ? C.white
                : "transparent",
            borderRadius: pilot ? 10 : 25,
          },
          delta && {
            width: 44,
            paddingHorizontal: 0,
            backgroundColor: disabled ? "#F4F3F0" : "#F3F8EE",
          },
          is("choice") && { marginTop: 7 },
        ]}
      >
        {label(words(n), {
          color:
            selected && (tab || pilot) ? C.white : disabled ? "#758177" : C.ink,
          fontSize: delta ? 22 : 15.5,
        })}
      </Pressable>
    );
  }
  if (t === "a") {
    const block = inside("audrow") || is("mark");
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={
          a["aria-label"] || (block ? words(n).trim() : undefined)
        }
        onPress={() => ctx.go(a.href)}
        style={[{ alignSelf: block ? "stretch" : "flex-start" }, box]}
      >
        {block ? kids.map(child) : label()}
      </Pressable>
    );
  }
  if (is("pilot-legend"))
    return (
      <View style={box}>
        {kids.map((k, i) => (
          <View key={i} style={[wrapRow, { gap: 5 }]}>
            <View
              style={{
                width: 21,
                borderWidth: i ? 1.5 : 1,
                borderStyle: i ? "solid" : "dashed",
                borderColor: i ? C.violet : C.ink,
              }}
            />
            <Text style={[baseText, { fontSize: 13 }]}>{words(k)}</Text>
          </View>
        ))}
      </View>
    );
  if (is("pilot-bar"))
    return (
      <View style={box}>
        {kids.map((k, i) =>
          k.t === "span" ? (
            <Text key={i} style={[baseText, { fontSize: 14 }]}>
              {words(k)}
            </Text>
          ) : (
            <View
              key={i}
              style={{
                width: k.a.style?.replace("width:", ""),
                height: 5,
                marginVertical: 2,
                backgroundColor: k.t === "b" ? C.violet : "transparent",
                borderColor: C.ink,
                borderWidth: k.t === "i" ? 1 : 0,
                borderStyle: "dashed",
              }}
            />
          ),
        )}
      </View>
    );
  if (is("pilot-chips"))
    return (
      <View style={box}>
        {kids.map((v, i) => (
          <Text
            key={i}
            style={[
              baseText,
              {
                fontFamily: F.label,
                fontSize: 14,
                borderRadius: i === 0 ? 99 : 8,
                paddingHorizontal: 11,
                paddingVertical: 3,
                backgroundColor: [C.lav, C.peach, C.sage][i],
              },
            ]}
          >
            {words(v)}
          </Text>
        ))}
      </View>
    );
  if (t === "figcaption" && kids.some((x) => contains(x, "reading-number")))
    return (
      <View style={[wrapRow, { justifyContent: "center", gap: 4 }]}>
        {kids.map(child)}
      </View>
    );
  if (textTags.has(t))
    return (
      <View
        {...anchor}
        style={[
          box,
          contains(parent, "keyrow") &&
            (t === "strong" ? { minWidth: 88 } : { flex: 1 }),
          inside("bandend") && t === "h2" && !phone && { flexShrink: 1 },
        ]}
      >
        {label()}
      </View>
    );
  const grids = [
    ["hero", phone ? 1 : 2, phone ? 24 : clamp(32, w * 0.046, 96)],
    ["audrow", phone ? 1 : 3, 0],
    ["dual", phone ? 1 : 2, clamp(32, w * 0.05, 96)],
    ["stage-panel", phone ? 1 : 2, phone ? 18 : clamp(32, w * 0.05, 96)],
    ["plans", w <= 900 ? 1 : 3, 19.2],
    ["fraction-cards", w <= 540 ? 1 : w <= 800 ? 2 : 3, 16],
    ["fraction-compare", w <= 800 ? 1 : 2, 16],
    ["pilot-metrics", w <= 380 ? 1 : phone ? 2 : 4, 11.2],
    ["pilot-plots", phone ? 1 : 2, 12.8],
    ["storygrid", phone ? 1 : 2, phone ? 16 : 24],
    ["proofgrid", phone ? 1 : 2, 24],
    ["comparison-pizzas", 2, 14],
    ["mini-fractions", 2, 16],
  ];
  const grid = grids.find(([k]) => is(k));
  if (grid) {
    const [k, cols, gap] = grid;
    const rows = [];
    for (let i = 0; i < kids.length; i += cols) {
      const items = kids.slice(i, i + cols);
      rows.push(
        <View
          key={i}
          style={{
            flexDirection: cols === 1 ? "column" : "row",
            gap,
            alignItems:
              ["hero", "dual", "stage-panel"].includes(k) && cols > 1
                ? "center"
                : "stretch",
          }}
        >
          {items.map((c, j) => (
            <View
              key={j}
              style={
                cols > 1
                  ? {
                      flex:
                        k === "hero" && j === 1
                          ? 1.05
                          : k === "fraction-cards" && j === 2
                            ? 1.35
                            : 1,
                      minWidth: 0,
                    }
                  : undefined
              }
            >
              {child(c, i + j)}
            </View>
          ))}
        </View>,
      );
    }
    return (
      <View {...anchor} style={[box, { gap }]}>
        {rows}
      </View>
    );
  }
  const plain =
    n.c?.some((x) => typeof x === "string" && x.trim()) &&
    kids.every((x) => inlineTags.has(x.t));
  return (
    <View {...anchor} style={box}>
      {plain ? label() : kids.map(child)}
    </View>
  );
}
