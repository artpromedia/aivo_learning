import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
import { Card, Tag, GradientButton, OutlineButton } from "@mobile/components/ui";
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
    <Card style={{ marginBottom: 14 }}>
      <View style={s.headRow}>
        <Text style={s.cardHead}>{t("observeTitle")}</Text>
        <Tag label={t("badge")} />
      </View>
      <Text style={s.body}>{t("observeBody")}</Text>
      <View style={s.rowWrap}>
        {TAG_KEYS.map((key) => (
          <Pressable key={key} accessibilityRole="button" onPress={() => toggleTag(key)} style={[s.chip, tags.includes(key) ? s.chipOn : null]}>
            <Text style={[s.chipText, tags.includes(key) ? s.chipTextOn : null]}>{t(`tags.${key}` as never)}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        editable={!busy}
        placeholder={t("observeBody")}
        placeholderTextColor={C.muted}
        accessibilityLabel={t("observeTitle")}
        style={s.input}
      />
      <GradientButton
        label={note?.kind === "error" ? t("observeRetry") : t("observeSend")}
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
          <OutlineButton label={t("ackButton")} onPress={acknowledge} />
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 },
  cardHead: { fontFamily: FONT.heading, fontSize: 15, fontWeight: "700", color: C.slateInk },
  body: { fontSize: 13.5, lineHeight: 20, color: C.slateInk2, marginBottom: 8 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.border, minHeight: 44, justifyContent: "center" },
  chipOn: { backgroundColor: C.primaryWash, borderColor: C.primary },
  chipText: { fontSize: 13, fontWeight: "700", color: C.slateInk2 },
  chipTextOn: { color: C.primaryDeep },
  input: { minHeight: 72, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, marginBottom: 8, color: C.slateInk, fontSize: 14, textAlignVertical: "top" },
  note: { marginTop: 8, fontSize: 12.5, fontWeight: "700", color: C.teal },
  noteErr: { color: C.dangerInkRoseDeep },
  ackBlock: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.border },
});
