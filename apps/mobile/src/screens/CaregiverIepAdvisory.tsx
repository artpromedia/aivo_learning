import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
import { MobileButton, MobileCard, MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { StatusBadge, isPermissionError } from "@mobile/components/mobile-staff-caregiver";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";

/**
 * Caregiver IEP advisory block (ADR 0010 / AivoIEPMobile caregiver phone).
 * Observation composer (server-confirmed append, draft preserved on failure)
 * + an acknowledge card that is explicitly NOT approval or consent. No
 * approve / consent / sign control exists in this component — caregivers are
 * advisory by policy, and absent controls are the enforcement surface.
 */

type TeamState = { currentVersionId: string; lifecycleState: string } | null;

const TAG_KEYS = ["routine", "homework", "mood", "sleep", "win"] as const;

export function CaregiverIepAdvisory({ learnerId }: { learnerId: string }) {
  const t = useTranslations("iep.caregiverAdvisory");
  const errorText = useErrorText();
  const teamR = useData<TeamState>(
    () => (learnerId ? (api.getIepTeam(learnerId) as unknown as Promise<Result<TeamState>>) : present<TeamState>(null)),
    [learnerId],
    null,
  );
  const [tags, setTags] = React.useState<string[]>([]);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [acked, setAcked] = React.useState(false);

  const toggleTag = (key: string) =>
    setTags((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));

  const share = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const body = tags.length > 0 ? `[${tags.join(", ")}] ${text.trim()}` : text.trim();
    const res = await api.createObservation({ learnerId, notes: body, category: tags[0] });
    setBusy(false);
    if (res.status === "success") {
      setText("");
      setTags([]);
      setNote({ kind: "ok", text: t("observeSent") });
    } else {
      // Draft preserved; the CTA flips to retry with the server error inline.
      setNote({ kind: "error", text: errorText(res.error, t("observeRetry")) });
    }
  };

  const acknowledge = async () => {
    const versionId = teamR.status === "success" ? teamR.data?.currentVersionId : "";
    if (!versionId || busy) return;
    setBusy(true);
    const res = await api.recordIepDecision(learnerId, { versionId, authority: "acknowledgement", decision: "acknowledged" });
    setBusy(false);
    if (res.status === "success") {
      setAcked(true);
      setNote({ kind: "ok", text: t("ackDone") });
    } else setNote({ kind: "error", text: errorText(res.error, t("ackTitle")) });
  };

  const hasVersion = teamR.status === "success" && !!teamR.data?.currentVersionId;

  return (
    <MobileCard style={{ marginBottom: SPACE.md }}>
      <View style={s.headRow}>
        <Text style={s.cardHead}>{t("observeTitle")}</Text>
        <StatusBadge label={t("badge")} tone="info" />
      </View>
      <Text style={s.body}>{t("observeBody")}</Text>
      {teamR.status === "loading" ? <MobileState kind="loading" /> : null}
      {teamR.status === "error" ? <MobileState kind={isPermissionError(teamR.error?.code) ? "permission" : "unavailable"} onRetry={teamR.reload} /> : null}
      <View style={s.rowWrap}>
        {TAG_KEYS.map((key) => (
          <Pressable key={key} accessibilityRole="button" onPress={() => toggleTag(key)} style={[s.chip, tags.includes(key) ? s.chipOn : null]}>
            <Text style={[s.chipText, tags.includes(key) ? s.chipTextOn : null]}>{t(`tags.${key}` as never)}</Text>
          </Pressable>
        ))}
      </View>
      <MobileField
        label={t("observeTitle")}
        value={text}
        onChangeText={setText}
        multiline
        editable={!busy}
        placeholder={t("observeBody")}
      />
      <MobileButton
        label={note?.kind === "error" ? t("observeRetry") : t("observeSend")}
        disabled={!text.trim() || busy}
        loading={busy}
        onPress={() => { if (text.trim() && !busy) void share(); }}
      />
      {note ? (
        <Text style={[s.note, note.kind === "error" ? s.noteErr : null]} accessibilityLiveRegion="polite">
          {note.text}
        </Text>
      ) : null}

      {hasVersion && !acked ? (
        <View style={s.ackBlock}>
          <Text style={s.cardHead}>{t("ackTitle")}</Text>
          <Text style={s.body}>{t("ackBody")}</Text>
          <MobileButton label={t("ackButton")} variant="outline" onPress={acknowledge} loading={busy} />
        </View>
      ) : null}
    </MobileCard>
  );
}

const s = StyleSheet.create({
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.xs, marginBottom: SPACE.xs },
  cardHead: { fontFamily: FONT.heading, fontSize: 18, fontWeight: "700", color: C.slateInk },
  body: { fontSize: 16, lineHeight: 20, color: C.slateInk2, marginBottom: SPACE.sm },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs, marginBottom: SPACE.sm },
  chip: { paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, borderRadius: RADIUS.action, borderWidth: 1, borderColor: C.border, minHeight: TARGET.min, justifyContent: "center" },
  chipOn: { backgroundColor: C.primaryWash, borderColor: C.primary },
  chipText: { fontSize: 14, fontWeight: "700", color: C.slateInk2 },
  chipTextOn: { color: C.primaryDeep },
  note: { marginTop: SPACE.sm, fontSize: 12, fontWeight: "700", color: C.teal },
  noteErr: { color: C.dangerInkRoseDeep },
  ackBlock: { marginTop: SPACE.md, paddingTop: SPACE.sm, borderTopWidth: 1, borderTopColor: C.border },
});
