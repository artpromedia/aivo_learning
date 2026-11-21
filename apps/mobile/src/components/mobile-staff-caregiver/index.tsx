import * as React from "react";
import { StyleSheet, View, type TextProps } from "react-native";
import { Text } from "../ApprovedType";
import { Icon } from "@mobile/icons";
import { MobileButton, MobileState } from "@mobile/components/mobile-foundation";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

export const PERMISSION_CODES = [
  "FORBIDDEN",
  "UNAUTHORIZED",
  "SVC_401",
  "SVC_403",
  "access_revoked",
  "learner_not_permitted",
  "relationship_not_found",
] as const;

export function isPermissionError(code?: string): boolean {
  return code !== undefined && (PERMISSION_CODES as readonly string[]).includes(code);
}

export function ScreenTitle({
  title,
  subtitle,
  trailing,
  testID,
}: {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.title} testID={testID}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.titleText}>{title}</Text>
        {trailing}
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

type BadgeTone = "neutral" | "ok" | "warn" | "info" | "danger";

const BADGE_TONE: Record<BadgeTone, { backgroundColor: string; color: string }> = {
  neutral: { backgroundColor: C.primaryWash4, color: C.ink },
  ok: { backgroundColor: C.successWash, color: C.successInkDeepest },
  warn: { backgroundColor: C.warnWash, color: C.warnInkDeepest },
  info: { backgroundColor: C.infoWash, color: C.infoInkDeep },
  danger: { backgroundColor: C.dangerWash, color: C.dangerInkDeepest },
};

export function StatusBadge({
  label,
  tone = "neutral",
  icon,
  testID,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: string;
  testID?: string;
}) {
  return (
    <View style={[styles.badge, BADGE_TONE[tone]]} testID={testID}>
      {icon ? <Icon name={icon} color={BADGE_TONE[tone].color} size={14} /> : null}
      <Text style={[styles.badgeText, { color: BADGE_TONE[tone].color }]}>{label}</Text>
    </View>
  );
}

export function UnavailableValue({
  label,
  reason,
  onRetry,
  testID,
}: {
  label?: string;
  reason?: string;
  onRetry?: () => void;
  testID?: string;
}) {
  const t = useTranslations("mobileStaffCaregiver.kit");
  const tf = useTranslations("mobileFoundation");

  return (
    <View style={styles.unavailable} testID={testID}>
      <Icon name="shield" color={C.warnInkDeepest} size={18} />
      <View style={styles.unavailableCopy}>
        <Text style={styles.unavailableLabel}>{label ?? t("unavailable")}</Text>
        {reason ? <Text style={styles.unavailableReason}>{reason}</Text> : null}
      </View>
      {onRetry ? (
        <MobileButton label={tf("retry")} variant="outline" onPress={onRetry} />
      ) : null}
    </View>
  );
}

type Result<T> = {
  status: "loading" | "error" | "success";
  data?: T | null;
  error?: { code?: string } | null;
  reload: () => void;
};

export function ResultState<T>({
  r,
  isEmpty,
  empty,
  loadingTitle,
  testID,
  children,
}: {
  r: Result<T>;
  isEmpty?: (data: T) => boolean;
  empty?: { title?: string; reason?: string };
  loadingTitle?: string;
  testID?: string;
  children: (data: NonNullable<T>) => React.ReactNode;
}) {
  if (r.status === "loading") {
    return <MobileState kind="loading" title={loadingTitle} testID={testID} />;
  }

  if (r.status === "error") {
    return isPermissionError(r.error?.code) ? (
      <MobileState kind="permission" testID={testID} />
    ) : (
      <MobileState kind="unavailable" onRetry={r.reload} testID={testID} />
    );
  }

  if (r.data == null) {
    return <MobileState kind="unavailable" onRetry={r.reload} testID={testID} />;
  }

  const hasNoResults = isEmpty
    ? isEmpty(r.data)
    : Array.isArray(r.data) && r.data.length === 0;
  if (hasNoResults) {
    return <MobileState kind="empty" title={empty?.title} reason={empty?.reason} testID={testID} />;
  }

  return <>{children(r.data as NonNullable<T>)}</>;
}

export function Columns({
  tablet,
  children,
  aside,
}: {
  tablet?: boolean;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <View style={[styles.columns, tablet ? styles.columnsTablet : styles.columnsPhone]}>
      <View style={tablet ? styles.mainColumn : undefined}>{children}</View>
      {aside != null ? <View style={tablet ? styles.asideColumn : undefined}>{aside}</View> : null}
    </View>
  );
}

type TextComponentProps = TextProps & { children: React.ReactNode };

export function MetaText({ style, ...props }: TextComponentProps) {
  return <Text {...props} style={[styles.meta, style]} />;
}

export function BodyText({ style, ...props }: TextComponentProps) {
  return <Text {...props} style={[styles.body, style]} />;
}

export function SectionTitle({ style, ...props }: TextComponentProps) {
  return <Text {...props} accessibilityRole="header" style={[styles.sectionTitle, style]} />;
}

const styles = StyleSheet.create({
  title: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    marginBottom: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACE.sm,
  },
  titleText: {
    color: C.ink,
    flex: 1,
    fontFamily: FONT.heading,
    fontSize: 22,
    minWidth: 0,
  },
  subtitle: {
    color: C.muted,
    fontFamily: FONT.bodyMd,
    fontSize: 14,
    marginTop: SPACE.xs,
  },
  badge: {
    alignItems: "center",
    borderRadius: RADIUS.chip,
    flexDirection: "row",
    gap: SPACE.xs,
    paddingHorizontal: SPACE.sm,
    paddingVertical: SPACE.xs,
  },
  badgeText: {
    fontFamily: FONT.bodyBold,
    fontSize: 12,
  },
  unavailable: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACE.sm,
  },
  unavailableCopy: {
    flex: 1,
    minWidth: 0,
  },
  unavailableLabel: {
    color: C.ink,
    fontFamily: FONT.bodyBold,
    fontSize: 14,
  },
  unavailableReason: {
    color: C.muted,
    fontFamily: FONT.bodyMd,
    fontSize: 14,
    marginTop: SPACE.xs,
  },
  columns: {
    gap: SPACE.lg,
  },
  columnsPhone: {
    flexDirection: "column",
  },
  columnsTablet: {
    flexDirection: "row",
  },
  mainColumn: {
    flex: 1.4,
    minWidth: 0,
  },
  asideColumn: {
    flex: 1,
    minWidth: 0,
  },
  meta: {
    color: C.muted,
    fontFamily: FONT.bodyMd,
    fontSize: 14,
  },
  body: {
    color: C.ink,
    fontFamily: FONT.bodyMd,
    fontSize: 16,
  },
  sectionTitle: {
    color: C.ink,
    fontFamily: FONT.headingMd,
    fontSize: 18,
  },
});
