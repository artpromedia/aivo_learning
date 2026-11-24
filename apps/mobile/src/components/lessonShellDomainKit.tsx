import * as React from "react";
import { Pressable, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from "react-native";
import { Text as NativeText, TextInput as NativeTextInput } from "./ApprovedType";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { DomainSurfaceVariant } from "@aivo/lesson-shell/client";
import { domainLevelForMode, domainSurfaceVariant } from "@aivo/lesson-shell/client";
import { registerFallbackForContentBand, type AgeBand } from "@aivo/learner-ui/presentation";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import type { DomainTaskCtx } from "./lessonShellDomain";
import type { ReadAloudOptions, ReadAloudScope } from "@/lib/lesson-shell/read-aloud";
import { KitNativeButton, KitNativeFrame } from "./stage/kit/kitNativeUi";

const RegisterContext = React.createContext<AgeBand>("g35");
const VariantContext = React.createContext<DomainSurfaceVariant | null>(null);

export function useDomainVariant(ctx: DomainTaskCtx): DomainSurfaceVariant {
  return domainSurfaceVariant(
    ctx.step.domainTask?.schema ?? "",
    ctx.register ?? registerFallbackForContentBand("k5"),
    domainLevelForMode(ctx.presentationMode ?? "safe_unknown"),
    { safeUnknown: !ctx.presentationMode || ctx.presentationMode === "safe_unknown" },
  );
}

export function useDomainRegister(): AgeBand {
  return React.useContext(RegisterContext);
}

export function DomainPressable({
  register,
  style,
  ...props
}: Omit<PressableProps, "style"> & { register?: AgeBand; style?: StyleProp<ViewStyle> }) {
  const contextRegister = React.useContext(RegisterContext);
  const size = NATIVE_TOKENS.register[register ?? contextRegister];
  return <Pressable {...props} style={[{ minHeight: size.target }, style]} />;
}

export function domainDataProps(variant: DomainSurfaceVariant): React.ComponentProps<typeof View> {
  return {
    "data-register": variant.register,
    "data-level": variant.level,
  } as unknown as React.ComponentProps<typeof View>;
}

export function DomainFrame({
  variant,
  title,
  prompt,
  shortPrompt,
  testID,
  children,
}: {
  variant: DomainSurfaceVariant;
  title: string;
  prompt?: string;
  shortPrompt?: string;
  testID: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("learningPatterns.domain");
  const shownPrompt = variant.promptLength === "short" ? shortPrompt ?? prompt : prompt;
  const dataProps = domainDataProps(variant);
  return (
    <RegisterContext.Provider value={variant.register}>
      <VariantContext.Provider value={variant}>
        <View {...dataProps} testID={testID} style={{ gap: NATIVE_TOKENS.register[variant.register].gap }}>
          <KitNativeFrame register={variant.register} title={title}>
            {shownPrompt ? <NativeText testID="domain-prompt" style={{ color: NATIVE_TOKENS.workspace.ink, fontSize: NATIVE_TOKENS.register[variant.register].typePrompt }}>{shownPrompt}</NativeText> : null}
            {children}
            {variant.partnerNote ? <NativeText testID="domain-partner-note" accessibilityRole="text" style={{ color: NATIVE_TOKENS.workspace.ink, fontSize: NATIVE_TOKENS.register[variant.register].typeBody }}>{t("partnerNote")}</NativeText> : null}
          </KitNativeFrame>
        </View>
      </VariantContext.Provider>
    </RegisterContext.Provider>
  );
}

export function DomainText({ style, ...props }: TextProps) {
  const register = React.useContext(RegisterContext);
  return <NativeText {...props} style={[{ color: NATIVE_TOKENS.workspace.ink, fontSize: NATIVE_TOKENS.register[register].typeBody }, style]} />;
}

export function DomainTextInput({ style, ...props }: TextInputProps) {
  const register = React.useContext(RegisterContext);
  const size = NATIVE_TOKENS.register[register];
  return (
    <NativeTextInput
      {...props}
      style={[
        {
          minHeight: size.target,
          paddingHorizontal: size.pad,
          borderWidth: 1,
          borderColor: NATIVE_TOKENS.workspace.border,
          borderRadius: NATIVE_TOKENS.radius.md,
          color: NATIVE_TOKENS.workspace.ink,
          fontSize: size.typeBody,
          backgroundColor: NATIVE_TOKENS.workspace.card,
        },
        style,
      ]}
    />
  );
}

type FieldProps = Omit<TextInputProps, "multiline"> & { register?: AgeBand; label: string };

export function DomainTextField({ register, label, style, ...props }: FieldProps) {
  const contextRegister = React.useContext(RegisterContext);
  const activeRegister = register ?? contextRegister;
  const size = NATIVE_TOKENS.register[activeRegister];
  return (
    <View style={{ gap: size.gap }}>
      <DomainText style={{ fontSize: size.typeLabel }}>{label}</DomainText>
      <DomainTextInput {...props} accessibilityLabel={props.accessibilityLabel ?? label} style={style} />
    </View>
  );
}

export function DomainTextArea({ register, label, style, ...props }: FieldProps) {
  const contextRegister = React.useContext(RegisterContext);
  const activeRegister = register ?? contextRegister;
  const size = NATIVE_TOKENS.register[activeRegister];
  return (
    <View style={{ gap: size.gap }}>
      <DomainText style={{ fontSize: size.typeLabel }}>{label}</DomainText>
      <DomainTextInput
        {...props}
        multiline
        textAlignVertical="top"
        accessibilityLabel={props.accessibilityLabel ?? label}
        style={[{ minHeight: size.target }, style]}
      />
    </View>
  );
}

export function ChoiceTiles({
  variant,
  legend,
  visuallyHiddenLegend = false,
  options,
  value,
  multiple = false,
  onChange,
  testIDPrefix,
}: {
  variant?: DomainSurfaceVariant;
  legend: string;
  visuallyHiddenLegend?: boolean;
  options: readonly { value: string; label: string }[];
  value: string | string[];
  multiple?: boolean;
  onChange: (value: string | string[]) => void;
  testIDPrefix?: string;
}) {
  const contextVariant = React.useContext(VariantContext);
  const register = React.useContext(RegisterContext);
  const activeVariant = variant ?? contextVariant ?? domainSurfaceVariant("", register, "SUPPORTED", { safeUnknown: true });
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const select = (index: number) => {
    const option = options[index];
    if (!option) return;
    if (multiple) {
      onChange(selected.includes(option.value) ? selected.filter((item) => item !== option.value) : [...selected, option.value]);
    } else {
      onChange(option.value);
    }
  };
  const size = NATIVE_TOKENS.register[activeVariant.register];
  return (
    <View accessibilityRole={multiple ? undefined : "radiogroup"} accessibilityLabel={legend} style={{ gap: size.gap }}>
      <DomainText style={visuallyHiddenLegend ? { position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" } : { fontSize: size.typeLabel }}>{legend}</DomainText>
      {options.map((option, index) => {
        const checked = selected.includes(option.value);
        return (
          <ScanTarget asChild key={`${option.value}-${index}`} onActivate={() => select(index)} label={option.label}>
            <Pressable
              testID={testIDPrefix ? `${testIDPrefix}-${index}` : undefined}
              accessibilityRole={multiple ? "checkbox" : "radio"}
              accessibilityLabel={option.label}
              accessibilityState={multiple ? { checked } : { checked, selected: checked }}
              onPress={() => select(index)}
              style={{
                minHeight: size.target,
                minWidth: size.target,
                justifyContent: "center",
                paddingHorizontal: size.pad,
                borderWidth: 1,
                borderColor: checked ? NATIVE_TOKENS.workspace.primary : NATIVE_TOKENS.workspace.border,
                borderRadius: NATIVE_TOKENS.radius.md,
                backgroundColor: checked ? NATIVE_TOKENS.workspace.panelStrong : NATIVE_TOKENS.workspace.card,
              }}
            >
              <DomainText>{option.label}</DomainText>
            </Pressable>
          </ScanTarget>
        );
      })}
      {activeVariant.singleSwitch ? <ScanControls labels={options.map((option) => option.label)} onSelect={select} testID={testIDPrefix ? `${testIDPrefix}-scan` : "domain-scan"} register={activeVariant.register} /> : null}
    </View>
  );
}

export function ScanControls({
  labels,
  onSelect,
  testID = "domain-scan",
  register = "g35",
}: {
  labels: string[];
  onSelect: (index: number) => void;
  testID?: string;
  register?: AgeBand;
}) {
  const t = useTranslations("learningPatterns.domain");
  const [index, setIndex] = React.useState(0);
  const active = labels.length ? index % labels.length : 0;
  const size = NATIVE_TOKENS.register[register];
  return (
    <View accessibilityRole="toolbar" accessibilityLabel={t("singleSwitch")} style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
      <Pressable testID={`${testID}-next`} accessibilityRole="button" disabled={!labels.length} onPress={() => setIndex((current) => (current + 1) % Math.max(labels.length, 1))} style={{ minHeight: size.target, minWidth: size.target, justifyContent: "center", paddingHorizontal: size.pad }}>
        <DomainText>{t("nextChoice")}</DomainText>
      </Pressable>
      <Pressable testID={`${testID}-select`} accessibilityRole="button" disabled={!labels.length} onPress={() => onSelect(active)} style={{ minHeight: size.target, minWidth: size.target, justifyContent: "center", paddingHorizontal: size.pad }}>
        <DomainText>{t("selectChoice")}</DomainText>
      </Pressable>
      <DomainText testID={`${testID}-status`} accessibilityLiveRegion="polite">
        {labels.length ? t("choicePosition", { n: active + 1, total: labels.length, label: labels[active] }) : ""}
      </DomainText>
    </View>
  );
}

export function ChunkPager({
  variant,
  count,
  renderPart,
  partLabel,
}: {
  variant: DomainSurfaceVariant;
  count: number;
  renderPart: (index: number) => React.ReactNode;
  partLabel?: (index: number) => string;
}) {
  const t = useTranslations("learningPatterns.domain");
  const [index, setIndex] = React.useState(0);
  const size = NATIVE_TOKENS.register[variant.register];
  if (!variant.chunked) {
    return <View style={{ gap: size.gap }}>{Array.from({ length: count }, (_, part) => <View key={part}>{renderPart(part)}</View>)}</View>;
  }
  return (
    <View style={{ gap: size.gap }}>
      <DomainText accessibilityLiveRegion="polite">
        {t("partPosition", { n: index + 1, total: count, label: partLabel?.(index) ?? "" })}
      </DomainText>
      {renderPart(index)}
      <View style={{ flexDirection: "row", gap: size.gap }}>
        <KitNativeButton register={variant.register} label={t("back")} testID="domain-chunk-back" disabled={index === 0} onPress={() => setIndex((current) => Math.max(0, current - 1))} />
        {index < count - 1 ? <KitNativeButton register={variant.register} label={t("next")} testID="domain-chunk-next" onPress={() => setIndex((current) => Math.min(count - 1, current + 1))} /> : null}
      </View>
    </View>
  );
}

export function HearButton({
  readAloud,
  scope = "stimulus",
  text,
  label,
  testID,
}: {
  readAloud?: (text: string, opts?: ReadAloudOptions) => void;
  scope?: ReadAloudScope;
  text: string;
  label: string;
  testID?: string;
}) {
  const register = React.useContext(RegisterContext);
  if (!readAloud) return null;
  const target = NATIVE_TOKENS.register[register].target;
  return (
    <ScanTarget asChild onActivate={() => readAloud(text, { scope })} label={label}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={() => readAloud(text, { scope })} style={{ minHeight: target, minWidth: target, justifyContent: "center" }}>
        <DomainText>{label}</DomainText>
      </Pressable>
    </ScanTarget>
  );
}

export function TypeInstead({ defaultShown = false, children }: { defaultShown?: boolean; children: React.ReactNode }) {
  const t = useTranslations("learningPatterns.domain");
  const register = React.useContext(RegisterContext);
  const target = NATIVE_TOKENS.register[register].target;
  const [shown, setShown] = React.useState(defaultShown);
  return (
    <View>
      <Pressable testID="domain-type-instead" accessibilityRole="button" accessibilityState={{ expanded: shown }} onPress={() => setShown((current) => !current)} style={{ minHeight: target, minWidth: target, justifyContent: "center" }}>
        <DomainText>{shown ? t("hideTyping") : t("typeInstead")}</DomainText>
      </Pressable>
      {shown ? children : null}
    </View>
  );
}
