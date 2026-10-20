import * as React from "react";
import { View, Text, Pressable, TextInput, Switch, Share, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { collectBuildInfo, fetchBackendShas, diagnosticsText, type BackendShas } from "@mobile/buildInfo";
import { api } from "@mobile/shared";
import type { BillingState, Invoice, BillingPlan, TeamMember } from "@mobile/shared";
import type { AccountLinkProvider, AccountDeletionRequestView } from "@/lib/api";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { useData, present } from "@mobile/useData";
import { DataState, Skeleton, ErrorState } from "@mobile/components/StateKit";
import { Card, GradientButton, Tag } from "@mobile/components/ui";
import { LanguageSettings } from "@mobile/components/LanguageSettings";
import { FamilyLanguageSheet } from "@mobile/components/FamilyLanguageSheet";
import { LOCALE_STORAGE_KEY, type SupportedLocale } from "@aivo/i18n-contract";
import * as SecureStore from "expo-secure-store";
import { Icon } from "@mobile/icons";
import { focusReleaseEnabled } from "@mobile/lib/releaseScope";
import { formatQuietHoursPreview, localTimeZone } from "@/lib/notification-preferences-display";

type ChannelPrefs = {
  enabled?: boolean;
  sessionReminders?: boolean;
  progressUpdates?: boolean;
  marketing?: boolean;
  digest?: string;
  maxPerDay?: number;
  minIntervalMinutes?: number;
  available?: boolean;
};
type Prefs = {
  push?: ChannelPrefs;
  email?: ChannelPrefs;
  sms?: ChannelPrefs;
  quietHours?: { enabled: boolean; start?: string; end?: string; timezone?: string };
  [key: string]: unknown;
};

type AccountSession = { id: string; createdAt: string; expiresAt: string; current?: boolean };

const titleFor = (role: string) => role.charAt(0).toUpperCase() + role.slice(1).replace(/_/g, " ");
const displayName = (userId?: string) => (userId ? userId.replace(/[._-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : "AIVO user");
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "AU";
const fmtDate = (iso?: string) => (iso ? new Date(iso).toDateString() : "Unknown");

/**
 * Mirror the chosen locale into SecureStore.
 *
 * A cache, not the record: it exists so a cold or offline launch opens in the right language
 * before the network answers. It is written only AFTER the account write has succeeded, so it
 * can never hold a language the account does not have.
 */
const cacheLocale = async (locale: SupportedLocale) => {
  await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale);
};

export function Settings({ tablet }: { tablet?: boolean }) {
  const { role, currentUser, setScreen, navigate, logout } = useApp();
  const intent = useRouteIntent("settings");
  const t = useTranslations("mobile.pages.settings");
  const tn = useTranslations("parent.settings.notifPrefs");
  const { locale: notificationLocale } = useLocale();
  const errorText = useErrorText();
  // /parent/settings?tab=billing (ADR 0021): mobile hosts billing management
  // on its dedicated Billing screen (documented IA difference), so the tab
  // request opens it directly — replacing this entry so Back returns to the
  // link's origin rather than an intermediate settings hop. Every other tab
  // value names a section of this single-scroll surface, all visible below.
  const requestedTab = intent?.query.tab ?? null;
  React.useEffect(() => {
    if (requestedTab === "billing" && role === "parent") {
      navigate("billing", { mode: "replace" });
    }
  }, [requestedTab, role, navigate]);
  // Identity is the authenticated user's real id (fail-closed) — never the role
  // string as a synthetic user id (RS-P1-04).
  const userId = useSessionUserId();
  const [profile, setProfile] = React.useState({ name: displayName(currentUser?.userId), email: "" });
  // The family cascade sheet's target language (null = closed).
  const [familyLanguage, setFamilyLanguage] = React.useState<SupportedLocale | null>(null);
  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const prefs = useData<Prefs>(() => api.getNotificationPreferences(userId), [userId], {});
  const sessions = useData<AccountSession[]>(() => api.listAccountSessions(), [], []);
  // Long-lived accounts accumulate hundreds of session rows (one per sign-in),
  // which buried the sign-out controls below an unbounded list. Show the
  // newest few; the rest sit behind an explicit expander.
  const [showAllSessions, setShowAllSessions] = React.useState(false);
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
      flash(t("profileSaved"));
    } else {
      flash(errorText(res.error, t("profileSaveFailed")));
    }
  };

  const persistNotification = async (patch: Partial<Prefs>) => {
    const next: Prefs = { ...(prefs.data ?? {}), ...patch };
    const res = await api.updateNotificationPreferences(userId, next);
    if (res.status === "success") {
      prefs.reload();
      flash(t("prefSaved"));
    } else {
      flash(errorText(res.error, t("prefSaveFailed")));
    }
  };
  const persistChannel = (channel: "email" | "push" | "sms", patch: Partial<ChannelPrefs>) =>
    void persistNotification({ [channel]: { ...prefs.data?.[channel], ...patch } });

  const signOutDevice = async (sessionId: string) => {
    const res = await api.signOutSession(sessionId);
    if (res.status === "success") {
      sessions.reload();
      flash(t("deviceSignedOut"));
    } else {
      flash(errorText(res.error, t("deviceSignOutFailed")));
    }
  };

  const signOutOtherDevices = async () => {
    const res = await api.signOutAllSessions();
    if (res.status === "success") {
      sessions.reload();
      flash(t("otherSignedOut"));
    } else {
      flash(errorText(res.error, t("sessionsSignOutFailed")));
    }
  };

  const push = prefs.data?.push ?? {};
  const email = prefs.data?.email ?? {};
  const sms = prefs.data?.sms ?? {};
  const quietHours = prefs.data?.quietHours ?? { enabled: false };
  const timeZone = quietHours.timezone ?? localTimeZone();
  const quietPreview = quietHours.enabled
    ? formatQuietHoursPreview(quietHours.start ?? "21:00", quietHours.end ?? "07:00", timeZone, notificationLocale)
    : null;
  const persistQuietHours = (patch: Partial<NonNullable<Prefs["quietHours"]>>) =>
    void persistNotification({
      quietHours: {
        ...quietHours,
        ...patch,
        timezone: patch.timezone ?? timeZone,
      },
    });

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title", { role: titleFor(role) })}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}

      <View style={[tablet && s.twoCol]}>
        <View style={[tablet && { flex: 1.1, minWidth: 0 }]}>
          <Card>
            <View style={s.profileHead}>
              <View style={s.avatar}><Text style={s.avatarText}>{initials(profile.name)}</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.cardTitle}>{profile.name}</Text>
                <Text style={s.cardSub}>{profile.email || t("emailNotConfigured")}</Text>
                <Tag label={role} tone="info" />
              </View>
            </View>
            <Text style={s.label}>{t("nameLabel")}</Text>
            <TextInput value={draft.name} onChangeText={setDraftName} style={s.input} placeholder={t("fullNamePlaceholder")} placeholderTextColor={C.slateMutedLight} />
            <Text style={[s.label, { marginTop: 12 }]}>{t("emailLabel")}</Text>
            <TextInput value={draft.email} onChangeText={setDraftEmail} style={s.input} placeholder={t("emailPlaceholder")} placeholderTextColor={C.slateMutedLight} autoCapitalize="none" keyboardType="email-address" />
            <View style={{ marginTop: 14 }}>
              <GradientButton label={saving ? t("saving") : t("saveProfile")} onPress={saveProfile} />
            </View>
          </Card>

          <Card style={{ marginTop: 14 }}>
            <Text style={s.cardTitle}>{t("notifications")}</Text>
            <Text style={s.cardSub}>{t("notificationsSub")}</Text>
            <ToggleRow
              title={tn("email")}
              value={email.enabled !== false}
              disabled={prefs.status === "loading"}
              onValueChange={(v) => void persistNotification({ email: { ...email, enabled: v } })}
            />
            <ToggleRow
              title={tn("marketing")}
              desc={tn("marketingDesc")}
              value={email.marketing === true}
              disabled={prefs.status === "loading" || email.enabled === false}
              onValueChange={(v) => persistChannel("email", { marketing: v })}
            />
            <Divider />
            <ToggleRow
              title={tn("push")}
              value={push.enabled !== false}
              disabled={prefs.status === "loading"}
              onValueChange={(v) => void persistNotification({ push: { ...push, enabled: v } })}
            />
            <ToggleRow
              title={tn("rows.0.label")}
              desc={tn("rows.0.desc")}
              value={push.progressUpdates !== false}
              disabled={prefs.status === "loading"}
              onValueChange={(v) => persistChannel("push", { progressUpdates: v })}
            />
            <Divider />
            <ToggleRow
              title={tn("rows.2.label")}
              desc={tn("rows.2.desc")}
              value={push.sessionReminders !== false}
              disabled={prefs.status === "loading"}
              onValueChange={(v) => persistChannel("push", { sessionReminders: v })}
            />
            <Divider />
            <ToggleRow
              title={tn("sms")}
              value={sms.enabled === true}
              disabled={prefs.status === "loading" || sms.available === false}
              onValueChange={(v) => void persistNotification({ sms: { ...sms, enabled: v } })}
            />
            <Divider />
            <Text style={s.label}>{tn("quietHoursTitle")}</Text>
            <Text style={s.cardSub}>{tn("quietHoursDesc")}</Text>
            <ToggleRow
              title={tn("quietHoursEnabled")}
              value={quietHours.enabled}
              disabled={prefs.status === "loading"}
              onValueChange={(enabled) => persistQuietHours({
                enabled,
                start: quietHours.start ?? "21:00",
                end: quietHours.end ?? "07:00",
              })}
            />
            <Text style={s.cardSub}>{tn("recipientTimeZone", { timezone: timeZone })}</Text>
            {quietHours.enabled ? (
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{tn("quietHoursStart")}</Text>
                  <TextInput
                    accessibilityLabel={tn("quietHoursStart")}
                    value={quietHours.start ?? "21:00"}
                    onChangeText={(start) => persistQuietHours({ start })}
                    style={s.input}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{tn("quietHoursEnd")}</Text>
                  <TextInput
                    accessibilityLabel={tn("quietHoursEnd")}
                    value={quietHours.end ?? "07:00"}
                    onChangeText={(end) => persistQuietHours({ end })}
                    style={s.input}
                  />
                </View>
              </View>
            ) : null}
            {quietHours.enabled && quietPreview ? (
              <Text style={s.cardSub}>
                {quietPreview.allDay
                  ? tn("quietHoursAllDay", { start: quietPreview.start })
                  : quietPreview.crossesMidnight
                    ? tn("quietHoursOvernightPreview", { start: quietPreview.start, end: quietPreview.end })
                    : tn("quietHoursPreview", { start: quietPreview.start, end: quietPreview.end })}
              </Text>
            ) : null}
            <Divider />
            <Text style={s.label}>{tn("frequencyTitle")}</Text>
            <Pressable
              accessibilityRole="button"
              disabled={prefs.status === "loading" || email.enabled === false}
              onPress={() => persistChannel("email", email.digest === "daily" || email.digest === undefined
                ? { digest: "custom", maxPerDay: email.maxPerDay ?? 5, minIntervalMinutes: email.minIntervalMinutes ?? 60 }
                : { digest: "daily", maxPerDay: 1, minIntervalMinutes: 1440 })}
              style={s.linkRow}
            >
              <Text style={s.rowTitle}>
                {email.digest === "daily" || email.digest === undefined ? tn("atMostOnePerDay") : tn("customFrequency")}
              </Text>
            </Pressable>
            <Text style={s.cardSub}>{tn("digestNotAssembled")}</Text>
            {([
              { key: "email", values: email, disabled: prefs.status === "loading" || email.enabled === false || email.digest === undefined || email.digest === "daily" },
              { key: "push", values: push, disabled: prefs.status === "loading" || push.enabled === false },
              { key: "sms", values: sms, disabled: prefs.status === "loading" || sms.enabled !== true || sms.available === false },
            ] as const).map(({ key, values, disabled }) => (
              <View key={key} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{tn("maxPerDay", { channel: tn(key) })}</Text>
                  <TextInput
                    accessibilityLabel={tn("maxPerDay", { channel: tn(key) })}
                    keyboardType="number-pad"
                    value={String(values.maxPerDay ?? (key === "push" ? 12 : 5))}
                    editable={!disabled}
                    onEndEditing={({ nativeEvent }) => {
                      const value = Number.parseInt(nativeEvent.text, 10);
                      if (Number.isInteger(value) && value >= 1 && value <= 1440) persistChannel(key, { maxPerDay: value });
                    }}
                    style={s.input}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{tn("minInterval", { channel: tn(key) })}</Text>
                  <TextInput
                    accessibilityLabel={tn("minInterval", { channel: tn(key) })}
                    keyboardType="number-pad"
                    value={String(values.minIntervalMinutes ?? (key === "push" ? 15 : 60))}
                    editable={!disabled}
                    onEndEditing={({ nativeEvent }) => {
                      const value = Number.parseInt(nativeEvent.text, 10);
                      if (Number.isInteger(value) && value >= 1 && value <= 1440) persistChannel(key, { minIntervalMinutes: value });
                    }}
                    style={s.input}
                  />
                </View>
              </View>
            ))}
          </Card>

          {/* Language & region. Reads the SAME account-scoped record the web writes, so a
              parent who chose Spanish on one surface finds Spanish here without choosing
              again. SecureStore below is only the offline cache. */}
          {/* Family gating is the SERVER's capability (payload.capabilities.
              canManageFamilyLanguage), read inside LanguageSettings — never the
              client role string. This callback only opens the working sheet. */}
          <LanguageSettings
            userId={userId}
            onOpenFamilyLanguage={(locale) => setFamilyLanguage(locale)}
            cacheLocale={cacheLocale}
          />
          <FamilyLanguageSheet
            visible={familyLanguage !== null}
            locale={familyLanguage ?? "en"}
            onClose={() => setFamilyLanguage(null)}
          />
        </View>

        <View style={[tablet && { flex: 1, minWidth: 0 }]}>
          <Card style={!tablet ? { marginTop: 14 } : undefined}>
            <Text style={s.cardTitle}>{t("security")}</Text>
            <Text style={s.cardSub}>{t("securitySub")}</Text>
            <Pressable onPress={() => setScreen("change-password")} accessibilityRole="button" style={s.linkRow}>
              <Icon name="lock" size={18} color={C.primary} />
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{t("changePassword")}</Text>
                <Text style={s.rowSub}>{t("changePasswordSub")}</Text>
              </View>
              <Icon name="chevron" size={15} color={C.slateMutedLight} />
            </Pressable>
            <DataState<AccountSession[]> r={sessions} isEmpty={(d) => !d || d.length === 0}>
              {(list) => {
                const ordered = [...list].sort(
                  (a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
                );
                const visible = showAllSessions ? ordered : ordered.slice(0, 5);
                const hidden = ordered.length - visible.length;
                return (
                  <View style={{ marginTop: 10 }}>
                    {visible.map((session, index) => (
                      <View key={session.id} style={[s.sessionRow, index < visible.length - 1 && s.divider]}>
                        <Icon name={session.current ? "home" : "sessions"} size={17} color={session.current ? C.teal : C.slateMuted} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.rowTitle}>{session.current ? t("thisDevice") : t("signedInDevice")}</Text>
                          <Text style={s.rowSub}>{t("sessionDates", { created: fmtDate(session.createdAt), expires: fmtDate(session.expiresAt) })}</Text>
                        </View>
                        {!session.current ? (
                          <Pressable onPress={() => void signOutDevice(session.id)} accessibilityRole="button">
                            <Text style={s.dangerText}>{t("signOut")}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                    {hidden > 0 ? (
                      <Pressable onPress={() => setShowAllSessions(true)} accessibilityRole="button" style={s.linkRow}>
                        <Text style={[s.rowTitle, { color: C.primary }]}>{t("showMoreSessions", { count: hidden })}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              }}
            </DataState>
            <Pressable onPress={() => void signOutOtherDevices()} accessibilityRole="button" style={s.outline}>
              <Text style={s.outlineText}>{t("signOutOthers")}</Text>
            </Pressable>
            {/* Ending THIS device's session routes through AppContext.logout
                (focus-guard interception, push dereg, nav reset to sign-in) —
                the per-session rows above only revoke OTHER devices via the
                sessions API and would leave this client signed in. */}
            <Pressable onPress={logout} accessibilityRole="button" style={s.outline}>
              <Text style={[s.outlineText, { color: C.dangerInk }]}>{t("signOutThisDevice")}</Text>
            </Pressable>
            {accountLinks.status === "success" && (accountLinks.data ?? []).length > 0 ? (
              <View style={{ marginTop: 12 }}>
                <Text style={s.rowTitle}>{t("connectedAccounts")}</Text>
                <Text style={s.rowSub}>{t("connectedAccountsSub")}</Text>
                {(accountLinks.data ?? []).map((link, index, list) => (
                  <View key={link.provider} style={[s.sessionRow, index < list.length - 1 && s.divider]}>
                    <Icon name="shield" size={17} color={link.linked ? C.teal : C.slateMuted} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.rowTitle}>{link.label}</Text>
                      <Text style={s.rowSub}>{link.linked ? (link.email ?? t("linked")) : t("notLinked")}</Text>
                    </View>
                    <Tag label={link.linked ? t("linked") : t("notLinked")} tone={link.linked ? "ok" : undefined} />
                  </View>
                ))}
              </View>
            ) : null}
          </Card>

          {isParent ? (
            <Card style={{ marginTop: 14 }}>
              <Text style={s.cardTitle}>{t("billingTeam")}</Text>
              <Text style={s.cardSub}>{t("billingTeamSub")}</Text>
              <View style={s.billRow}>
                <Text style={s.rowTitle}>{t("planLabel")}</Text>
                <Text style={s.billVal}>
                  {billing.data?.plan ? `${billing.data.plan} · ${billing.data.status.replace(/_/g, " ")}` : "—"}
                </Text>
              </View>
              <View style={[s.billRow, s.divider]}>
                <Text style={s.rowTitle}>{t("invoicesLabel")}</Text>
                <Text style={s.billVal}>{invoices.data?.length ?? 0}</Text>
              </View>
              <View style={[s.billRow, s.divider]}>
                <Text style={s.rowTitle}>{t("plansAvailable")}</Text>
                <Text style={s.billVal}>{plans.data?.length ?? 0}</Text>
              </View>
              <View style={[s.billRow, s.divider]}>
                <Text style={s.rowTitle}>{t("careTeam")}</Text>
                <Text style={s.billVal}>{teamMembers.data?.length ?? 0} {(teamMembers.data?.length ?? 0) === 1 ? t("member") : t("members")}</Text>
              </View>
              <Pressable onPress={() => setScreen("billing")} accessibilityRole="button" style={s.outline}>
                <Text style={s.outlineText}>{t("manageBilling")}</Text>
              </Pressable>
            </Card>
          ) : null}

          <RoleAccess role={role} setScreen={setScreen} />

          <AboutAivoCard />

          {/* Store compliance (Apple 5.1.1(v) + Play): every ADULT account owner
              can initiate deletion of their own account in-app. Learner profiles
              belong to the parent account, so learner sessions get no entry. */}
          {role !== "learner" ? <DeleteAccountCard flash={flash} /> : null}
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

/**
 * Delete account (web parity: AccountDeletionSection / Settings → Account →
 * Delete). Queues a durable deletion REQUEST via the shared api layer — the
 * verified erasure workflow completes it within 30 days; nothing is deleted
 * client-side. Two-tap confirm (TeacherQuizzes pattern): first tap arms and
 * shows the consequence, second tap submits. The pending card renders ONLY
 * from a (re-)read of api.getAccountDeletionRequest — never optimistically —
 * and a pending request can be cancelled; once processing, the cancel control
 * is replaced by an explanation (disabled controls carry reasons).
 */
/**
 * Settings → About AIVO (red-team AIVO P0 §D): the device's full build
 * provenance — app version, native build, runtime version, OTA update id,
 * mobile git SHA, release channel, API target — plus the LIVE deployed SHAs
 * of the backends this exact build talks to (web/BFF, identity-svc,
 * assessment-svc, from their health endpoints). This is what turns "is the
 * iPad even running the school-affiliation fix?" from a guess into a read.
 * Non-production builds get a share/copy action with a PII-free bundle.
 */
function AboutAivoCard() {
  const t = useTranslations("mobile.pages.settings.about");
  const info = React.useMemo(() => collectBuildInfo(), []);
  const [backend, setBackend] = React.useState<BackendShas | null>(null);
  React.useEffect(() => {
    let alive = true;
    void fetchBackendShas().then((shas) => {
      if (alive) setBackend(shas);
    });
    return () => {
      alive = false;
    };
  }, []);
  const short = (sha: string | null) => (sha ? sha.slice(0, 12) : t("unknown"));
  const rows: Array<[string, string]> = [
    [t("appVersion"), info.appVersion],
    [t("nativeBuild"), info.nativeBuildNumber],
    [t("runtimeVersion"), info.runtimeVersion],
    [t("otaUpdate"), info.otaUpdateId],
    [t("mobileSha"), info.gitSha === "unknown" ? t("unknown") : info.gitSha.slice(0, 12)],
    [t("releaseChannel"), info.releaseChannel],
    [t("apiBase"), info.apiBaseUrl],
    [t("webSha"), backend ? short(backend.webSha) : t("checking")],
    [t("identitySha"), backend ? short(backend.identitySha) : t("checking")],
    [t("assessmentSha"), backend ? short(backend.assessmentSha) : t("checking")],
  ];
  const shareDiagnostics = async () => {
    try {
      await Share.share({ title: t("shareTitle"), message: diagnosticsText(info, backend) });
    } catch {
      /* user dismissed the sheet */
    }
  };
  return (
    <Card style={{ marginTop: 14 }} testID="settings-about-aivo">
      <Text style={s.cardTitle}>{t("title")}</Text>
      <Text style={s.cardSub}>{t("sub")}</Text>
      {rows.map(([label, value]) => (
        <View key={label} style={s.aboutRow}>
          <Text style={s.aboutKey}>{label}</Text>
          <Text style={s.aboutVal} selectable numberOfLines={1}>
            {value}
          </Text>
        </View>
      ))}
      {process.env.EXPO_PUBLIC_ENV !== "production" ? (
        <Pressable
          onPress={() => void shareDiagnostics()}
          accessibilityRole="button"
          style={s.outline}
          testID="settings-about-copy-diagnostics"
        >
          <Text style={s.outlineText}>{t("copyDiagnostics")}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

function DeleteAccountCard({ flash }: { flash: (text: string) => void }) {
  const t = useTranslations("mobile.pages.settings.deleteAccount");
  const errorText = useErrorText();
  const deletion = useData<AccountDeletionRequestView | null>(() => api.getAccountDeletionRequest(), [], null);
  const [armed, setArmed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);

  const submitRequest = async () => {
    if (submitting) return;
    setSubmitting(true);
    const res = await api.requestAccountDeletion();
    setSubmitting(false);
    setArmed(false);
    if (res.status === "success") {
      flash(t("requested"));
      // Pending card renders from the re-read, never from this response.
      deletion.reload();
    } else {
      flash(errorText(res.error, t("requestFailed")));
    }
  };

  const cancelRequest = async () => {
    if (cancelling) return;
    setCancelling(true);
    const res = await api.cancelAccountDeletionRequest();
    setCancelling(false);
    if (res.status === "success") {
      flash(t("cancelled"));
      deletion.reload();
    } else {
      flash(errorText(res.error, t("cancelFailed")));
    }
  };

  return (
    <Card style={{ marginTop: 14 }}>
      <Text style={s.cardTitle}>{t("title")}</Text>
      <Text style={s.cardSub}>{t("sub")}</Text>
      {deletion.status === "loading" ? <Skeleton lines={2} card={false} /> : null}
      {deletion.status === "error" ? <ErrorState onRetry={deletion.reload} /> : null}
      {deletion.status === "success" && deletion.data ? (
        <View>
          <Text style={s.rowTitle}>{t("pendingTitle")}</Text>
          <Text style={s.rowSub}>{t("pendingBody", { date: fmtDate(deletion.data.requestedAt) })}</Text>
          {deletion.data.status === "processing" ? (
            <Text style={[s.rowSub, { marginTop: 8 }]}>{t("processingNote")}</Text>
          ) : (
            <Pressable onPress={() => void cancelRequest()} disabled={cancelling} accessibilityRole="button" style={s.outline}>
              <Text style={s.outlineText}>{cancelling ? t("cancelling") : t("cancelRequest")}</Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {deletion.status === "success" && !deletion.data ? (
        <View>
          <Text style={s.rowSub}>{t("body")}</Text>
          {armed ? (
            <View>
              <Text style={[s.rowSub, { marginTop: 10, color: C.dangerInk }]}>{t("armedWarning")}</Text>
              <Pressable onPress={() => void submitRequest()} disabled={submitting} accessibilityRole="button" style={s.dangerFill}>
                <Text style={s.dangerFillText}>{submitting ? t("submitting") : t("confirmTap")}</Text>
              </Pressable>
              <Pressable onPress={() => setArmed(false)} disabled={submitting} accessibilityRole="button" style={s.outline}>
                <Text style={s.outlineText}>{t("keepAccount")}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setArmed(true)} accessibilityRole="button" style={s.dangerOutline}>
              <Text style={s.dangerText}>{t("request")}</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </Card>
  );
}

function RoleAccess({ role, setScreen }: { role: string; setScreen: (screen: string) => void }) {
  const t = useTranslations("mobile.pages.settings");
  const rows =
    role === "learner"
      ? [
          { title: t("accessibilitySurfacesTitle"), sub: t("accessibilitySurfacesSub"), screen: "surfaces", icon: "resources" },
          { title: t("specialNeedsTitle"), sub: t("specialNeedsSub"), screen: "special-needs", icon: "calm" },
          // The learner DEVICE is where FOCUS pairing happens (an adult
          // holding it enters the code from their own Focus Center); safe to
          // expose under the learner role because the pairing code + the
          // parent's confirmation on THEIR device is the authorization.
          ...(focusReleaseEnabled()
            ? [{ title: t("focusDeviceSetupTitle"), sub: t("focusDeviceSetupSub"), screen: "focus-device-setup", icon: "lock" }]
            : []),
        ]
      : role === "parent"
      ? [
          { title: t("billingPlanTitle"), sub: t("billingPlanSub"), screen: "billing", icon: "reports" },
          // Parental controls (App Review 2.3.6): the Focus Center — device
          // pairing consent, session release, per-device restriction levels —
          // must be reachable from Settings as well as the More menu WHEN THE
          // RELEASE SHIPS IT. The FIRST store release excludes AIVO Focus
          // (packages/mobile-store-contract MOBILE_RELEASE_PROFILES), so the
          // row is absent and the Age Rating questionnaire answers "Parental
          // Controls = None" — the 2.3.6 rejection was for declaring controls
          // the reviewer could not find, and an undeclared absent feature is
          // the compliant pairing. The row and the declaration return together
          // with the `production-focus-future` profile.
          ...(focusReleaseEnabled()
            ? [
                { title: t("focusCenterTitle"), sub: t("focusCenterSub"), screen: "parent-focus", icon: "lock" },
                // FOCUS device setup (design 1d D01): the discoverable
                // "set up THIS device for a learner" entry — pairing-code
                // redemption + the on-device protection test. Ships with the
                // same future profile as the Focus Center row above.
                { title: t("focusDeviceSetupTitle"), sub: t("focusDeviceSetupSub"), screen: "focus-device-setup", icon: "lock" },
              ]
            : []),
          { title: t("privacyCenterTitle"), sub: t("privacyCenterSub"), screen: "privacy", icon: "shield" },
          { title: t("recommendationsTitle"), sub: t("recommendationsSub"), screen: "notifications", icon: "messages" },
        ]
      : role === "caregiver"
      ? [
          { title: t("caregiverAccessTitle"), sub: t("caregiverAccessSub"), screen: "resources", icon: "shield" },
        ]
      : role === "teacher"
      ? [
          { title: t("studentIepsTitle"), sub: t("studentIepsSub"), screen: "iep", icon: "iep" },
          { title: t("syllabusAlignmentTitle"), sub: t("syllabusAlignmentSub"), screen: "syllabus", icon: "syllabus" },
        ]
      : [
          { title: t("caseloadTitle"), sub: t("caseloadSub"), screen: "clients", icon: "students" },
          { title: t("therapySessionsTitle"), sub: t("therapySessionsSub"), screen: "sessions", icon: "sessions" },
        ];

  return (
    <Card style={{ marginTop: 14 }}>
      <Text style={s.cardTitle}>{t("roleAccess")}</Text>
      <Text style={s.cardSub}>{t("roleAccessSub")}</Text>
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

function ToggleRow({ title, desc, value, disabled, onValueChange }: { title: string; desc?: string; value: boolean; disabled?: boolean; onValueChange: (v: boolean) => void }) {
  return (
    <View style={s.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{title}</Text>
        {desc ? <Text style={s.rowSub}>{desc}</Text> : null}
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
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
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
  dangerText: { color: C.dangerInk, fontSize: 12.5, fontWeight: "800" },
  outline: { marginTop: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 13, alignItems: "center" },
  outlineText: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
  aboutRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 6 },
  aboutKey: { fontSize: 12.5, color: C.muted, fontWeight: "700" },
  aboutVal: { flexShrink: 1, fontSize: 12.5, color: C.ink, fontWeight: "700", textAlign: "right" },
  dangerOutline: { marginTop: 12, borderWidth: 1, borderColor: C.dangerInk, borderRadius: RADIUS.md, padding: 13, alignItems: "center" },
  dangerFill: { marginTop: 12, backgroundColor: C.dangerInk, borderRadius: RADIUS.md, padding: 13, alignItems: "center" },
  dangerFillText: { color: "#fff", fontWeight: "800", fontSize: 13.5 },
});
