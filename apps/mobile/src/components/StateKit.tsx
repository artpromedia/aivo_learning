import * as React from "react";
import { View, ActivityIndicator, Pressable, StyleSheet, AccessibilityInfo } from "react-native";
import { Text } from "./ApprovedType";
import type { StateId } from "@aivo/state-contract";
import { C, RADIUS, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/**
 * The native half of the state taxonomy (@aivo/state-contract).
 *
 * Same 22 meanings as the web, drawn for a phone. Every string is a key — the
 * kit used to hardcode English and emoji, which meant a Spanish-speaking
 * parent hitting an error read it in English. Every failure carries a recovery
 * action, and state changes that replace content are announced.
 */

/** Result-shaped object from useData/useResult. */
export interface Res<T> {
  status: "loading" | "error" | "success";
  data?: T;
  reload: () => void;
}

/** Announce a state change that swaps out content (04, rule 3). */
function useAnnounce(message: string | null) {
  React.useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}

export function Loading() {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap} accessibilityRole="progressbar">
      <ActivityIndicator color={C.primary} />
      <Text style={s.sub}>{t("loading")}</Text>
    </View>
  );
}

/**
 * `loading.skeleton` — shimmer blocks matching the card geometry that is about
 * to arrive. Native had no skeleton at all; a spinner on a list the user has
 * seen before is a step backwards from showing its shape.
 */
export function Skeleton({ lines = 3, card = true }: { lines?: number; card?: boolean }) {
  return (
    <View style={card ? s.skeletonCard : undefined} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: lines }).map((_, i) => (
        <View key={i} style={[s.skeletonBar, { width: i === lines - 1 ? "60%" : "100%" }]} />
      ))}
    </View>
  );
}

export function EmptyState({ title, body }: { title?: string; body?: string }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <View style={s.bubble}><Icon name="resources" size={22} color={C.muted} /></View>
      <Text style={s.title}>{title ?? t("emptyTitle")}</Text>
      <Text style={s.body}>{body ?? t("emptyBody")}</Text>
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const t = useTranslations("mobile.states");
  useAnnounce(t("errorTitle"));
  return (
    <View style={s.wrap}>
      <View style={[s.bubble, { backgroundColor: C.dangerWashWarm }]}><Icon name="shield" size={22} color={C.dangerInk} /></View>
      <Text style={s.title}>{t("errorTitle")}</Text>
      <Text style={s.body}>{t("errorBody")}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={s.retry} accessibilityRole="button" accessibilityLabel={t("retry")}>
          <Icon name="refresh" size={15} color="#fff" />
          <Text style={s.retryText}>{t("retry")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PermissionDenied({ title, body }: { title?: string; body?: string }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <View style={s.lockBubble}>
        <Icon name="lock" size={22} color={C.inkWarmMuted} />
      </View>
      <Text style={s.title}>{title ?? t("permTitle")}</Text>
      <Text style={s.body}>{body ?? t("permBody")}</Text>
    </View>
  );
}

/**
 * `perm.restricted` — the section exists for this role but not for this
 * learner. It renders in place with the reason; hiding it would read as "this
 * feature doesn't exist" rather than "you weren't given this part".
 */
export function PermissionRestricted({ title, reason }: { title: string; reason?: string }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.restricted} accessibilityRole="summary">
      <Text style={s.restrictedTitle}>{title}</Text>
      <Text style={s.body}>{reason ?? t("restrictedBody")}</Text>
    </View>
  );
}

