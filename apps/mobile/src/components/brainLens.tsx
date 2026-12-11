import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations, useLocale } from "@mobile/i18n";
import { formatDateTime } from "@/lib/time";
import { useData } from "@mobile/useData";
import type { Result } from "@/lib/contracts/types";
import { getBrainLens } from "@/lib/api/brain-lens";

/**
 * D04 role lens — mobile twins of components/brain/lens/RoleLens.tsx
 * (brief P3 §2). The server projection is authoritative; hidden fields are
 * counted, never named, for non-guardian roles.
 */

export interface LensField { id: string; label: string; capability: "view" | "request" | "edit" | "hidden" }
export interface BrainLens {
  role: string;
  relationshipId: string | null;
  scope: { domains: string[]; fields: LensField[] };
  hiddenCount: number;
  provenance: { policy: "default" | "district" | "family"; grantId: string | null; grantedAt: string | null };
}

/** Real transport: the shared web `/api/bff/family` client already resolves
 * apiUrl()/authHeaders() on native (same convention as entry-check calls). */
export function useBrainLens(
  learnerId: string | null,
  fetchLens: (id: string) => Promise<Result<BrainLens | null>> = getBrainLens,
) {
  return useData<BrainLens | null>(
    () => (learnerId ? fetchLens(learnerId) : Promise.resolve({ status: "success", data: null })),
    [learnerId],
    null,
  );
}

export function RoleLensBadge({ lens }: { lens: BrainLens }) {
  const t = useTranslations("lens");
  return (
    <View style={s.badge} testID="role-lens-badge">
      <Text style={s.badgeText}>{t(`role.${lens.role}`)}</Text>
      <Text style={s.badgeSub}>{t(`policy.${lens.provenance.policy}`)}</Text>
    </View>
  );
}

export function FieldCapabilityList({ lens }: { lens: BrainLens }) {
  const t = useTranslations("lens");
  return (
    <View testID="field-capability-list" style={s.list}>
      {lens.scope.fields.map((f) => (
        <View key={f.id} style={s.row}>
          <Text style={s.rowLabel}>{f.label || f.id}</Text>
          <Text style={s.rowCap}>{t(`cap.${f.capability}`)}</Text>
        </View>
      ))}
      {lens.hiddenCount > 0 ? <Text style={s.hidden}>{t("hiddenCount", { n: lens.hiddenCount })}</Text> : null}
    </View>
  );
}

/**
 * 409 reauthorization_failed surfaced after an offline flush — keep or
 * discard the device copy. "Not sent — your access changed." (§19).
 */
export function RejectedQueuedWriteBanner({ learnerName, failureMessage, onKeep, onDiscard }: {
  failureMessage?: string;
  learnerName: string; date: string; onKeep: () => void; onDiscard: () => void;
}) {
  const t = useTranslations("lens");
  return (
    <View testID="rejected-queued-write" style={s.rejected}>
      <Text style={s.rejectedTitle}>{failureMessage ?? t("queuedRejected.title", { learner: learnerName })}</Text>
      {!failureMessage ? <Text style={s.rejectedBody}>{t("queuedRejected.body", { learner: learnerName })}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Pressable onPress={onKeep} accessibilityRole="button" style={s.keepBtn}><Text style={s.keepText}>{t("queuedRejected.keep")}</Text></Pressable>
        <Pressable onPress={onDiscard} accessibilityRole="button" style={s.discardBtn}><Text style={s.discardText}>{t("queuedRejected.discard")}</Text></Pressable>
      </View>
    </View>
  );
}

/**
 * 401 access_revoked: purge learner-scoped caches (AsyncStorage learner keys)
 * and render the ended gate — nothing learner-scoped may stay on device.
 */
export function AccessEndedGate({ learnerId, learnerName, endedAt }: { learnerId: string; learnerName: string; endedAt: string | null }) {
  const t = useTranslations("lens");
  const { locale } = useLocale();
  // endedGrants deliberately carries no profile data — render name-less
  // variants rather than an empty possessive, and format the date for the
  // locale rather than leaking the raw ISO timestamp.
  const dateLabel = endedAt ? formatDateTime(endedAt, locale) : "—";
  const named = learnerName.trim().length > 0;
  const title = named ? t("accessEnded.title", { learner: learnerName, date: dateLabel }) : t("accessEnded.titleNoName", { date: dateLabel });
  const body = named ? t("accessEnded.body", { learner: learnerName, date: dateLabel }) : t("accessEnded.bodyNoName", { date: dateLabel });
  React.useEffect(() => {
    void (async () => {
      try {
        const keys = await AsyncStorage.getAllKeys();
        const doomed = keys.filter((k) => k.includes(learnerId));
        if (doomed.length) await AsyncStorage.multiRemove(doomed);
      } catch {
        // storage unavailable — nothing to purge.
      }
    })();
  }, [learnerId]);
  return (
    <View testID="access-ended-gate" style={s.gate}>
      <Text style={s.gateTitle}>{title}</Text>
      <Text style={s.gateBody}>{body}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: { alignSelf: "flex-start", backgroundColor: C.primaryWash, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6 },
  badgeText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.ink },
  badgeSub: { fontFamily: FONT.body, fontSize: 10, color: C.muted },
  list: { gap: 4 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  rowLabel: { fontFamily: FONT.body, fontSize: 13, color: C.ink },
  rowCap: { fontFamily: FONT.bodyBold, fontSize: 11, color: C.muted },
  hidden: { fontFamily: FONT.body, fontSize: 11, color: C.muted, fontStyle: "italic", marginTop: 4 },
  rejected: { backgroundColor: C.warnWashAmber, borderRadius: RADIUS.md, padding: 12, marginTop: 8 },
  rejectedTitle: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.ink },
  rejectedBody: { fontFamily: FONT.body, fontSize: 12, color: C.ink, marginTop: 2 },
  keepBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8 },
  keepText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.white },
  discardBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 8 },
  discardText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.ink },
  gate: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  gateTitle: { fontFamily: FONT.bodyBold, fontSize: 17, color: C.ink, textAlign: "center" },
  gateBody: { fontFamily: FONT.body, fontSize: 13, color: C.muted, textAlign: "center", marginTop: 8 },
});
