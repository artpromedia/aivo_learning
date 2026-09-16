import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Conversation, Message } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { DataState } from "@mobile/components/StateKit";
import { Avatar } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/**
 * Shared messages for every adult role — listConversations is user-scoped, so the same screen
 * serves parent / teacher / caregiver / therapist. Thread → listMessages + sendMessage (compose).
 */
export function Messages() {
  const t = useTranslations("mobile.pages.messages");
  const { role } = useApp();
  const threads = useData<Conversation[]>(() => api.listConversations(), [], []);
  const [open, setOpen] = React.useState<{ id: string; name: string } | null>(null);

  if (open) return <Thread cid={open.id} name={open.name} onBack={() => setOpen(null)} />;

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {role === "parent" ? <HighlightsCard /> : null}
      <DataState<Conversation[]> r={threads} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((c) => (
              <Pressable key={c.id} onPress={() => setOpen({ id: c.id, name: c.name })} accessibilityRole="button">
                <View style={s.threadRow}>
                  <Avatar text={c.initials} bg={c.avatarColor} size={44} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.threadName} numberOfLines={1}>{c.name}</Text>
                    <Text style={s.preview} numberOfLines={1}>{c.preview}</Text>
                  </View>
                  {c.unread > 0 ? <View style={s.badge}><Text style={s.badgeText}>{c.unread}</Text></View> : null}
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

/**
 * Parent-only summary panel — copy mirrors parent.messages.highlights.* in
 * apps/web/messages/en.json so the parity audit recognizes the heading.
 */
function HighlightsCard() {
  const t = useTranslations("mobile.pages.messages");
  const rows: { label: string; val: string; valColor: string; iconName: string; iconColor: string }[] = [
    { label: t("hlReading"), val: "↑ 18%", valColor: C.teal, iconName: "check", iconColor: C.teal },
    { label: t("hlTimeOnTask"), val: "↑ 15 min", valColor: C.teal, iconName: "check", iconColor: C.teal },
    { label: t("hlSightWords"), val: t("hlGreatJob"), valColor: C.warnInkStrong, iconName: "rewards", iconColor: C.warnInkStrong },
  ];
  return (
    <View style={s.highlights}>
      <Text style={s.highlightsTitle}>{t("highlightsTitle")}</Text>
      <View style={{ gap: 6 }}>
        {rows.map((r) => (
          <View key={r.label} style={s.highlightsRow}>
            <Icon name={r.iconName} size={14} color={r.iconColor} strokeWidth={2.4} />
            <Text style={s.highlightsLabel}>{r.label}</Text>
            <Text style={[s.highlightsVal, { color: r.valColor }]}>{r.val}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Thread({ cid, name, onBack }: { cid: string; name: string; onBack: () => void }) {
  const t = useTranslations("mobile.pages.messages");
  const errorText = useErrorText();
  const r = useData<Message[]>(() => api.listMessages(cid), [cid], []);
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [sent, setSent] = React.useState<Message[]>([]); // appended after a successful send
  const [sendErr, setSendErr] = React.useState<string | null>(null);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendErr(null);
    const res = await api.sendMessage(cid, body);
    setSending(false);
    if (res.status === "success" && res.data) {
      const msg = res.data;
      setSent((e) => [...e, msg]);
      setDraft("");
    } else {
      // Keep the draft so nothing typed is lost, and say why it didn't send.
      setSendErr(res.status === "error" ? (errorText(res.error, t("sendFailed"))) : t("sendFailed"));
    }
  };

  return (
    <View>
      <Pressable onPress={onBack} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("title")}</Text>
      </Pressable>
      <Text style={s.title} numberOfLines={1}>{name}</Text>
      <DataState<Message[]> r={r} isEmpty={() => false}>
        {(msgs) => (
          <View style={{ gap: 8, marginTop: 10 }}>
            {[...msgs, ...sent].map((m) => (
              <View key={m.id} style={[s.bubble, m.mine ? s.mine : s.theirs]}>
                <Text style={[s.bubbleText, m.mine && { color: "#fff" }]}>{m.body}</Text>
              </View>
            ))}
          </View>
        )}
      </DataState>
      {sendErr ? (
        <View style={s.sendErr} accessibilityLiveRegion="polite"><Text style={s.sendErrText}>{sendErr}</Text></View>
      ) : null}
      <View style={s.composer}>
        <TextInput value={draft} onChangeText={setDraft} editable={!sending} placeholder={t("composerPlaceholder")} placeholderTextColor={C.muted} style={s.input} multiline />
        <Pressable onPress={send} disabled={sending || !draft.trim()} style={[s.sendBtn, (sending || !draft.trim()) && { opacity: 0.5 }]} accessibilityRole="button">
          <Text style={s.sendText}>{sending ? "…" : t("send")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  threadRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 12 },
  threadName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  preview: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  badgeText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  bubble: { maxWidth: "84%", borderRadius: RADIUS.lg, paddingHorizontal: 13, paddingVertical: 9 },
  mine: { alignSelf: "flex-end", backgroundColor: C.primary, borderBottomRightRadius: 4 },
  theirs: { alignSelf: "flex-start", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, color: C.ink, lineHeight: 19 },
  sendErr: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorder, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, marginTop: 12 },
  sendErrText: { color: C.dangerInkDeep, fontWeight: "700", fontSize: 12.5 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 14 },
  input: { flex: 1, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 14.5, color: C.ink, maxHeight: 120 },
  sendBtn: { backgroundColor: C.primary, borderRadius: RADIUS.lg, paddingHorizontal: 18, height: 44, alignItems: "center", justifyContent: "center" },
  sendText: { color: "#fff", fontWeight: "800", fontSize: 14.5 },
  highlights: { borderWidth: 1, borderColor: C.successBorderStrong, backgroundColor: C.tealWash, borderRadius: RADIUS.lg, padding: 13, marginBottom: 12 },
  highlightsTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 13, color: C.teal, marginBottom: 8 },
  highlightsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  highlightsLabel: { flex: 1, fontSize: 13, color: C.ink, fontWeight: "600" },
  highlightsVal: { fontWeight: "800", fontSize: 13 },
});
