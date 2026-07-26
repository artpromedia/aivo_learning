import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeamMember, TeamEntitlements, CollaborationSeatRole, Learner } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Avatar, Tag, Card, GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

const ROLES: { id: TeamMember["teamRole"]; label: string; sub: string; icon: string }[] = [
  { id: "teacher", label: "Teacher", sub: "Classroom + assignments", icon: "students" },
  { id: "caregiver", label: "Caregiver", sub: "Family member or aide", icon: "shield" },
  { id: "therapist", label: "Therapist", sub: "Speech, OT, counseling", icon: "notes" },
];
const tones: Record<string, "ok" | "warn" | "info"> = { contributed: "ok", accepted: "info", invited: "warn", expired: "warn", revoked: "info", declined: "warn" };
const statusLine: Record<string, string> = { contributed: "Shared input", accepted: "Joined", invited: "Invitation sent · waiting to join", expired: "Invitation expired · resend to try again", revoked: "Access removed", declined: "Invitation declined" };
const ACTIVE_STATUS = ["invited", "accepted", "contributed"];

/** Care-team hub: invite teammates + manage the team. Wired to @/lib/api (TeamHub.dc.html). */
export function CareTeam({ tablet }: { tablet?: boolean }) {
  const { detail, activeLearnerId, setScreen } = useApp();
  const tc = useTranslations("common");
  // Learner in context, else the guardian's ACTIVE learner.
  //
  // The nav registry lists Care team as a learner-scoped parent destination, so
  // it is reachable straight from the More menu with no `detail` set — and this
  // read `detail?.id ?? ""`, which meant the menu entry always landed on
  // "pick a learner first" even for a parent with one child. The active-learner
  // selection is the app-wide answer to "which learner", so it is the fallback.
  // Still no fallback IDENTITY: with neither, the guard below asks rather than
  // loading someone's team, and every read is re-authorized server-side.
  const id = detail?.id ?? activeLearnerId ?? "";
  // Web parity (team view): resolve the learner record so the header uses the
  // canonical first name rather than only the nav-passed detail title.
  const learner = useData<Learner | undefined>(() => (id ? api.getLearner(id) : Promise.resolve({ status: "success" as const, data: undefined })), [id], undefined);
  const name = learner.data?.firstName ?? detail?.title?.split(" ")[0] ?? tc("aLearner");
  const [role, setRole] = React.useState<TeamMember["teamRole"]>("teacher");
  const [email, setEmail] = React.useState("");
  const r = useData<TeamMember[]>(() => api.listTeamMembers(id), [id], []);
  // Canonical, server-authoritative per-role seat snapshot (parity with web).
  const ent = useData<TeamEntitlements | null>(() => api.getTeamEntitlements(id), [id], null);
  const seat = ent.data?.roles?.[role as CollaborationSeatRole] ?? null;
  const seatBlocked = ent.status === "success" && seat ? !seat.allowed : false;
  const SEAT_ROLES: CollaborationSeatRole[] = ["parent", "caregiver", "therapist", "teacher"];
  const occupied = (rs: { activeCount: number; pendingReservedCount: number; suspendedCount: number }) =>
    rs.activeCount + rs.pendingReservedCount + rs.suspendedCount;

  // Optimistic local overlays on top of the fetched roster.
  const [reminded, setReminded] = React.useState<Set<string>>(new Set());
  const [removed, setRemoved] = React.useState<Set<string>>(new Set());
  const [banner, setBanner] = React.useState<string | null>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = (text: string) => {
    setBanner(text);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2400);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const send = async () => {
    const to = email.trim();
    if (!to) return;
    const res = await api.sendInvite({ learnerId: id, role, inviteeEmail: to });
    if (res.status === "error") { flash(`Couldn't send the invite — try again.`); return; }
    flash(`Sent a ${role} invite to ${to}.`);
    setEmail("");
    r.reload(); // show the new "invited" member
    ent.reload(); // refresh server-authoritative seat usage
  };
  const remind = async (m: TeamMember) => {
    setReminded((s) => new Set(s).add(m.id)); // optimistic
    const res = await api.remindTeamMember(id, m.teamRole, m.id);
    if (res.status === "error") {
      setReminded((s) => { const n = new Set(s); n.delete(m.id); return n; });
      flash(`Couldn't remind ${m.name}.`);
    } else flash(`We nudged ${m.name}.`);
  };
  const remove = async (m: TeamMember) => {
    const res = await api.revokeTeamMember(id, m.teamRole, m.id);
    if (res.status === "error") { flash(`Couldn't remove ${m.name}.`); return; }
    setRemoved((s) => new Set(s).add(m.id));
    flash(`Removed ${m.name} from the team.`);
  };

  // Honest guard: reached without a learner in context (e.g. a bare "team"
  // deep link) — ask for a selection rather than showing anyone's data.
  if (!id) {
    return (
      <View>
        <Text style={{ fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink }}>Pick a learner first</Text>
        <Text style={{ marginTop: 6, color: C.muted, fontFamily: FONT.body }}>Open a learner from your home screen to manage their care team.</Text>
        <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={{ marginTop: 14, alignSelf: "flex-start", borderRadius: 12, backgroundColor: C.primary, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>Back to home</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <Pressable onPress={() => setScreen("learner-detail")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>Back to {name}</Text>
      </Pressable>

      <View style={s.head}>
        <View style={s.headIcon}><Icon name="learners" size={20} color={C.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{name}'s care team</Text>
          <Text style={s.sub}>Invite the people who support {name}. Everyone sees only what you allow.</Text>
        </View>
      </View>

      {banner ? (
        <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View>
      ) : null}

      {(() => {
        const inviteCard = (
          <Card>
            <Text style={s.cardHead}>Invite a teammate</Text>
            <Text style={s.cardSub}>Pick a role, add their email, and we'll send a warm invitation.</Text>

            {/* Per-role seat usage (server-authoritative; parity with web). */}
            {ent.status === "success" && ent.data ? (
              <View style={s.seatStrip}>
                {SEAT_ROLES.map((rk) => {
                  const rs = ent.data!.roles?.[rk];
                  if (!rs) return null;
                  const full = rs.limit != null && (rs.availableCount ?? 0) <= 0;
                  const label = rs.limit == null ? `${occupied(rs)}` : `${occupied(rs)}/${rs.limit}`;
                  return (
                    <View key={rk} style={[s.seatPill, full && s.seatPillFull]}>
                      <Text style={[s.seatRole, full && { color: "#B45309" }]}>{rk}</Text>
                      <Text style={[s.seatCount, full && { color: "#B45309" }]}>{label}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <Text style={s.label}>Their role</Text>
            <View style={{ gap: 9 }}>
              {ROLES.map((rr) => (
                <Pressable key={rr.id} onPress={() => setRole(rr.id)} style={[s.role, role === rr.id && s.roleActive]}>
                  <View style={[s.roleIcon, role === rr.id && { backgroundColor: C.primaryWash }]}>
                    <Icon name={rr.icon} size={17} color={role === rr.id ? C.primary : C.muted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.roleLabel}>{rr.label}</Text>
                    <Text style={s.roleSub}>{rr.sub}</Text>
                  </View>
                  {role === rr.id ? <Icon name="check" size={16} color={C.primary} strokeWidth={2.6} /> : null}
                </Pressable>
              ))}
            </View>
            <Text style={s.label}>Email address</Text>
            <TextInput value={email} onChangeText={setEmail} placeholder="teammate@email.com" placeholderTextColor={C.slateMutedLight}
              autoCapitalize="none" keyboardType="email-address" style={s.input} />
            {seatBlocked ? (
              <View style={s.seatBlocked} accessibilityLiveRegion="polite">
                <Text style={s.seatBlockedText}>
                  {ent.data?.sponsorshipType === "enterprise"
                    ? `No ${role} seats left on this learner's contract — contact your organization admin.`
                    : seat?.recommendedPlanId
                      ? `All ${role} seats are in use. Upgrade to ${seat.recommendedPlanId} to add another, or replace someone.`
                      : `All ${role} seats are in use. Remove or pause an existing ${role} to invite someone new.`}
                </Text>
              </View>
            ) : (
              <View style={{ marginTop: 12 }}><GradientButton label="Send invite" icon="messages" onPress={send} /></View>
            )}
          </Card>
        );
        const teamSection = (
          <View>
            <View style={[s.onTeamHead, tablet && { marginTop: 0 }]}>
              <Text style={s.cardHead}>On the team</Text>
              <DataState<TeamMember[]> r={r}>{(team) => <Text style={s.count}>{team.filter((m) => !removed.has(m.id)).length} people</Text>}</DataState>
            </View>
            <DataState<TeamMember[]> r={r} isEmpty={(d) => d.filter((m) => !removed.has(m.id)).length === 0}>
              {(team) => (
                <View style={{ gap: 12 }}>
                  {team.filter((m) => !removed.has(m.id)).map((m) => (
                    <Card key={m.id}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                        <Avatar text={m.name.split(" ").map((w) => w[0]).slice(0, 2).join("")} size={42} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={{ flexDirection: "row", gap: 6, marginBottom: 2 }}>
                            <Tag label={m.teamRole} tone="info" />
                            <Tag label={m.status} tone={tones[m.status] ?? "info"} />
                          </View>
                          <Text style={s.memberName} numberOfLines={1}>{m.name}</Text>
                          <Text style={s.memberEmail} numberOfLines={1}>{m.email}</Text>
                        </View>
                      </View>
                      <Text style={s.statusLine}>{statusLine[m.status] ?? m.status}</Text>
                      <View style={s.actions}>
                        {m.status === "invited" || m.status === "expired" ? (
                          reminded.has(m.id) ? (
                            <View style={[s.remind, s.remindDone]} accessibilityRole="text">
                              <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} /><Text style={[s.remindText, { color: C.teal }]}>Reminded</Text>
                            </View>
                          ) : (
                            <Pressable onPress={() => remind(m)} accessibilityRole="button" accessibilityLabel={`Remind ${m.name}`} style={s.remind}>
                              <Icon name="mail" size={13} color={C.ink2} /><Text style={s.remindText}>Remind</Text>
                            </Pressable>
                          )
                        ) : null}
                        {ACTIVE_STATUS.includes(m.status) ? (
                          <Pressable onPress={() => remove(m)} accessibilityRole="button" accessibilityLabel={`Remove ${m.name}`}>
                            <Text style={s.remove}>Remove</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </DataState>
          </View>
        );
        if (tablet) {
          return (
            <View style={{ flexDirection: "row", gap: 18, alignItems: "flex-start" }}>
              <View style={{ flex: 1, minWidth: 0 }}>{inviteCard}</View>
              <View style={{ flex: 1, minWidth: 0 }}>{teamSection}</View>
            </View>
          );
        }
        return <>{inviteCard}{teamSection}</>;
      })()}
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  head: { flexDirection: "row", gap: 12, marginBottom: 16 },
  headIcon: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 3, lineHeight: 19, fontFamily: FONT.body },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 17, color: C.ink },
  cardSub: { fontSize: 13, color: C.muted, marginTop: 3, marginBottom: 6, fontFamily: FONT.body },
  seatStrip: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4, marginBottom: 4 },
  seatPill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 6 },
  seatPillFull: { borderColor: "#FCD9A8", backgroundColor: "#FFF7ED" },
  seatRole: { fontSize: 11.5, fontWeight: "800", color: C.muted, textTransform: "capitalize" },
  seatCount: { fontSize: 12, fontWeight: "800", color: C.ink },
  seatBlocked: { marginTop: 12, borderWidth: 1, borderColor: "#FCD9A8", backgroundColor: "#FFF7ED", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  seatBlockedText: { color: "#B45309", fontWeight: "700", fontSize: 13, lineHeight: 18 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginTop: 15, marginBottom: 9 },
  role: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 },
  roleActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  roleIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.slateBorderSoft, alignItems: "center", justifyContent: "center" },
  roleLabel: { fontWeight: "800", fontSize: 14.5, color: C.ink },
  roleSub: { fontSize: 12, color: C.muted },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  onTeamHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 12 },
  count: { fontSize: 13, color: C.muted, fontWeight: "700" },
  memberName: { fontWeight: "800", fontSize: 15, color: C.ink },
  memberEmail: { fontSize: 12.5, color: C.muted },
  statusLine: { fontSize: 12.5, color: C.muted, fontWeight: "600", marginTop: 10 },
  actions: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 10 },
  remind: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 7 },
  remindDone: { borderColor: "#C7F0DF", backgroundColor: "#ECFDF5" },
  remindText: { fontWeight: "800", fontSize: 13, color: C.ink2 },
  remove: { fontWeight: "800", fontSize: 13, color: "#DC2626" },
});
