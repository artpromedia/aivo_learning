import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import {
  getAdaptiveDomain,
  listAdaptiveDomains,
  listObjectivePins,
  pinTeacherObjective,
  unpinTeacherObjective,
} from "@/lib/api/adaptive-learning";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Loading, ErrorState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";

/**
 * Admin 3 teacher objective pin (design handoff §16) — mobile twin of the
 * web ObjectivePinSection on /teacher/students/[id]/adaptive. The server
 * enforces the D04 projection (curriculum.pin === edit / district
 * authority) and audits the write; a district-managed lock is a
 * server-refused 403 surfaced to the teacher, never a hidden write.
 */

function DomainPinRow({ learnerId, tutorSlug, initialPinnedId, districtManaged, onChanged }: {
  learnerId: string;
  tutorSlug: string;
  initialPinnedId: string | null;
  districtManaged: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations("adaptive.objectivePin");
  const d = useData(() => getAdaptiveDomain(learnerId, tutorSlug), [learnerId, tutorSlug], null);
  const [pinnedId, setPinnedId] = React.useState<string | null>(initialPinnedId);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const detail = d.data;
  const objectiveId = detail?.target?.boundSkill?.standardCode ?? detail?.target?.objectiveText ?? null;
  const domainLabel = detail?.subject ?? tutorSlug;

  const pin = () => {
    if (!objectiveId) return;
    setBusy(true);
    setErr(null);
    void pinTeacherObjective(learnerId, tutorSlug, {
      objectiveId,
      objectiveSnapshot: detail?.target ? { objectiveText: detail.target.objectiveText, targetGrade: detail.target.targetGrade } : null,
      districtManaged,
    }).then((res) => {
      setBusy(false);
      if (res.status === "success" && res.data) { setPinnedId(objectiveId); onChanged(); }
      else setErr(res.error?.code === "district_managed_lock" ? t("districtLock") : t("pinFailed"));
    });
  };
  const unpin = () => {
    setBusy(true);
    setErr(null);
    void unpinTeacherObjective(learnerId, tutorSlug).then((res) => {
      setBusy(false);
      if (res.status === "success") { setPinnedId(null); onChanged(); }
      else setErr(t("pinFailed"));
    });
  };

  const pinned = pinnedId !== null;
  return (
    <View testID={`objective-pin-${tutorSlug}`} style={s.row}>
      <View style={s.rowBody}>
        <Text style={s.domain}>{domainLabel}</Text>
        <Text style={s.objective} numberOfLines={2}>
          {pinned ? t("pinned", { objective: pinnedId }) : (objectiveId ? t("unpinned", { objective: objectiveId }) : t("noObjective"))}
        </Text>
        {districtManaged ? <Text style={s.lock}>{t("districtLock")}</Text> : null}
        {err ? <Text style={s.err} accessibilityLiveRegion="polite">{err}</Text> : null}
      </View>
      {districtManaged ? null : objectiveId ? (
        <Pressable
          testID={`objective-pin-toggle-${tutorSlug}`}
          disabled={busy}
          onPress={pinned ? unpin : pin}
          accessibilityRole="button"
          style={[s.btn, busy && s.dim]}
        >
          <Text style={s.btnText}>{pinned ? t("unpin") : t("pin")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ObjectivePinSection({ learnerId }: { learnerId: string }) {
  const t = useTranslations("adaptive.objectivePin");
  const domains = useData(() => listAdaptiveDomains(learnerId), [learnerId], null);
  const pins = useData(() => listObjectivePins(learnerId), [learnerId], null);
  const byTutor = new Map((pins.data?.pins ?? []).map((p) => [p.tutorSlug, p.objectiveId]));
  const slugs = (domains.data?.domains ?? []).map((d) => d.tutorSlug);
  const districtManaged = (domains.data?.domains ?? []).some(
    (d) => (d as { authority?: string | null }).authority === "district",
  );

  if (domains.status === "loading" || pins.status === "loading") return <Loading />;
  if (domains.status === "error") return <ErrorState onRetry={domains.reload} />;
  if (pins.status === "error") return <ErrorState onRetry={pins.reload} />;
  if (slugs.length === 0) return null;

  return (
    <Card testID="objective-pin-section" style={s.card}>
      <Text style={s.heading} accessibilityRole="header">{t("heading")}</Text>
      {slugs.map((slug) => (
        <DomainPinRow
          key={slug}
          learnerId={learnerId}
          tutorSlug={slug}
          initialPinnedId={byTutor.get(slug) ?? null}
          districtManaged={districtManaged}
          onChanged={pins.reload}
        />
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { marginTop: 12 },
  heading: { fontFamily: FONT.adultBold, fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  rowBody: { flex: 1, minWidth: 0 },
  domain: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink },
  objective: { fontFamily: FONT.adultMd, fontSize: 11.5, color: C.muted, marginTop: 2 },
  lock: { fontFamily: FONT.adultMd, fontSize: 11, color: C.warnInk, marginTop: 2 },
  err: { fontFamily: FONT.adultMd, fontSize: 11, color: C.dangerInkDeep, marginTop: 2 },
  btn: { marginLeft: 10, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 6, minHeight: TARGET.min, justifyContent: "center" },
  btnText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.primary },
  dim: { opacity: 0.5 },
});
