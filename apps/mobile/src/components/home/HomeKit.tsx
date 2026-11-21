import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow, WARM_CHROME, WORKSPACE } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { Skeleton } from "@mobile/components/StateKit";
import { ICON_PATHS, Icon } from "@mobile/icons";
import type { RoleTaskCoverage } from "@aivo/role-tasks";
import {
  aboveFoldTasks,
  freshnessBadge,
  type FreshnessInput,
  type HomeTask,
} from "@/components/home/contract";

/**
 * Role Home Framework — native composition kit (docs 03/10/11).
 *
 * Same semantic contract as `apps/web/src/components/home/*` (the resolvers
 * and vocabulary are imported from the shared contract file), composed with
 * native idioms: one column, a pinned context row, ≤2 inbox rows + "All (n)",
 * progressive disclosure below. Copy arrives pre-localized from the screens;
 * the kit itself only owns the shared `home.*` strings.
 */

/* ------------------------------------------------------------------ */
/* Context row + freshness                                             */
/* ------------------------------------------------------------------ */

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function DataFreshnessBadge({ input }: { input: FreshnessInput }) {
  const t = useTranslations("home.freshness");
  const now = useNow();
  const badge = freshnessBadge({ ...input, now });
  const label =
    badge.kind === "updated"
      ? t("updated", { time: badge.time ?? "" })
      : badge.kind === "offline"
        ? t("offline", { day: badge.day ?? "" })
        : t(badge.kind);
  const tone =
    badge.kind === "live" ? (WARM_CHROME ? C.successInkDeepest : C.green)
      : badge.kind === "unavailable" ? (WARM_CHROME ? C.dangerInkDeep : C.amber)
      : badge.kind === "delayed" ? (WARM_CHROME ? C.warnInkDeep : C.amber) : C.muted;
  return (
    <View style={s.freshRow} accessibilityLiveRegion="polite">
      {WARM_CHROME && (badge.kind === "live" || badge.kind === "unavailable" || badge.kind === "delayed") ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name={badge.kind === "live" ? "check" : badge.kind === "unavailable" ? "shield" : "sessions"} color={tone} size={14} />
        </View>
      ) : badge.pulse ? <View style={[s.freshDot, { backgroundColor: C.green }]} /> : null}
      <Text style={[s.freshText, { color: tone }]}>{label}</Text>
    </View>
  );
}

/**
 * Pinned context row: the one switcher pill + freshness. The greeting
 * renders beneath, once — never a repeated identity block.
 */
