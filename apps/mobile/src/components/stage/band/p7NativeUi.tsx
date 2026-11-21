import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import { NATIVE_TOKENS as T } from "@aivo/design-tokens";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { useLocale, useTranslations } from "@mobile/i18n";
import { LocaleNumberInputNative } from "../kit/LocaleNumberInputNative";
import type { BandRendererNativeProps } from "./bandNativeUi";

export type P7Level =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";
export interface P7NativeProps
  extends Omit<BandRendererNativeProps, "register"> {
  register: AgeBand;
  level?: P7Level;
  prefersReducedMotion?: boolean;
  lowStim?: boolean;
  readAloud?: (text: string) => void;
}
export type Option = {
  id: string;
  label: string;
  glyph?: string;
  value?: string | number;
};
export type Question = {
  id: string;
  prompt: string;
  type: string;
  options?: string[];
  multi?: boolean;
};
export const patterns = { dots: "⠿", stripes: "╱╱", grid: "▦", plain: "□" };
const Scan = React.createContext<{
  active: string;
  locked: boolean;
  register: (id: string, label: string, action: () => void) => () => void;
} | null>(null);
export function Label({ children }: { children: React.ReactNode }) {
  return <Text style={{ color: T.workspace.ink }}>{children}</Text>;
}
export function Button({
  p,
  label,
  onPress,
  disabled = false,
  selected = false,
  glyph,
  role = "button",
  testID,
  primary = false,
  children,
  style,
}: {
  p: P7NativeProps;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  glyph?: string;
  role?: "button" | "radio" | "checkbox";
  testID?: string;
  primary?: boolean;
  children?: React.ReactNode;
  style?: import("react-native").ViewStyle;
}) {
  const context = React.useContext(Scan),
    id = React.useId(),
    action = React.useRef(onPress);
  action.current = onPress;
  const locked = disabled || Boolean(context?.locked),
    register = context?.register;
  React.useEffect(
    () => (locked ? undefined : register?.(id, label, () => action.current())),
    [id, label, locked, register],
  );
  const size = T.register[p.register];
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{
        disabled: locked,
        selected,
        ...(role !== "button" ? { checked: selected } : {}),
      }}
      accessibilityActions={[{ name: "activate", label }]}
      onAccessibilityAction={(event) => {
        if (!locked && event.nativeEvent.actionName === "activate") onPress();
      }}
      disabled={locked}
      onPress={onPress}
      style={{
        minHeight: size.target,
        minWidth: size.target,
        padding: size.pad,
        borderRadius: T.radius.md,
        borderWidth: context?.active === id || selected ? 3 : 1,
        borderColor:
          context?.active === id || selected ? T.workspace.primary : T.workspace.border,
        backgroundColor: primary ? T.workspace.actionBg : selected ? T.color.primaryWash : T.workspace.card,
        opacity: locked ? 0.55 : 1,
        ...style,
      }}
    >
      <Text style={{ color: primary ? T.workspace.actionFg : T.workspace.ink, fontSize: size.typeBody }}>
        {glyph && p.register === "prek2" ? <Text style={{ fontSize: size.typeBody * 2 }}>{glyph}{"\n"}</Text> : glyph
          ? `${glyph} `
          : p.register === "prek2" || p.level === "LOW_VERBAL"
            ? "◇ "
            : ""}
        {label}
      </Text>
      {children}
    </Pressable>
  );
}
export function Input({
  p,
  label,
  value,
  onChange,
  readOnly = false,
  code = false,
}: {
  p: P7NativeProps;
  label: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  code?: boolean;
}) {
  const scan = React.useContext(Scan),
    size = T.register[p.register];
  const ref = React.useRef<TextInput>(null),
    id = React.useId(),
    register = scan?.register,
    locked = scan?.locked || readOnly;
  React.useEffect(
    () =>
      locked ? undefined : register?.(id, label, () => ref.current?.focus()),
    [id, label, locked, register],
  );
  return (
    <TextInput
      ref={ref}
      accessibilityLabel={label}
      editable={!locked}
      value={value}
      onChangeText={onChange}
      autoCapitalize="none"
      autoCorrect={false}
      placeholder={code ? "say 1" : undefined}
      multiline
      style={{
        color: T.workspace.ink,
        backgroundColor: T.workspace.card,
        writingDirection: code ? "ltr" : "auto",
        textAlign: code ? "left" : "auto",
        textAlignVertical: code ? "top" : "auto",
        fontSize: size.typeBody,
        minHeight: code ? size.target * 4 : size.target,
        padding: size.pad,
        borderWidth: scan?.active === id ? 3 : 1,
        borderColor:
          scan?.active === id ? T.workspace.primary : T.workspace.border,
        borderRadius: T.radius.md,
      }}
    />
  );
}
export function useP7(p: P7NativeProps) {
  const t = useTranslations("learner.lesson.stage.band.p7");
  const [status, setStatus] = React.useState(""),
    [tried, setTried] = React.useState(false),
    busy = React.useRef(false);
  React.useEffect(() => {
    if (p.ladder.hostLanding) setStatus(p.ladder.hostLanding.message);
  }, [p.ladder.hostLanding]);
  const submit = async (response: SceneResponse) => {
    if (busy.current || p.ladder.resolved || p.ladder.pending || p.awaitingNext)
      return;
    busy.current = true;
    setStatus(t("checking"));
    try {
      const result = await p.ladder.landed(response, {
        wrongMessage: p.scene.oops ?? t("retry"),
      });
      if (result === "wrong") {
        setTried(true);
        setStatus(p.scene.oops ?? t("retry"));
      } else if (result === "unverified") setStatus(p.ladder.unverifiedMessage);
      else if (result === "right")
        setStatus(p.ladder.serverFeedback() ?? t("submitted"));
      else setStatus(p.scene.prompt);
    } finally {
      busy.current = false;
    }
  };
  return { t, status, setStatus, tried, submit };
}
export function Surface({
  p,
  status,
  tried,
  children,
}: {
  p: P7NativeProps;
  status: string;
  tried: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("learner.lesson.stage.band.p7"),
    targets = React.useRef(
      new Map<string, { label: string; action: () => void }>(),
    ),
    [active, setActive] = React.useState("");
  const register = React.useCallback(
    (id: string, label: string, action: () => void) => {
      targets.current.set(id, { label, action });
      return () => {
        targets.current.delete(id);
      };
    },
    [],
  );
  const locked = p.ladder.resolved || p.ladder.pending || p.awaitingNext;
  const context = React.useMemo(
    () => ({ active, locked, register }),
    [active, locked, register],
  );
  React.useEffect(() => {
    AccessibilityInfo.announceForAccessibility(status);
  }, [status]);
  const next = () => {
    const ids = [...targets.current.keys()];
    const id = ids[(ids.indexOf(active) + 1) % ids.length];
    setActive(id ?? "");
    if (id)
      AccessibilityInfo.announceForAccessibility(
        t("highlighted", { label: targets.current.get(id)!.label }),
      );
  };
  const size = T.register[p.register];
  return (
    <View
      testID="p7-surface"
      style={{
        gap: size.gap,
        padding: size.pad,
        backgroundColor: T.workspace.card,
      }}
    >
      <Text accessibilityRole="header" style={{ fontFamily: T.font.heading, fontSize: size.typeBody * 1.25, color: T.workspace.ink }}>{p.scene.prompt}</Text>
      <Text
        accessibilityLiveRegion="polite"
        testID="p7-status"
        style={{ color: T.workspace.ink }}
      >
        {status && status !== p.scene.prompt ? status : ""}
      </Text>
      {p.readAloud && (
        <Button
          p={p}
          label={t("hear")}
          onPress={() => p.readAloud?.(p.scene.prompt)}
        />
      )}
      {p.level === "PRE_SYMBOLIC" ? (
        <Label>{t("preSymbolic")}</Label>
      ) : (
        <>
          <Scan.Provider value={context}>
            <View style={{ gap: size.gap, opacity: tried ? 0.65 : 1, backgroundColor: T.workspace.panel, borderRadius: T.radius.md, padding: size.pad }}>
              {children}
            </View>
          </Scan.Provider>
          {p.level === "NON_VERBAL" && (
            <>
              <Label>{t("partner")}</Label>
              <Button p={p} label={t("scanNext")} onPress={next} />
              <Button
                p={p}
                label={t("scanSelect")}
                disabled={locked}
                onPress={() => targets.current.get(active)?.action()}
              />
            </>
          )}
        </>
      )}
    </View>
  );
}
export function Options({
  p,
  label,
  options,
  selected,
  onSelect,
  role = "radio",
  showLabel = true,
}: {
  p: P7NativeProps;
  label: string;
  options: Option[];
  selected: string[];
  onSelect: (option: Option) => void;
  role?: "button" | "radio" | "checkbox";
  showLabel?: boolean;
}) {
  const [page, setPage] = React.useState(0),
    t = useTranslations("learner.lesson.stage.band.p7");
  const small = p.register === "prek2",
    pages = small ? Math.ceil(options.length / 4) : 1,
    current = Math.min(page, Math.max(0, pages - 1));
  return (
    <View accessibilityLabel={label}>
      {showLabel && <Label>{label}</Label>}
      {(small ? options.slice(current * 4, current * 4 + 4) : options).map(
        (o) => (
          <Button
            key={o.id}
            p={p}
            role={role}
            label={o.label}
            glyph={o.glyph}
            selected={selected.includes(o.id)}
            onPress={() => onSelect(o)}
          />
        ),
      )}
      {pages > 1 && (
        <>
          <Button
            p={p}
            label={t("previous")}
            disabled={current === 0}
            onPress={() => setPage(current - 1)}
          />
          <Button
            p={p}
            label={t("next")}
            disabled={current === pages - 1}
            onPress={() => setPage(current + 1)}
          />
        </>
      )}
    </View>
  );
}
export function Questions({
  p,
  questions,
  assigned,
  setAssigned,
  choices,
}: {
  p: P7NativeProps;
  questions: Question[];
  assigned: Record<string, string | number>;
  setAssigned: React.Dispatch<
    React.SetStateAction<Record<string, string | number>>
  >;
  choices: (q: Question) => Option[];
}) {
  const [index, setIndex] = React.useState(0),
    t = useTranslations("learner.lesson.stage.band.p7"),
    { locale } = useLocale();
  const one = p.register === "prek2" || p.level === "SUPPORTED";
  const set = (q: Question, value: string | number) =>
    setAssigned((a) => ({ ...a, [q.id]: value }));
  return (
    <>
      {(one ? questions.slice(index, index + 1) : questions).map((q) => (
        <View key={q.id}>

          {q.type === "number" ? (
            <>
              <LocaleNumberInputNative
                register={p.register}
                label={q.prompt}
                locale={locale}
                value={String(assigned[q.id] ?? "")}
                onChange={(value) => {
                  const parsed = parseLocaleNumber(value, locale);
                  set(q, parsed.ok ? parsed.value : "");
                }}
              />
              {p.level === "NON_VERBAL" && (
                <>
                  <Button
                    p={p}
                    label={t("decrease", { label: q.prompt })}
                    onPress={() => set(q, Number(assigned[q.id] || 0) - 1)}
                  />
                  <Button
                    p={p}
                    label={t("increase", { label: q.prompt })}
                    onPress={() => set(q, Number(assigned[q.id] || 0) + 1)}
                  />
                </>
              )}
            </>
          ) : (
            <Options
              p={p}
              role={q.multi ? "checkbox" : "radio"}
              label={q.prompt}
              options={
                q.options
                  ? q.options.map((label, i) => ({
                      id: String(i),
                      value: i,
                      label,
                    }))
                  : q.type === "link"
                    ? [
                        { id: "because", label: t("because") },
                        { id: "so", label: t("so") },
                      ]
                    : choices(q)
              }
              selected={
                q.multi
                  ? String(assigned[q.id] ?? "").split(",")
                  : [String(assigned[q.id] ?? "")]
              }
              onSelect={(o) => {
                if (q.multi) {
                  const ids = String(assigned[q.id] ?? "")
                    .split(",")
                    .filter(Boolean);
                  set(
                    q,
                    (ids.includes(o.id)
                      ? ids.filter((id) => id !== o.id)
                      : [...ids, o.id]
                    )
                      .sort()
                      .join(","),
                  );
                } else set(q, o.value ?? o.id);
              }}
            />
          )}
        </View>
      ))}
      {one && questions.length > 1 && (
        <>
          <Button
            p={p}
            label={t("previous")}
            disabled={!index}
            onPress={() => setIndex(index - 1)}
          />
          <Button
            p={p}
            label={t("next")}
            disabled={index === questions.length - 1}
            onPress={() => setIndex(index + 1)}
          />
        </>
      )}
    </>
  );
}
export function AssignmentBoard({
  p,
  items,
  bins,
  questions = [],
  children,
}: {
  p: P7NativeProps;
  items: Option[];
  bins: Option[];
  questions?: Question[];
  children?: React.ReactNode;
}) {
  const ui = useP7(p),
    [assigned, setAssigned] = React.useState<Record<string, string | number>>(
      {},
    ),
    [item, setItem] = React.useState("");
  return (
    <Surface p={p} {...ui}>
      {children}
      <Label>{ui.t("tapPlace")}</Label>
      <View style={{ padding: T.register[p.register].pad, borderWidth: 1, borderColor: T.workspace.border, borderRadius: T.radius.md, backgroundColor: T.workspace.card }}>
        <Options p={p} label={ui.t("items")} options={item ? items.filter(i => i.id === item) : items} selected={[item]} onSelect={(o) => setItem(o.id)} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.register[p.register].gap }}>
        {bins.map((bin, index) => <Button key={bin.id} p={p} role={item ? "radio" : "button"} disabled={!item} label={bin.label}
          glyph={p.scene.bandActivity?.kind === "timeline" && p.scene.bandActivity.mode !== "then-now" ? String(index + 1) : bin.glyph ?? "□"}
          selected={Boolean(item && assigned[item] === bin.id)}
          style={{ flexGrow: 1, flexBasis: T.register[p.register].target, minHeight: T.register[p.register].target * 2, borderStyle: "dashed" }}
          onPress={() => { if (!item) return; setAssigned(a => ({ ...a, [item]: bin.id })); ui.setStatus(ui.t("placed", { item: items.find(i => i.id === item)!.label, place: bin.label })); setItem(""); }}>
          <Label>({items.filter(i => assigned[i.id] === bin.id).length})</Label>
          {items.filter(i => assigned[i.id] === bin.id).map(i => <View key={i.id} style={{ padding: T.register[p.register].pad, borderRadius: T.radius.md, backgroundColor: T.color.primaryWash }}><Label>{i.glyph} {i.label}</Label></View>)}
        </Button>)}
      </View>
      {item && <Button p={p} label={ui.t("back")} onPress={() => setItem("")} />}
      <Questions
        p={p}
        questions={questions}
        assigned={assigned}
        setAssigned={setAssigned}
        choices={() => []}
      />
      <Button
        p={p}
        primary
        label={ui.t("check")}
        disabled={[
          ...items.map((i) => i.id),
          ...questions.map((q) => q.id),
        ].some((id) => assigned[id] === undefined)}
        onPress={() => void ui.submit({ assigned })}
      />
    </Surface>
  );
}