/** `offline` — persistent, non-blocking, with the queued-write count. */
export function OfflineBanner({ queued = 0, onSyncNow }: { queued?: number; onSyncNow?: () => void }) {
  const t = useTranslations("mobile.states");
  useAnnounce(t("offlineTitle"));
  return (
    <View style={[s.banner, { backgroundColor: C.warnWashSand, borderColor: C.warnBorderStone }]} accessibilityRole="alert">
      <Icon name="refresh" size={15} color={C.warnInkTaupe} />
      <Text style={s.bannerText}>{queued > 0 ? t("offlineQueued", { count: queued }) : t("offlineTitle")}</Text>
      {onSyncNow && queued > 0 ? (
        <Pressable onPress={onSyncNow} accessibilityRole="button" style={s.bannerBtn}>
          <Text style={s.bannerBtnText}>{t("syncNow")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `stale` — cached content on screen because the refresh failed. */
export function StaleChip({ minutes, onRefresh }: { minutes: number; onRefresh?: () => void }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.chip} accessibilityRole="text">
      <Icon name="refresh" size={12} color={C.warnInk} />
      <Text style={s.chipText}>{t("updatedAgo", { minutes })}</Text>
      {onRefresh ? (
        <Pressable onPress={onRefresh} accessibilityRole="button" hitSlop={8}>
          <Text style={[s.chipText, { textDecorationLine: "underline" }]}>{t("refresh")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `sync.pending` — this row is saved on the device, not yet on the server. */
export function SyncPendingBadge() {
  const t = useTranslations("mobile.states");
  return (
    <View style={[s.chip, { backgroundColor: C.blueWash, borderColor: C.infoBorder }]}>
      <Icon name="refresh" size={12} color={C.infoInk} />
      <Text style={[s.chipText, { color: C.infoInk }]}>{t("willSync")}</Text>
    </View>
  );
}

/** `rate.limited` — the action is disabled and says for how long. */
export function RateLimited({ seconds }: { seconds: number }) {
  const t = useTranslations("mobile.states");
  const [remaining, setRemaining] = React.useState(seconds);
  React.useEffect(() => setRemaining(seconds), [seconds]);
  React.useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);
  const clock = `${Math.floor(Math.max(0, remaining) / 60)}:${String(Math.max(0, remaining) % 60).padStart(2, "0")}`;
  return (
    <View style={s.banner} accessibilityRole="text">
      <Icon name="sessions" size={15} color={C.muted} />
      <Text style={s.bannerText}>{t("tryAgainIn", { time: clock })}</Text>
    </View>
  );
}

/** `access.revoked` — a grant ended mid-session. Says whose, and who to ask. */
export function AccessRevoked({ learner, contact }: { learner?: string | null; contact?: string | null }) {
  const t = useTranslations("mobile.states");
  useAnnounce(t("revokedTitle"));
  return (
    <View style={[s.banner, { backgroundColor: C.dangerWashWarm, borderColor: C.dangerBorderWarm }]} accessibilityRole="alert">
      <Icon name="lock" size={15} color={C.dangerInkDeep} />
      <Text style={[s.bannerText, { color: C.dangerInkDeepest }]}>
        {learner ? t("revokedNamed", { learner }) : t("revokedTitle")}
        {contact ? ` ${t("revokedContact", { contact })}` : ""}
      </Text>
    </View>
  );
}

/** `conflict` — a newer version exists. Never resolved silently. */
export function ConflictPanel({
  onKeepMine,
  onTakeNewest,
}: {
  onKeepMine: () => void;
  onTakeNewest: () => void;
}) {
  const t = useTranslations("mobile.states");
  useAnnounce(t("conflictTitle"));
  return (
    <View style={s.conflict} accessibilityRole="alert">
      <Text style={s.title}>{t("conflictTitle")}</Text>
      <Text style={s.body}>{t("conflictBody")}</Text>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Pressable onPress={onKeepMine} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("keepMine")}</Text>
        </Pressable>
        <Pressable onPress={onTakeNewest} accessibilityRole="button" style={s.retry}>
          <Text style={s.retryText}>{t("takeNewest")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** `invite.expired` — a used or expired token, with a way to ask for a new one. */
export function InviteUnavailable({ onRequestNew }: { onRequestNew?: () => void }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <View style={s.lockBubble}><Icon name="mail" size={22} color={C.inkWarmMuted} /></View>
      <Text style={s.title}>{t("inviteExpiredTitle")}</Text>
      <Text style={s.body}>{t("inviteExpiredBody")}</Text>
      {onRequestNew ? (
        <Pressable onPress={onRequestNew} accessibilityRole="button" style={s.retry}>
          <Text style={s.retryText}>{t("requestNewInvite")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.fieldErr} accessibilityLiveRegion="polite">
      <Icon name="shield" size={13} color={C.dangerInk} />
      <Text style={s.fieldErrText}>{children}</Text>
    </View>
  );
}

/** Render-prop wrapper: loading / error / empty / success for any list surface. */
export function DataState<T>({
  r,
  isEmpty,
  skeleton,
  children,
}: {
  r: Res<T>;
  isEmpty?: (d: T) => boolean;
  /** Render skeleton geometry instead of a spinner when the layout is known. */
  skeleton?: boolean;
  children: (d: T) => React.ReactNode;
}) {
  if (r.status === "loading") return skeleton ? <Skeleton /> : <Loading />;
  if (r.status === "error") return <ErrorState onRetry={r.reload} />;
  const d = r.data as T;
  const empty = isEmpty ? isEmpty(d) : Array.isArray(d) && d.length === 0;
  if (empty) return <EmptyState />;
  return <>{children(d)}</>;
}

/** The state ids this kit can render — asserted against the shared contract. */
export const NATIVE_STATE_COVERAGE: readonly StateId[] = [
  "loading.initial",
  "loading.skeleton",
  "empty",
  "perm.denied",
  "perm.restricted",
  "offline",
  "stale",
  "sync.pending",
  "validation.error",
  "server.error",
  "conflict",
  "invite.expired",
  "access.revoked",
  "rate.limited",
];

const s = StyleSheet.create({
  wrap: { padding: 34, alignItems: "center", justifyContent: "center" },
  bubble: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primaryWash3, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  title: { fontWeight: "800", fontSize: 16, color: C.ink, marginBottom: 4, textAlign: "center" },
  body: { fontSize: 13.5, color: C.muted, textAlign: "center", lineHeight: 19, maxWidth: 280 },
  sub: { marginTop: 10, color: C.muted, fontWeight: "700" },
  retry: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 16, minHeight: TARGET.min, justifyContent: "center", marginTop: 14 },
  retryText: { color: C.white, fontWeight: "800", fontSize: 13 },
  ghostBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 16, minHeight: TARGET.min, marginTop: 14 },
  ghostBtnText: { color: C.ink, fontWeight: "800", fontSize: 13 },
  lockBubble: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.warnWashSand, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  fieldErr: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  fieldErrText: { color: C.dangerInk, fontWeight: "700", fontSize: 12.5 },
  skeletonCard: { backgroundColor: C.card, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.border, padding: 16, gap: 10 },
  skeletonBar: { height: 12, borderRadius: 9999, backgroundColor: C.divider, marginBottom: 8 },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10 },
  bannerText: { flex: 1, fontSize: 13, fontWeight: "700", color: C.ink2 },
  bannerBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.sm, backgroundColor: C.primary },
  bannerBtnText: { color: C.white, fontWeight: "800", fontSize: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderWidth: 1, borderColor: C.warnBorderTan, backgroundColor: C.warnWash, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, fontWeight: "800", color: C.warnInk },
  restricted: { borderWidth: 1, borderStyle: "dashed", borderColor: C.border, backgroundColor: C.divider, borderRadius: RADIUS.lg, padding: 16, gap: 4 },
  restrictedTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  conflict: { borderWidth: 1, borderColor: C.warnBorderTan, backgroundColor: C.warnWash, borderRadius: RADIUS.lg, padding: 16 },
});

/**
 * R3 — the five contributor-status fields as separate pills (§15 D-row);
 * a field with no source is not rendered, never guessed. Keys `team.pill.*`.
 */
import type { ContributorRow } from "@/lib/journey/contributor-row";

export function ContributorStatusPills({ row }: { row: ContributorRow }) {
  const t = useTranslations("team.pill");
  const localeDate = useLocaleDate();
  const pill = (
    label: string,
    opts: { ok?: boolean; info?: boolean; warn?: boolean; danger?: boolean; extra?: string | null } = {},
  ) => (
    <View
      key={label}
      style={[
        cs.pill,
        opts.ok && cs.pillOk,
        opts.info && cs.pillInfo,
        opts.warn && cs.pillWarn,
        opts.danger && cs.pillDanger,
        !(opts.ok || opts.info || opts.warn || opts.danger) && cs.pillMuted,
      ]}
    >
      <Text
        style={[
          cs.pillText,
          opts.ok && cs.textOk,
          opts.info && cs.textInfo,
          opts.warn && cs.textWarn,
          opts.danger && cs.textDanger,
          !(opts.ok || opts.info || opts.warn || opts.danger) && cs.textMuted,
        ]}
      >
        {label}
        {opts.extra ? ` · ${opts.extra}` : ""}
      </Text>
    </View>
  );
  const pills: React.ReactNode[] = [];
  if (row.access) pills.push(pill(t(`access.${row.access}`), { ok: row.access === "active" }));
  if (row.submission) {
    pills.push(
      pill(t(`submission.${row.submission.state}`), {
        ok: row.submission.state === "submitted",
        info: row.submission.state === "invited" || row.submission.state === "started",
        extra:
          row.submission.expiresAt
            ? t("expiresOn", { date: formatDate(localeDate, row.submission.expiresAt) })
            : null,
      }),
    );
  }
  if (row.policy) pills.push(pill(t(`policy.${row.policy}`), { info: row.policy === "required" }));
  if (row.review) pills.push(pill(t(`review.${row.review.state}`), { warn: true, extra: row.review.rev ? `r${row.review.rev}` : null }));
  if ((row.conflicts?.length ?? 0) > 0) pills.push(pill(t("conflict"), { danger: true }));
  if (!pills.length) return null;
  return <View style={cs.row} testID="contributor-status-pills">{pills}</View>;
}

// Locale hook is declared above via useTranslations' module; reuse it so the
// expiry date honours the learner's locale instead of slicing an ISO string.
import { useLocale } from "@mobile/i18n";
import { formatDate } from "@mobile/i18n-format";
function useLocaleDate(): string {
  const { locale } = useLocale();
  return locale;
}

const cs = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { borderWidth: 1, borderRadius: 9999, paddingHorizontal: 8, paddingVertical: 3 },
  pillOk: { borderColor: C.successBorderMint, backgroundColor: C.successWash },
  pillInfo: { borderColor: C.infoBorderBright, backgroundColor: C.infoWashSkyLight },
  pillWarn: { borderColor: C.warnBorder, backgroundColor: C.warnWashCream },
  pillDanger: { borderColor: C.dangerBorder, backgroundColor: C.dangerWash },
  pillMuted: { borderColor: C.border, backgroundColor: C.divider },
  pillText: { fontSize: 11.5, fontWeight: "800" },
  textOk: { color: C.successInkDeep },
  textInfo: { color: C.infoInkOcean },
  textWarn: { color: C.warnInk },
  textDanger: { color: C.dangerInkDeep },
  textMuted: { color: C.muted },
});