export function HomeContextHeader({
  greeting,
  switcher,
  freshness,
  workspace = false,
}: {
  greeting: string;
  switcher?: React.ReactNode;
  freshness?: FreshnessInput;
  workspace?: boolean;
}) {
  return (
    <View>
      {(switcher || freshness) && (
        <View style={s.contextRow}>
          <View style={{ flex: 1, minWidth: 0 }}>{switcher}</View>
          {freshness && <DataFreshnessBadge input={freshness} />}
        </View>
      )}
      <Text accessibilityRole="header" style={[s.greeting, workspace && { color: WORKSPACE.ink }]}>
        {greeting}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* L1 — PrimaryActionCard                                              */
/* ------------------------------------------------------------------ */

export function PrimaryActionCard({
  icon,
  eyebrow,
  title,
  why,
  ctaLabel,
  ctaTestID,
  onAct,
  reassurance,
  disabled,
  hitTarget = 48,
  workspace = false,
  flat = false,
}: {
  icon?: string;
  /** Pre-localized "Next for you" (screens pass `home.common.nextForYou`). */
  eyebrow?: string;
  title: string;
  why?: string;
  ctaLabel: string;
  ctaTestID?: string;
  onAct: () => void;
  reassurance?: string;
  disabled?: boolean;
  hitTarget?: number;
  workspace?: boolean;
  flat?: boolean;
}) {
  const t = useTranslations("home.common");
  const [focused, setFocused] = React.useState(false);
  return (
    <View
      style={[
        s.primaryCard,
        workspace && {
          backgroundColor: WORKSPACE.panel,
          borderColor: WORKSPACE.border,
          borderRadius: WORKSPACE.radiusPanel,
        },
        WARM_CHROME && {
          backgroundColor: workspace ? WARM_CHROME.sageBand : WARM_CHROME.lavenderBand,
          borderColor: WARM_CHROME.border,
          borderRadius: WARM_CHROME.cardRadius,
          borderWidth: 1,
        },
        !WARM_CHROME && !flat && shadow(8),
      ]}
    >
      <View style={s.primaryTop}>
        {icon ? (
          <View style={s.primaryIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {ICON_PATHS[icon] ? <Icon name={icon} color={workspace ? WORKSPACE.primary : C.primary} size={24} /> : <Text style={{ fontSize: 24 }}>{icon}</Text>}
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.primaryEyebrow, workspace && { color: WORKSPACE.primary }]}>{eyebrow ?? t("nextForYou")}</Text>
          <Text style={[s.primaryTitle, workspace && { color: WORKSPACE.ink }]}>{title}</Text>
          {why ? <Text style={[s.primaryWhy, workspace && { color: WORKSPACE.muted }]}>{why}</Text> : null}
        </View>
      </View>
      <Pressable
        testID={ctaTestID}
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
        accessibilityHint={why}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onAct}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          s.primaryCta,
          workspace && { backgroundColor: WORKSPACE.primary },
          { minHeight: hitTarget },
          WARM_CHROME ? {
            backgroundColor: pressed ? WARM_CHROME.action.pressed : WARM_CHROME.action.background,
            borderRadius: WARM_CHROME.action.radius,
            ...(focused ? { outlineColor: WARM_CHROME.action.focus, outlineWidth: 2, outlineOffset: 2 } : {}),
            opacity: disabled ? 0.55 : 1,
          } : pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={s.primaryCtaText}>{ctaLabel}</Text>
      </Pressable>
      {reassurance ? <Text style={s.primaryReassurance}>{reassurance}</Text> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* L2 — PriorityInbox (≤2 visible on phones + "All (n)")               */
/* ------------------------------------------------------------------ */

export function PriorityInbox({
  tasks,
  visibleCount = 2,
  onOpenTask,
  promotedTaskId,
  degraded,
  pending,
  coverage,
  workspace = false,
  flat = false,
}: {
  tasks: HomeTask[];
  visibleCount?: number;
  onOpenTask: (task: HomeTask) => void;
  onOpenAll?: () => void;
  promotedTaskId?: string;
  /**
   * Set when one or more task-source reads FAILED: the inbox must never
   * claim "nothing needs your attention" over unknown state (doc 13, web
   * PriorityInbox parity). Renders in place of the all-clear row, or
   * appended beneath a partial list.
   */
  degraded?: { message: string; onRetry?: () => void };
  pending?: boolean;
  coverage?: RoleTaskCoverage[];
  workspace?: boolean;
  flat?: boolean;
}) {
  const t = useTranslations("home.common");
  const [expanded, setExpanded] = React.useState(false);
  const [filter, setFilter] = React.useState("");
  const [page, setPage] = React.useState(0);
  const { visible } = aboveFoldTasks(tasks.filter((task) => task.id !== promotedTaskId), visibleCount);
  const kinds = Array.from(new Set(tasks.map((task) => task.taskKind).filter(Boolean))) as string[];
  const filtered = filter ? tasks.filter((task) => task.taskKind === filter) : tasks;
  const pageCount = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, pageCount - 1);
  const pageTasks = filtered.slice(currentPage * 10, currentPage * 10 + 10);
  const totalCount = tasks.length;

  return (
    <View>
      <View style={s.sectionRow}>
        <Text accessibilityRole="header" style={[s.sectionTitle, workspace && { color: WORKSPACE.ink }]}>
          {t("needsAttention")}
        </Text>
        {expanded || totalCount > visible.length ? (
          <Pressable style={s.textTarget} accessibilityRole="button" onPress={() => setExpanded((value) => !value)} hitSlop={8} accessibilityState={{ expanded }}>
            <Text style={[s.sectionLink, workspace && { color: WORKSPACE.primary }]}>
              {expanded ? t("showFewerTasks") : t("showAllReturnedTasks", { count: totalCount })}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={[s.taskMeta, workspace && { color: WORKSPACE.muted }]}>
        {coverage?.length && coverage.every((item) => item.complete && item.totalCount !== null)
          ? t("totalTasksCount", { count: coverage.reduce((sum, item) => sum + (item.totalCount == null ? 0 : item.totalCount), 0) })
          : t("shownCountMoreMayExist", { count: totalCount })}
      </Text>
      {visible.length === 0 && (!expanded || !totalCount) ? (
        pending ? null : degraded ? (
          <PartialDataState message={degraded.message} onRetry={degraded.onRetry} />
        ) : (
          <CompactEmptyState icon="🌤" message={t("nothingNeedsAttention")} />
        )
      ) : (
        <>
          {(expanded ? pageTasks : visible).map((task) => (
            <PriorityTaskCard key={task.id} task={task} onOpen={onOpenTask} workspace={workspace} flat={flat} />
          ))}
          {expanded ? (
            <View style={{ gap: 8 }}>
              {filter && filtered.length === 0 && !pending && !degraded ? (
                <CompactEmptyState message={t("tasksReturned", { count: filtered.length })} />
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: WARM_CHROME ? "wrap" : "nowrap" }}>
                <Text style={s.taskMeta}>{t("filterTaskKind")}</Text>
                <Pressable style={s.textTarget} accessibilityRole="button" onPress={() => { setFilter(""); setPage(0); }}>
                  <Text style={s.sectionLink}>{t("allTaskKinds")}</Text>
                </Pressable>
                {kinds.map((kind) => (
                  <Pressable key={kind} style={s.textTarget} accessibilityRole="button" onPress={() => { setFilter(kind); setPage(0); }}>
                    <Text style={s.sectionLink}>{kind.replaceAll("_", " ")}</Text>
                  </Pressable>
                ))}
              </View>
              {pageCount > 1 ? (
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Pressable style={s.textTarget} disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)}>
                    <Text style={s.sectionLink}>{t("previousPage")}</Text>
                  </Pressable>
                  <Text style={s.taskMeta}>{t("pageOf", { page: currentPage + 1, count: pageCount })}</Text>
                  <Pressable style={s.textTarget} disabled={currentPage + 1 >= pageCount} onPress={() => setPage(currentPage + 1)}>
                    <Text style={s.sectionLink}>{t("nextPage")}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}
          {degraded ? <PartialDataState message={degraded.message} onRetry={degraded.onRetry} /> : null}
        </>
      )}
    </View>
  );
}

export function PriorityTaskCard({
  task,
  onOpen,
  workspace = false,
  flat = false,
}: {
  task: HomeTask;
  onOpen: (task: HomeTask) => void;
  workspace?: boolean;
  flat?: boolean;
}) {
  const meta = [task.context, task.dueLabel].filter(Boolean).join(" · ");
  const iconName = typeof task.icon === "string" && ICON_PATHS[task.icon] ? task.icon : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[task.title, meta, task.statusChip, task.actionLabel]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ disabled: task.disabled }}
      disabled={task.disabled}
      onPress={() => onOpen(task)}
      style={({ pressed }) => [
        s.taskRow,
        workspace && { backgroundColor: WORKSPACE.card, borderColor: WORKSPACE.border },
        !WARM_CHROME && !flat && shadow(4),
        pressed && { opacity: 0.9 },
      ]}
    >
      {task.icon ? (
        <View style={s.taskIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {iconName ? <Icon name={iconName} color={workspace ? WORKSPACE.primary : C.primary} size={18} /> : <Text style={{ fontSize: 16 }}>{task.icon}</Text>}
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={s.taskTitleRow}>
          <Text style={[s.taskTitle, workspace && { color: WORKSPACE.ink }]}>
            {task.title}
          </Text>
          {task.statusChip ? (
            <View style={s.taskChip}>
              <Text style={s.taskChipText}>{task.statusChip}</Text>
            </View>
          ) : null}
        </View>
        {meta ? (
          <Text style={[s.taskMeta, workspace && { color: WORKSPACE.muted }]}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Text style={[s.taskAction, workspace && { color: WORKSPACE.primary }]}>{task.actionLabel}</Text>
      {task.disabledMessage ? <Text style={s.taskMeta}>{task.disabledMessage}</Text> : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* States — compact vocabulary (doc 13)                                */
/* ------------------------------------------------------------------ */

/** One quiet row — never a full-size empty card on a recomposed home. */
export function CompactEmptyState({ icon, message }: { icon?: string; message: string }) {
  return (
    <View accessibilityRole="text" style={s.emptyRow}>
      {icon ? (ICON_PATHS[icon] ? <Icon name={icon} color={C.primary} size={16} /> : <Text style={{ fontSize: 14 }}>{icon}</Text>) : null}
      <Text style={s.emptyText}>{message}</Text>
    </View>
  );
}

/** Module-level degradation with recovery — the page never dies with it. */
export function PartialDataState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  const t = useTranslations("home.common");
  return (
    <View style={s.partialRow}>
      {WARM_CHROME ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="shield" color={C.warnInkDeep} size={16} />
        </View>
      ) : null}
      <Text style={s.partialText}>{message}</Text>
      {onRetry ? (
        <Pressable style={s.textTarget} accessibilityRole="button" onPress={onRetry} hitSlop={8}>
          <Text style={s.sectionLink}>{retryLabel ?? t("tryAgain")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Zero-leak restricted row: no counts, titles, previews, or cached echo. */
export function AccessRestrictedState({ message, detail }: { message: string; detail?: string }) {
  return (
    <View accessibilityRole="text" style={s.emptyRow}>
      <Icon name="lock" size={14} color={C.muted} />
      <View style={{ flex: 1 }}>
        <Text style={[s.emptyText, { color: C.ink, fontFamily: FONT.adultBold }]}>{message}</Text>
        {detail ? <Text style={s.emptyText}>{detail}</Text> : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* L3 helpers                                                          */
/* ------------------------------------------------------------------ */

export interface MetricChipData {
  key: string;
  value: string;
  label: string;
  /** Full-sentence VoiceOver/TalkBack label. */
  a11yLabel: string;
  icon?: string;
}

/** Decision chips — replaces KPI grids on homes. Unavailable data is a
 *  labeled state at the call site, never a zero-defaulted chip. */
export function MetricChipRow({ metrics }: { metrics: MetricChipData[] }) {
  if (metrics.length === 0) return null;
  return (
    <View style={s.chipRow}>
      {metrics.map((m) => (
        <View key={m.key} accessible accessibilityLabel={m.a11yLabel} style={s.metricChip}>
          {m.icon ? <Text style={{ fontSize: 13 }}>{m.icon}</Text> : null}
          <Text style={s.metricValue}>{m.value}</Text>
          <Text style={s.metricLabel}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function HomeSectionHeader({
  title,
  actionLabel,
  onAction,
  workspace = false,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  workspace?: boolean;
}) {
  return (
    <View style={s.sectionRow}>
      <Text accessibilityRole="header" style={[s.sectionTitle, workspace && { color: WORKSPACE.ink }]}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <Text style={[s.sectionLink, workspace && { color: WORKSPACE.primary }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Progressive-disclosure wrapper (doc 11): spacing container for the mobile
 * one-column stack; callers gate children by density/role rules.
 */
export function HomeMobileSection({ children }: { children: React.ReactNode }) {
  return <View style={{ marginTop: 14 }}>{children}</View>;
}

/** Structure-true loading (L1 → L2 → L3), no spinners. */
export function HomeSkeleton() {
  const t = useTranslations("home.common");
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t("loadingHome")}>
      <View style={[s.primaryCard, { minHeight: 120, justifyContent: "center" }]}>
        <Skeleton lines={2} card={false} />
      </View>
      <View style={[s.taskRow, { minHeight: 56 }]}>
        <Skeleton lines={1} card={false} />
      </View>
      <View style={[s.taskRow, { minHeight: 56 }]}>
        <Skeleton lines={1} card={false} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */

const s = StyleSheet.create({
  contextRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  greeting: {
    fontFamily: FONT.heading,
    fontSize: WARM_CHROME ? 28 : 24,
    color: C.ink,
    marginBottom: 12,
  },
  freshRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  freshDot: { width: 7, height: 7, borderRadius: 4 },
  freshText: { fontFamily: FONT.adultBold, fontSize: 11.5 },

  primaryCard: {
    backgroundColor: C.primaryWash,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: C.primaryLight,
    padding: 16,
    marginBottom: 14,
  },
  primaryTop: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  primaryIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryEyebrow: {
    fontFamily: FONT.adultExtraBold,
    fontSize: 10.5,
    letterSpacing: 1,
    textTransform: "uppercase",
    color: C.primary,
  },
  primaryTitle: { fontFamily: FONT.heading, fontSize: WARM_CHROME ? 20 : 16.5, color: C.ink, marginTop: 2 },
  primaryWhy: { fontFamily: WARM_CHROME?.bodyFont ?? FONT.adult, fontSize: WARM_CHROME ? 16 : 12.5, color: C.muted, marginTop: 3 },
  primaryCta: {
    marginTop: 12,
    backgroundColor: C.primary,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  primaryCtaText: { fontFamily: WARM_CHROME?.action.font ?? FONT.adultExtraBold, fontSize: WARM_CHROME ? 16 : 14.5, color: WARM_CHROME?.action.foreground ?? C.card, textAlign: WARM_CHROME ? "center" : undefined },
  primaryReassurance: { fontFamily: FONT.adult, fontSize: 11.5, color: C.muted2, marginTop: 8 },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8,
  },
  sectionTitle: { fontFamily: FONT.heading, fontSize: WARM_CHROME ? 20 : 14.5, color: C.ink, flexShrink: WARM_CHROME ? 1 : undefined },
  sectionLink: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.primary },

  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 8,
    minHeight: 48,
  },
  taskIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.primaryWash2,
    alignItems: "center",
    justifyContent: "center",
  },
  textTarget: WARM_CHROME ? { minHeight: 44, justifyContent: "center" } : {},
  taskTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: WARM_CHROME ? "wrap" : "nowrap" },
  taskTitle: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.ink, flexShrink: 1 },
  taskChip: {
    backgroundColor: C.warnWashAmber,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  taskChipText: { fontFamily: FONT.adultExtraBold, fontSize: 10, color: C.ink },
  taskMeta: { fontFamily: FONT.adult, fontSize: 11.5, color: C.muted, marginTop: 1 },
  taskAction: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.primary },

  emptyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.borderSoft,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  emptyText: { fontFamily: FONT.adult, fontSize: 12.5, color: C.muted, flexShrink: 1 },

  partialRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.warnWashAmber,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  partialText: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.ink, flex: 1 },

  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metricChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: C.card,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  metricValue: { fontFamily: FONT.adultExtraBold, fontSize: 12.5, color: C.ink },
  metricLabel: { fontFamily: FONT.adult, fontSize: 11.5, color: C.muted },
});
