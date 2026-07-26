/**
 * AccessHub — mobile parity surface for the web `/caregiver/access` and
 * `/therapist/access` pages. Lists pending invitations and active grants
 * with accept/decline/decline buttons. Wired to the real family-svc
 * access-grants API; no fixture fallback.
 */
import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, Alert, TextInput } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import {
  listMyInvitations,
  acceptInvitation,
  declineInvitation,
  type AccessInvitationSummary,
  getEffectivePermissions,
  listAccessibleLearners,
} from "@mobile/access";
import type { AccessGrantSummary } from "@mobile/access";
import { useLearnerNames } from "@mobile/useLearnerNames";

export function AccessHub() {
  const t = useTranslations("mobile.pages.accessHub");
  const [invitations, setInvitations] = React.useState<AccessInvitationSummary[]>([]);
  const [grants, setGrants] = React.useState<AccessGrantSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [tokenDraft, setTokenDraft] = React.useState<Record<string, string>>({});

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      const [inv, learners] = await Promise.all([listMyInvitations(), listAccessibleLearners()]);
      setInvitations(inv.invitations);
      const grantSets = await Promise.all(
        learners.learners.map((l) => getEffectivePermissions(l.learnerId)),
      );
      setGrants(grantSets.flatMap((g) => g.grants));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  // Grants and invitations carry ids; people have names. Resolve them.
  const nameFor = useLearnerNames([
    ...invitations.map((i) => i.learnerId),
    ...grants.map((g) => g.learnerId),
  ]);

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Text style={s.h1}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      <Text style={s.section}>{t("pendingSection")}</Text>
      {loading ? (
        <Text style={s.muted}>{t("loading")}</Text>
      ) : invitations.length === 0 ? (
        <Text style={s.muted}>{t("none")}</Text>
      ) : (
        invitations.map((inv) => (
          <View key={inv.id} style={s.card}>
            <Text style={s.cardTitle}>{inv.relationship.replace(/_/g, " ")}</Text>
            <Text style={s.cardMeta}>
              {t("invMeta", { learner: nameFor(inv.learnerId) ?? t("nameUnavailable"), date: inv.expiresAt?.slice(0, 10) ?? "—" })}
            </Text>
            <TextInput
              placeholder={t("tokenPlaceholder")}
              value={tokenDraft[inv.id] ?? ""}
              onChangeText={(t) => setTokenDraft((d) => ({ ...d, [inv.id]: t }))}
              style={s.input}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={s.row}>
              <Pressable
                disabled={busy === inv.id || !tokenDraft[inv.id]}
                style={[s.primary, !tokenDraft[inv.id] && s.disabled]}
                onPress={async () => {
                  setBusy(inv.id);
                  try {
                    await acceptInvitation(inv.id, tokenDraft[inv.id]);
                    await reload();
                  } catch (err) {
                    Alert.alert(t("couldNotAccept"), (err as Error).message);
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                <Text style={s.primaryText}>{t("accept")}</Text>
              </Pressable>
              <Pressable
                disabled={busy === inv.id}
                style={s.secondary}
                onPress={async () => {
                  setBusy(inv.id);
                  try {
                    await declineInvitation(inv.id);
                    await reload();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                <Text style={s.secondaryText}>{t("decline")}</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}

      <Text style={s.section}>{t("activeSection")}</Text>
      {grants.length === 0 ? (
        <Text style={s.muted}>{t("noGrants")}</Text>
      ) : (
        grants.map((g) => (
          <View key={g.id} style={s.card}>
            <Text style={s.cardTitle}>{g.relationship.replace(/_/g, " ")}</Text>
            <Text style={s.cardMeta}>
              {t("grantMeta", { learner: nameFor(g.learnerId) ?? t("nameUnavailable"), status: g.status })}
            </Text>
            {g.permissions.slice(0, 6).map((p) => (
              <Text key={p} style={s.perm}>
                · {p}
              </Text>
            ))}
            {g.permissions.length > 6 && (
              <Text style={s.perm}>{t("morePerms", { count: g.permissions.length - 6 })}</Text>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 20, gap: 12 },
  h1: { fontFamily: FONT.heading, fontSize: 22, color: C.slateInk, fontWeight: "700" },
  sub: { color: C.slateMuted, marginTop: 2, marginBottom: 8 },
  section: { color: C.slateMuted, fontSize: 11, fontWeight: "800", letterSpacing: 0.8, marginTop: 12 },
  muted: { color: C.slateMuted, fontSize: 13 },
  card: { backgroundColor: "#fff", padding: 14, borderRadius: RADIUS.card, ...shadow(2) },
  cardTitle: { fontWeight: "700", color: C.slateInk, fontSize: 14, textTransform: "capitalize" },
  cardMeta: { color: C.slateMuted, fontSize: 12, marginTop: 2 },
  input: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.slateLine,
    color: C.slateInk,
    fontSize: 14,
  },
  row: { flexDirection: "row", gap: 8, marginTop: 10 },
  primary: { backgroundColor: C.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  primaryText: { color: "#fff", fontWeight: "800" },
  disabled: { opacity: 0.5 },
  secondary: { borderWidth: 1, borderColor: C.slateLine, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  secondaryText: { color: C.slateInk, fontWeight: "800" },
  perm: { color: C.slateMuted, fontSize: 12, marginTop: 2 },
});
