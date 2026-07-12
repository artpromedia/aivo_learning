import * as React from "react";
import { View, Text, Pressable, TextInput, Switch, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { BillingState, Invoice, BillingPlan, TeamMember } from "@mobile/shared";
import type { AccountLinkProvider } from "@/lib/api";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card, GradientButton, Tag } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

type Prefs = {
  push?: { enabled?: boolean; sessionReminders?: boolean; progressUpdates?: boolean };
  email?: { enabled?: boolean; digest?: string; marketing?: boolean };
  [key: string]: unknown;
};

type AccountSession = { id: string; createdAt: string; expiresAt: string; current?: boolean };

const titleFor = (role: string) => role.charAt(0).toUpperCase() + role.slice(1).replace(/_/g, " ");
const displayName = (userId?: string) => (userId ? userId.replace(/[._-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : "AIVO user");
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "AU";
const fmtDate = (iso?: string) => (iso ? new Date(iso).toDateString() : "Unknown");

export function Settings({ tablet }: { tablet?: boolean }) {
  const { role, currentUser, setScreen } = useApp();
  // Identity is the authenticated user's real id (fail-closed) — never the role
  // string as a synthetic user id (RS-P1-04).
  const userId = useSessionUserId();
  const [profile, setProfile] = React.useState({ name: displayName(currentUser?.userId), email: "" });
  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const prefs = useData<Prefs>(() => api.getNotificationPreferences(userId), [userId], {});
  const sessions = useData<AccountSession[]>(() => api.listAccountSessions(), [], []);
  // Web parity (parent SettingsView SecurityTab): real linked-provider state
  // from identity-svc /api/auth/links. Read-only here — the link/unlink flow
  // needs the provider's OAuth SDK and lives on the web security surface.
  const accountLinks = useData<AccountLinkProvider[]>(() => api.listAccountLinks(), [], []);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Web parity (parent SettingsView): the parent settings surface also reads the
  // tenant billing state, invoices, plan catalog and the care-team roster to
  // render the Billing + Team tabs. Mirror those reads for the parent role and
  // surface a compact billing/team summary card.
  // No synthetic `"family"` tenant. Settings is shared with roles that may
  // legitimately have no tenant (e.g. a learner), so we read the real tenant or
  // null and gate the tenant-scoped billing/invoice reads on its presence —
  // failing to an honest empty summary rather than querying a fabricated tenant
  // (RS-P1-04).
  const tenantId = currentUser?.tenantId ?? null;
  const isParent = role === "parent";
  const canBilling = isParent && !!tenantId;
  const billing = useData<BillingState | undefined>(() => (canBilling ? api.getBilling(tenantId) : present<BillingState | undefined>(undefined)), [canBilling, tenantId], undefined as never);
  const invoices = useData<Invoice[]>(() => (canBilling ? api.listInvoices(tenantId) : present<Invoice[]>([])), [canBilling, tenantId], []);
  const plans = useData<BillingPlan[]>(() => (isParent ? api.listPlans() : present<BillingPlan[]>([])), [isParent], []);
  const teamMembers = useData<TeamMember[]>(() => (isParent && userId ? api.listTeamMembers(userId) : present<TeamMember[]>([])), [isParent, userId], []);

  const flash = (text: string) => {
    setBanner(text);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2600);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const saveProfile = async () => {
    if (saving) return;
    setSaving(true);
    const res = await api.updateProfile({ name: draft.name.trim(), email: draft.email.trim() });
    setSaving(false);
    if (res.status === "success") {
      setProfile({ name: draft.name.trim(), email: draft.email.trim() });
      flash("Profile saved.");
    } else {
      flash(res.error?.message ?? "Profile could not be saved.");
    }
  };

  const persistPush = async (patch: NonNullable<Prefs["push"]>) => {
    const next: Prefs = { ...(prefs.data ?? {}), push: { ...(prefs.data?.push ?? {}), ...patch } };
    const res = await api.updateNotificationPreferences(userId, next);
    if (res.status === "success") {
      prefs.reload();
      flash("Notification preference saved.");
    } else {
      flash(res.error?.message ?? "Notification preference could not be saved.");
    }
  };

  const signOutDevice = async (sessionId: string) => {
    const res = await api.signOutSession(sessionId);
    if (res.status === "success") {
      sessions.reload();
      flash("Device session signed out.");
    } else {
      flash(res.error?.message ?? "Device session could not be signed out.");
    }
  };

  const signOutOtherDevices = async () => {
    const res = await api.signOutAllSessions();
    if (res.status === "success") {
      sessions.reload();
      flash("Other sessions signed out.");
    } else {
      flash(res.error?.message ?? "Sessions could not be signed out.");
    }
  };

  const push = prefs.data?.push ?? {};

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{titleFor(role)} settings</Text>
      <Text style={s.sub}>Account details, preferences, security, and role access.</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}

      <View style={[tablet && s.twoCol]}>
        <View style={[tablet && { flex: 1.1, minWidth: 0 }]}>
          <Card>
            <View style={s.profileHead}>
              <View style={s.avatar}><Text style={s.avatarText}>{initials(profile.name)}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.cardTitle}>{profile.name}</Text>
                <Text style={s.cardSub}>{profile.email || "Email not configured"}</Text>
                <Tag label={role} tone="info" />
              </View>
            </View>
            <Text style={s.label}>Name</Text>
            <TextInput value={draft.name} onChangeText={setDraftName} style={s.input} placeholder="Full name" placeholderTextColor={C.slateMutedLight} />
            <Text style={[s.label, { marginTop: 12 }]}>Email</Text>
            <TextInput value={draft.email} onChangeText={setDraftEmail} style={s.input} placeholder="name@email.com" placeholderTextColor={C.slateMutedLight} autoCapitalize="none" keyboardType="email-address" />
            <View style={{ marginTop: 14 }}>
              <GradientButton label={saving ? "Saving..." : "Save profile"} onPress={saveProfile} />
            </View>
          </Card>

          <Card style={{ marginTop: 14 }}>
            <Text style={s.cardTitle}>Notifications</Text>
            <Text style={s.cardSub}>Saved through the comms preference service.</Text>
            <ToggleRow
              title="Progress updates"
              desc="Milestones, recommendations, and mastery changes."
              value={push.progressUpdates !== false}
              disabled={prefs.status === "loading"}
              onValueChange={(v) => void persistPush({ progressUpdates: v })}
            />
            <Divider />
            <ToggleRow
              title="Session reminders"
              desc="Upcoming lesson, meeting, and therapy reminders."
              value={push.sessionReminders !== false}
              disabled={prefs.status === "loading"}
              onValueChange={(v) => void persistPush({ sessionReminders: v })}
            />
          </Card>
        </View>

        <View style={[tablet && { flex: 1, minWidth: 0 }]}>
          <Card style={!tablet ? { marginTop: 14 } : undefined}>
            <Text style={s.cardTitle}>Security</Text>
            <Text style={s.cardSub}>Password and active sessions are backed by identity service.</Text>
            <Pressable onPress={() => setScreen("change-password")} accessibilityRole="button" style={s.linkRow}>
              <Icon name="lock" size={18} color={C.primary} />
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>Change password</Text>
                <Text style={s.rowSub}>Use your current password to set a new one.</Text>
              </View>
              <Icon name="chevron" size={15} color={C.slateMutedLight} />
            </Pressable>
            <DataState<AccountSession[]> r={sessions} isEmpty={(d) => !d || d.length === 0}>
              {(list) => (
                <View style={{ marginTop: 10 }}>
                  {list.map((session, index) => (
                    <View key={session.id} style={[s.sessionRow, index < list.length - 1 && s.divider]}>
                      <Icon name={session.current ? "home" : "sessions"} size={17} color={session.current ? C.teal : C.slateMuted} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.rowTitle}>{session.current ? "This device" : "Signed-in device"}</Text>
                        <Text style={s.rowSub}>Created {fmtDate(session.createdAt)} - expires {fmtDate(session.expiresAt)}</Text>
                      </View>
                      {!session.current ? (
                        <Pressable onPress={() => void signOutDevice(session.id)} accessibilityRole="button">
                          <Text style={s.dangerText}>Sign out</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </View>
              )}
            </DataState>
            <Pressable onPress={() => void signOutOtherDevices()} accessibilityRole="button" style={s.outline}>
              <Text style={s.outlineText}>Sign out other sessions</Text>
            </Pressable>
            {accountLinks.status === "success" && (accountLinks.data ?? []).length > 0 ? (
              <View style={{ marginTop: 12 }}>
                <Text style={s.rowTitle}>Connected accounts</Text>
                <Text style={s.rowSub}>Sign-in providers linked to this account. Link or unlink from the web security settings.</Text>
                {(accountLinks.data ?? []).map((link, index, list) => (
                  <View key={link.provider} style={[s.sessionRow, index < list.length - 1 && s.divider]}>
                    <Icon name="shield" size={17} color={link.linked ? C.teal : C.slateMuted} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.rowTitle}>{link.label}</Text>
                      <Text style={s.rowSub}>{link.linked ? (link.email ?? "Linked") : "Not linked"}</Text>
                    </View>
                    <Tag label={link.linked ? "Linked" : "Not linked"} tone={link.linked ? "ok" : undefined} />
                  </View>
                ))}
              </View>
            ) : null}
          </Card>

          {isParent ? (
            <Card style={{ marginTop: 14 }}>
              <Text style={s.cardTitle}>Billing & team</Text>
              <Text style={s.cardSub}>Plan, invoices, and care-team seats — managed through billing service.</Text>
              <View style={s.billRow}>
                <Text style={s.rowTitle}>Plan</Text>
                <Text style={s.billVal}>
                  {billing.data?.plan ? `${billing.data.plan} · ${billing.data.status.replace(/_/g, " ")}` : "—"}
                </Text>
              </View>
              <View style={[s.billRow, s.divider]}>
                <Text style={s.rowTitle}>Invoices</Text>
                <Text style={s.billVal}>{invoices.data?.length ?? 0}</Text>
              </View>
              <View style={[s.billRow, s.divider]}>
                <Text style={s.rowTitle}>Plans available</Text>
                <Text style={s.billVal}>{plans.data?.length ?? 0}</Text>
              </View>
              <View style={[s.billRow, s.divider]}>
                <Text style={s.rowTitle}>Care team</Text>
                <Text style={s.billVal}>{teamMembers.data?.length ?? 0} member{(teamMembers.data?.length ?? 0) === 1 ? "" : "s"}</Text>
              </View>
              <Pressable onPress={() => setScreen("billing")} accessibilityRole="button" style={s.outline}>
                <Text style={s.outlineText}>Manage billing</Text>
              </Pressable>
            </Card>
          ) : null}

          <RoleAccess role={role} setScreen={setScreen} />
        </View>
      </View>
    </View>
  );

  function setDraftName(name: string) {
    setDraft((p) => ({ ...p, name }));
  }
  function setDraftEmail(email: string) {
    setDraft((p) => ({ ...p, email }));
  }
}

function RoleAccess({ role, setScreen }: { role: string; setScreen: (screen: string) => void }) {
  const rows =
    role === "learner"
      ? [
          { title: "Accessibility surfaces", sub: "Ink, math, geometry, and scratchpad work.", screen: "surfaces", icon: "resources" },
          { title: "Special needs supports", sub: "Dyslexia, speech, focus, and SEL tools.", screen: "special-needs", icon: "calm" },
        ]
      : role === "parent"
      ? [
          { title: "Billing and plan", sub: "Manage subscription through billing service.", screen: "billing", icon: "reports" },
          { title: "Privacy center", sub: "Consent, exports, deletion, and policies.", screen: "privacy", icon: "shield" },
          { title: "Recommendations", sub: "Review AIVO suggestions and updates.", screen: "notifications", icon: "messages" },
        ]
      : role === "caregiver"
      ? [
          { title: "Caregiver access", sub: "Progress, calendar, resources, and messages only.", screen: "resources", icon: "shield" },
        ]
      : role === "teacher"
      ? [
          { title: "Student IEPs", sub: "Open enrolled learner IEP records.", screen: "iep", icon: "iep" },
          { title: "Syllabus alignment", sub: "Upload class scope and sequence.", screen: "syllabus", icon: "syllabus" },
        ]
      : [
          { title: "Caseload", sub: "Assigned learners and therapy goals.", screen: "clients", icon: "students" },
          { title: "Therapy sessions", sub: "Scheduled and past sessions.", screen: "sessions", icon: "sessions" },
        ];

  return (
    <Card style={{ marginTop: 14 }}>
      <Text style={s.cardTitle}>Role access</Text>
      <Text style={s.cardSub}>Matches the web app surface available for this role.</Text>
      {rows.map((row, index) => (
        <Pressable key={row.title} onPress={() => setScreen(row.screen)} accessibilityRole="button" style={[s.linkRow, index < rows.length - 1 && s.divider]}>
          <Icon name={row.icon} size={18} color={C.primary} />
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>{row.title}</Text>
            <Text style={s.rowSub}>{row.sub}</Text>
          </View>
          <Icon name="chevron" size={15} color={C.slateMutedLight} />
        </Pressable>
      ))}
    </Card>
  );
}

function ToggleRow({ title, desc, value, disabled, onValueChange }: { title: string; desc: string; value: boolean; disabled?: boolean; onValueChange: (v: boolean) => void }) {
  return (
    <View style={s.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        <Text style={s.rowSub}>{desc}</Text>
      </View>
      <Switch value={value} disabled={disabled} onValueChange={onValueChange} trackColor={{ true: C.primary, false: C.slateBorder }} thumbColor="#fff" />
    </View>
  );
}

function Divider() {
  return <View style={s.divider} />;
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  twoCol: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  profileHead: { flexDirection: "row", alignItems: "center", gap: 13, marginBottom: 16 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 17 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  cardSub: { fontSize: 12.5, color: C.muted, marginTop: 2, marginBottom: 12, lineHeight: 18 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  sessionRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  billRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 11 },
  billVal: { fontSize: 13, color: C.ink2, fontWeight: "800", textTransform: "capitalize" },
  rowTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  rowSub: { fontSize: 12.2, color: C.muted, marginTop: 2, lineHeight: 16 },
  dangerText: { color: "#DC2626", fontSize: 12.5, fontWeight: "800" },
  outline: { marginTop: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 13, alignItems: "center" },
  outlineText: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
});
