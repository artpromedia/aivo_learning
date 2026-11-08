import * as React from "react";
import {
  Pressable as NativePressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  MobileState,
  MobileConnectionBanner,
  type ConnectionNotice,
  type MobileStateKind,
} from "@mobile/components/mobile-foundation";
import { C, FONT, JOURNEY, SPACE, TARGET, useSizeClass } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

export function ParentPage({
  title,
  subtitle,
  trailing,
  actions,
  connection,
  testID,
  children,
}: {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  actions?: React.ReactNode;
  connection?: ConnectionNotice;
  testID?: string;
  children: React.ReactNode;
}) {
  const tablet = useSizeClass() !== "compact";
  return (
    <View style={styles.page} testID={testID}>
      <View style={styles.header}>
        <View style={styles.headingBlock}>
          <Text accessibilityRole="header" style={[styles.title, { fontSize: tablet ? 32 : 28 }]}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
      {connection ? <MobileConnectionBanner {...connection} /> : null}
      {children}
    </View>
  );
}

export function ParentCard({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

export const ParentPressable = React.forwardRef<
  React.ElementRef<typeof NativePressable>,
  PressableProps
>(function ParentPressable({ style, onFocus, onBlur, ...props }, ref) {
  const [focused, setFocused] = React.useState(false);
  return (
    <NativePressable
      {...props}
      ref={ref}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={(state) => [
        typeof style === "function" ? style(state) : style,
        focused && styles.focusOutline,
      ]}
    />
  );
});

type StatusTone = "ok" | "warn" | "info" | "neutral" | "danger";

const statusTokens: Record<StatusTone, { foreground: string; background: string }> = {
  ok: { foreground: JOURNEY.statusCompleteFg, background: JOURNEY.statusCompleteBg },
  warn: { foreground: JOURNEY.statusDecisionFg, background: JOURNEY.statusDecisionBg },
  info: { foreground: JOURNEY.statusProgressFg, background: JOURNEY.statusProgressBg },
  neutral: { foreground: JOURNEY.statusBlockedFg, background: JOURNEY.statusBlockedBg },
  danger: { foreground: JOURNEY.statusFailureFg, background: JOURNEY.statusFailureBg },
};

export function StatusPill({ label, tone }: { label: string; tone: StatusTone }) {
  const colors = statusTokens[tone];
  return (
    <View style={[styles.statusPill, { backgroundColor: colors.background }]}>
      <Text style={[styles.statusText, { color: colors.foreground }]}>{label}</Text>
    </View>
  );
}

export function KpiTile({
  label,
  value,
  caption,
  unavailableReason,
}: {
  label: string;
  value?: string | null;
  caption?: string;
  unavailableReason?: string;
}) {
  const t = useTranslations("mobileParent");
  const unavailable = value === null || value === undefined;
  const detail = unavailable ? unavailableReason ?? caption : caption;
  return (
    <View style={styles.kpiTile}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>
        {unavailable ? t("common.unavailable") : value}
      </Text>
      {detail ? <Text style={styles.kpiCaption}>{detail}</Text> : null}
    </View>
  );
}

export function KpiGrid({ children }: { children: React.ReactNode }) {
  const tablet = useSizeClass() !== "compact";
  return (
    <View style={styles.kpiGrid}>
      {React.Children.map(children, (child) => (
        <View style={[styles.kpiCell, { width: tablet ? "23.5%" : "48.5%" }]}>
          {child}
        </View>
      ))}
    </View>
  );
}

export function ListGroup({
  children,
  testID,
}: {
  children: React.ReactNode;
  testID?: string;
}) {
  const rows = React.Children.toArray(children);
  return (
    <View style={styles.listGroup} testID={testID}>
      {rows.map((row, index) => (
        <React.Fragment key={React.isValidElement(row) && row.key ? row.key : index}>
          {index > 0 ? <View style={styles.separator} /> : null}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
}

export function ListGroupRow({
  title,
  meta,
  trailing,
  onPress,
  testID,
  accessibilityLabel,
}: {
  title: string;
  meta?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  const content = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {meta ? <Text style={styles.rowMeta}>{meta}</Text> : null}
      </View>
      {trailing}
    </>
  );
  const style = [
    styles.listRow,
    focused && styles.focused,
  ];
  return onPress ? (
      <NativePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, meta].filter(Boolean).join(", ")}
      accessibilityState={{ disabled: false }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, pressed && styles.pressed]}
      testID={testID}
    >
      {content}
      </NativePressable>
  ) : (
    <View style={styles.listRow} testID={testID}>
      {content}
    </View>
  );
}

export function ParentTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: string; label: string; testID?: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  const [focusedTab, setFocusedTab] = React.useState<string | null>(null);
  return (
    <ScrollView
      accessibilityRole="tablist"
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabs}
    >
      {tabs.map((tab) => {
        const selected = active === tab.id;
        return (
      <NativePressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            onPress={() => onChange(tab.id)}
            onFocus={() => setFocusedTab(tab.id)}
            onBlur={() => setFocusedTab((current) => current === tab.id ? null : current)}
            style={[styles.tab, selected && styles.selectedTab, focusedTab === tab.id && styles.focusOutline]}
            testID={tab.testID}
          >
            <Text style={[styles.tabText, selected && styles.selectedTabText]}>
              {tab.label}
            </Text>
      </NativePressable>
        );
      })}
    </ScrollView>
  );
}

export interface ParentResult<T> {
  status: "loading" | "error" | "success";
  data?: T;
  error?: { code?: string | number; message?: string };
  reload: () => void;
}

export interface ParentResultState {
  kind: MobileStateKind | null;
  onRetry?: () => void;
  connection?: ConnectionNotice;
}

export function resultState<T>(
  result: ParentResult<T>,
  options: { isEmpty?: (data: T | undefined) => boolean } = {},
): ParentResultState {
  if (result.status === "loading") return { kind: "loading" };
  if (result.status === "success") {
    return {
      kind: options.isEmpty?.(result.data) ? "empty" : null,
    };
  }

  const code = String(result.error?.code ?? "").toUpperCase();
  if (["403", "SVC_403", "FORBIDDEN", "PERMISSION_DENIED"].includes(code)) {
    return { kind: "permission" };
  }
  if (code === "NETWORK_ERROR") {
    return {
      kind: "unavailable",
      onRetry: result.reload,
      connection: { status: "offline", onRetry: result.reload },
    };
  }
  if (["SERVICE_UNREACHABLE", "FAMILY_PROFILE_UNAVAILABLE"].includes(code)) {
    return { kind: "unavailable", onRetry: result.reload };
  }
  return { kind: "error", onRetry: result.reload };
}

export function ParentResultPanel({
  kind,
  onRetry,
  title,
  reason,
  testID,
  connection,
}: {
  kind: MobileStateKind;
  onRetry?: () => void;
  title?: string;
  reason?: string;
  testID?: string;
  connection?: ConnectionNotice;
}) {
  const isAlert = kind === "error" || kind === "permission";
  return (
    <>
      {connection ? <MobileConnectionBanner {...connection} /> : null}
      {/* Never `accessible`: grouping merges the card into one iOS element and hides the Retry button. */}
      <View
        accessibilityRole={isAlert ? "alert" : undefined}
        accessibilityLiveRegion="polite"
        testID={testID}
      >
        <MobileState kind={kind} onRetry={onRetry} title={title} reason={reason} />
      </View>
    </>
  );
}

export function ParentResultBoundary<T>({
  result,
  isEmpty,
  children,
  testID,
}: {
  result: ParentResult<T>;
  isEmpty?: (data: T | undefined) => boolean;
  children: (data: T) => React.ReactNode;
  testID?: string;
}) {
  const state = resultState(result, { isEmpty });
  if (state.kind) {
    return (
      <ParentResultPanel
        kind={state.kind}
        onRetry={state.onRetry}
        connection={state.connection}
        testID={testID}
      />
    );
  }
  return <>{children(result.data as T)}</>;
}

const styles = StyleSheet.create({
  page: { gap: SPACE.md },
  card: {
    gap: SPACE.sm,
    padding: SPACE.md,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    backgroundColor: C.card,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: SPACE.sm,
  },
  headingBlock: { flex: 1, minWidth: 0, gap: SPACE.xs },
  title: { color: C.ink, fontFamily: FONT.heading, lineHeight: 38 },
  subtitle: { color: C.muted, fontFamily: FONT.body, fontSize: 16, lineHeight: 23 },
  trailing: { alignSelf: "flex-start", maxWidth: "100%" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm },
  statusPill: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: SPACE.sm,
    paddingVertical: SPACE.xs,
  },
  statusText: { fontFamily: FONT.bodyBold, fontSize: 12 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm },
  kpiCell: { flexGrow: 1, minWidth: 0 },
  kpiTile: {
    minHeight: TARGET.min,
    gap: SPACE.xs,
    padding: SPACE.md,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    backgroundColor: C.card,
  },
  kpiLabel: { color: C.muted, fontFamily: FONT.bodyMd, fontSize: 12 },
  kpiValue: { color: C.ink, fontFamily: FONT.headingMd, fontSize: 18 },
  kpiCaption: { color: C.muted, fontFamily: FONT.body, fontSize: 12 },
  listGroup: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    backgroundColor: C.card,
  },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: C.border },
  listRow: {
    minHeight: TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
  },
  rowText: { flex: 1, minWidth: 0, gap: SPACE.xs },
  rowTitle: { color: C.ink, fontFamily: FONT.bodyBold, fontSize: 14 },
  rowMeta: { color: C.muted, fontFamily: FONT.body, fontSize: 12 },
  focused: { outlineWidth: 2, outlineColor: C.actionBg, outlineOffset: 2 },
  focusOutline: { outlineWidth: 2, outlineColor: C.actionBg, outlineOffset: 2 },
  pressed: { opacity: 0.8 },
  tabs: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  tab: {
    minHeight: TARGET.min,
    justifyContent: "center",
    paddingHorizontal: SPACE.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  selectedTab: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  tabText: { color: C.ink, fontFamily: FONT.bodyBold, fontSize: 14 },
  selectedTabText: { color: C.actionFg },
});
