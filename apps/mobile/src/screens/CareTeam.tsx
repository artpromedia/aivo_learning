import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, colorWithAlpha, useSizeClass } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeamMember, TeamEntitlements, CollaborationSeatRole, Learner } from "@mobile/shared";
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { ContributorStatusPills } from "@mobile/components/StateKit";
import { mapContributorRow, memberStatusInputs } from "@/lib/journey/contributor-row";
import { conflictValues, type ContributionMemberWire, type InformantConflictWire } from "@/lib/api/wire/family";
import { Avatar, Tag } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { RequirementChip, EvidenceStateBadge } from "@mobile/components/ReadinessKit";
import { initialsFor } from "@mobile/presentation";
import { consequencePreviewFor, entryForMember, isOrgSource } from "@/lib/readiness/model";
import { denialUpgradePrompt, inviteUpgradePrompt, sagaOutcome, type InviteUpgradePrompt } from "@/lib/invites/send-outcome";
import { resolveDeepRoute } from "@mobile/routeParity";
import { orgLabelKeyFor, parseDueDateInput } from "@mobile/lib/readinessDisplay";
import { ParentPressable as Pressable, ParentResultBoundary, ParentResultPanel, resultState, type ParentResult, ParentCard } from "@mobile/components/mobile-parent";
import { MobileConnectionBanner, MobileButton } from "@mobile/components/mobile-foundation";

/** Invitable roles. Labels are message KEYS: the card is the parent's first
 *  read of what each role can see, and it was shipping English to every
 *  locale. */
const ROLES: { id: TeamMember["teamRole"]; labelKey: string; subKey: string; icon: string }[] = [
  { id: "teacher", labelKey: "roleTeacher", subKey: "roleTeacherSub", icon: "students" },
  { id: "caregiver", labelKey: "roleCaregiver", subKey: "roleCaregiverSub", icon: "shield" },
  { id: "therapist", labelKey: "roleTherapist", subKey: "roleTherapistSub", icon: "notes" },
];
const tones: Record<string, "ok" | "warn" | "info"> = { contributed: "ok", accepted: "info", invited: "warn", expired: "warn", revoked: "info", declined: "warn" };
/** Invitation-status lines, by server status value → message key. */
const statusKey: Record<string, string> = { contributed: "statusContributed", accepted: "statusAccepted", invited: "statusInvited", expired: "statusExpired", revoked: "statusRevoked", declined: "statusDeclined" };
const ACTIVE_STATUS = ["invited", "accepted", "contributed"];

/**
 * Care-team hub: invite teammates + manage the team (boards 1b/1j). Wired to
 * the shared @/lib/api layer. The requirement column (chip + canonical
 * evidence state) and the requirement toggle render from the CANONICAL
 * baseline-readiness projection (ADR 0014) — absence (error/unconfigured)
 * hides the column honestly rather than inventing a state. Invites go through
 * the invite-and-require saga so required/optional and the due date are
 * anchored in the same composition the web uses.
 */
export function CareTeam({ tablet, sizeClass }: { tablet?: boolean; sizeClass?: "compact" | "regular" | "expanded" }) {
  // D06: regular (600-1023) and expanded (>=1024) both use the wide layout;
  // compact (<600) stacks. The legacy `tablet` prop stays for callers that
  // only pass the 820px boolean.
  const derived = useSizeClass();
  tablet = sizeClass ? sizeClass !== "compact" : (tablet ?? derived !== "compact");
  const { detail, setScreen, navigate } = useApp();
  const learnerApiId = useLearnerApiId();
  const tc = useTranslations("common");
  const t = useTranslations("mobile.pages.careTeam");
  const tstep = useTranslations("parent.careTeam.step");
  const tct = useTranslations("parent.careTeam");
  const thub = useTranslations("team.hub");
  const tseats = useTranslations("team.seats");
  // Learner in context, else the guardian's ACTIVE learner.
  //
  // The nav registry lists Care team as a learner-scoped parent destination, so
  // it is reachable straight from the More menu with no `detail` set — and this
  // read `detail?.id ?? ""`, which meant the menu entry always landed on
  // "pick a learner first" even for a parent with one child. The active-learner
  // selection is the app-wide answer to "which learner", so it is the fallback.
  // Still no fallback IDENTITY: with neither, the guard below asks rather than
  // loading someone's team, and every read is re-authorized server-side.
  const id = detail?.id ?? learnerApiId ?? "";
  // Web parity (team view): resolve the learner record so the header uses the
  // canonical first name rather than only the nav-passed detail title.
  const learner = useData<Learner | undefined>(() => (id ? api.getLearner(id) : Promise.resolve({ status: "success" as const, data: undefined })), [id], undefined);
  const name = learner.data?.firstName ?? detail?.title?.split(" ")[0] ?? tc("aLearner");
  const [role, setRole] = React.useState<TeamMember["teamRole"]>("teacher");
  const [email, setEmail] = React.useState("");
  const emailRef = React.useRef<TextInput>(null);
  // Invite-and-require saga fields (board 1b): whether AIVO waits for this
  // person's input, and by when. Default ON — matching the saga's default.
  const [inviteRequired, setInviteRequired] = React.useState(true);
  const [dueInput, setDueInput] = React.useState("");
  const [dueError, setDueError] = React.useState(false);
  const r = useData<TeamMember[]>(() => api.listTeamMembers(id), [id], []);
  const contrib = useData<Map<string, ContributionMemberWire>>(
    () => api.listContributions(id),
    [id],
    new Map(),
  );
  // Canonical, server-authoritative per-role seat snapshot (parity with web).
  const ent = useData<TeamEntitlements | null>(() => api.getTeamEntitlements(id), [id], null);
  // Canonical baseline readiness (ADR 0014): the requirement column and the
  // evidence state on requirement rows come from HERE, never from the loose
  // "contributed" badge.
  const readinessRes = useData<BaselineReadiness | null>(
    () => (id ? api.getBaselineReadiness(id) : present<BaselineReadiness | null>(null)),
    [id],
    null,
  );
  const readiness = readinessRes.status === "success" ? readinessRes.data ?? null : null;
  const seat = ent.data?.roles?.[role as CollaborationSeatRole] ?? null;
  const seatBlocked = ent.status === "success" && seat ? !seat.allowed : false;
  // A role the plan doesn't include is an upgrade prompt into Billing, never
  // an error (web team-hub parity): from the seat snapshot, or from a send the
  // server refused (pinned to the role it was refused for).
  const [sendUpgrade, setSendUpgrade] = React.useState<(InviteUpgradePrompt & { role: string }) | null>(null);
  const seatUpgrade =
    seatBlocked && seat && ent.data?.sponsorshipType !== "enterprise"
      ? inviteUpgradePrompt({
          role,
          recommendedPlanId: seat.recommendedPlanId,
          subscriptionInactive: seat.denialReason === "subscription_inactive",
        })
      : null;
  const upgrade = seatUpgrade ?? (sendUpgrade?.role === role ? sendUpgrade : null);
  const goUpgrade = (plan: string) => {
    // Same ?learnerId&plan contract as web /parent/billing/upgrade, resolved
    // through the parity table so Billing's useRouteIntent preselects both.
    const resolved = resolveDeepRoute("parent", ["billing", "upgrade"], {
      query: { learnerId: id, plan },
      source: "internal_link",
    });
    if (resolved?.status === "match") navigate(resolved.intent.screen, { intent: resolved.intent });
    else setScreen("billing");
  };
  const roleLabel = t(ROLES.find((rr) => rr.id === role)?.labelKey ?? "roleTeacher");
  const SEAT_ROLES: CollaborationSeatRole[] = ["parent", "caregiver", "therapist", "teacher"];
  const occupied = (rs: { activeCount: number; pendingReservedCount: number; suspendedCount: number }) =>
    rs.activeCount + rs.pendingReservedCount + rs.suspendedCount;

  // Optimistic local overlays on top of the fetched roster.
  const [reminded, setReminded] = React.useState<Set<string>>(new Set());
  const [removed, setRemoved] = React.useState<Set<string>>(new Set());
  const [banner, setBanner] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = (text: string) => {
    setBanner(text);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2400);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const send = async () => {
    const to = email.trim();
    if (!to || sending) return;
    const due = parseDueDateInput(dueInput);
    if (!due.ok) {
      setDueError(true);
      return;
    }
    setDueError(false);
    setSendUpgrade(null);
    setSending(true);
    // Invite-and-require composition (ADR 0014): one saga creates/reuses the
    // invitation AND anchors the baseline requirement, idempotent per leg.
    const outcome = sagaOutcome(
      await api.inviteBaselineContributor(id, {
        role,
        email: to,
        required: inviteRequired,
        dueAt: due.iso,
      }),
    );
    setSending(false);
    if (outcome.kind === "failed") { flash(t("inviteFailed")); return; }
    if (outcome.kind === "denied") {
      // Plan/policy refusal: nothing was created. A role an upgrade would add
      // becomes the upgrade prompt; anything else keeps its denial copy. Re-read
      // the seat snapshot, which may have moved under us.
      const prompt = denialUpgradePrompt(outcome.denialKey, role, outcome.recommendedPlanId);
      if (prompt) setSendUpgrade({ ...prompt, role });
      else flash(thub(outcome.denialKey));
      ent.reload();
      return;
    }
    if (outcome.kind === "partial") {
      // Honest partial-failure surfacing: the requirement leg failed; the form
      // keeps its values because re-sending completes the saga without duplicating.
      flash(t("invitePartialRetry"));
      r.reload();
      ent.reload();
      readinessRes.reload();
      return;
    }
    flash(inviteRequired ? tstep("invitedRequired", { email: to }) : tstep("invited", { email: to }));
    setEmail("");
    emailRef.current?.clear();
    setDueInput("");
    r.reload(); // show the new "invited" member
    ent.reload(); // refresh server-authoritative seat usage
    readinessRes.reload(); // the requirement column changed too
  };
  const remind = async (m: TeamMember) => {
    setReminded((s) => new Set(s).add(m.id)); // optimistic
    const res = await api.remindTeamMember(id, m.teamRole, m.id);
    // A 2xx only says the link was reissued; family-svc reports separately
    // whether the email went out. A reminder it could not send is a failure.
    if (res.status === "error" || !res.data?.reminded) {
      setReminded((s) => { const n = new Set(s); n.delete(m.id); return n; });
      flash(t("remindFailed", { name: m.name }));
    } else flash(t("remindSent", { name: m.name }));
  };
  const remove = async (m: TeamMember) => {
    const res = await api.revokeTeamMember(id, m.id);
    if (res.status === "error") { flash(t("removeFailed", { name: m.name })); return; }
    setRemoved((s) => new Set(s).add(m.id));
    flash(t("removed", { name: m.name }));
    readinessRes.reload(); // member-anchored requirement state may have changed
  };

  // Honest guard: reached without a learner in context (e.g. a bare "team"
  // deep link) — ask for a selection rather than showing anyone's data.
  if (!id) {
    return (
      <View testID="care-team-root">
        <Text style={{ fontFamily: FONT.heading,  fontSize: 22, color: C.ink }}>{t("pickLearnerTitle")}</Text>
        <Text style={{ marginTop: 6, color: C.muted, fontFamily: FONT.adultRegular }}>{t("pickLearnerBody")}</Text>
        <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={{ marginTop: 14, alignSelf: "flex-start", borderRadius: 12, backgroundColor: C.actionBg, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: C.white, fontFamily: FONT.adultExtraBold }}>{t("backHome")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View testID="care-team-root">
      <Pressable onPress={() => setScreen("learner-detail")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("backTo", { name })}</Text>
      </Pressable>

      <View style={s.head}>
        <View style={s.headIcon}><Icon name="learners" size={20} color={C.actionBg} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{t("title", { name })}</Text>
          <Text style={s.sub}>{t("sub", { name })}</Text>
        </View>
      </View>

      {/* One tap from the team to the canonical "what is AIVO waiting for" (board 1d). */}
      <Pressable
        testID="care-team-readiness-link"
        onPress={() => navigate("readiness", { detail: { kind: "learner", id, title: detail?.title ?? name } })}
        accessibilityRole="button"
        style={s.readinessLink}
      >
        <Icon name="reports" size={15} color={C.actionBg} />
        <Text style={s.readinessLinkText}>{tct("readinessLink")}</Text>
        <Icon name="chevron" size={14} color={C.actionBg} />
      </Pressable>

      {banner ? (
        <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View>
      ) : null}
      <OptionalReadState result={contrib} />
      <OptionalReadState result={ent} />
      <OptionalReadState result={readinessRes} />

      {(() => {
        const inviteCard = (
        <ParentCard testID="care-team-invite-form">
            <Text style={s.cardHead}>{t("inviteHead")}</Text>
            <Text style={s.cardSub}>{t("inviteSub")}</Text>

            {/* Per-role seat usage (server-authoritative; parity with web). */}
            {ent.status === "success" && ent.data ? (
              <View style={s.seatStrip}>
                {SEAT_ROLES.map((rk) => {
                  const rs = ent.data!.roles?.[rk];
                  if (!rs) return null;
                  const full = rs.limit != null && rs.availableCount != null && rs.availableCount <= 0;
                  const label = rs.limit == null ? `${occupied(rs)}` : `${occupied(rs)}/${rs.limit}`;
                  return (
                    <View key={rk} style={[s.seatPill, full && s.seatPillFull]}>
                      <Text style={[s.seatRole, full && { color: C.warnInk }]}>{rk}</Text>
                      <Text style={[s.seatCount, full && { color: C.warnInk }]}>{label}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <Text style={s.label}>{t("theirRole")}</Text>
            <View style={{ gap: 9 }}>
              {ROLES.map((rr) => (
                <Pressable key={rr.id} testID={`care-team-invite-role-${rr.id}`} onPress={() => setRole(rr.id)} style={[s.role, role === rr.id && s.roleActive]}>
                  <View style={[s.roleIcon, role === rr.id && { backgroundColor: C.actionFg }]}>
                    <Icon name={rr.icon} size={17} color={role === rr.id ? C.actionBg : C.muted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.roleLabel, role === rr.id && s.roleLabelActive]}>{t(rr.labelKey)}</Text>
                    <Text style={[s.roleSub, role === rr.id && s.roleSubActive]}>{t(rr.subKey)}</Text>
                  </View>
                  {role === rr.id ? <Icon name="check" size={16} color={C.actionFg} strokeWidth={2.6} /> : null}
                </Pressable>
              ))}
            </View>
            <Text style={s.label}>{t("emailAddress")}</Text>
            <TextInput ref={emailRef} testID="care-team-invite-email" defaultValue="" onChangeText={setEmail} placeholder={t("emailPlaceholder")} placeholderTextColor={C.slateMutedLight} clearButtonMode="while-editing"
              autoCapitalize="none" keyboardType="email-address" style={s.input} />

            {/* Requirement fields (board 1b): required/optional + due date,
                anchored by the invite-and-require saga. */}
            <Pressable
              onPress={() => setInviteRequired((v) => !v)}
              accessibilityRole="switch"
              accessibilityState={{ checked: inviteRequired }}
              style={s.requiredRow}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.requiredLabel}>{tstep("requiredToggle")}</Text>
                <Text style={s.requiredNote}>{tstep("requiredNote", { name })}</Text>
              </View>
              <View style={[s.switchTrack, inviteRequired && s.switchTrackOn]}>
                <View style={[s.switchThumb, inviteRequired && s.switchThumbOn]} />
              </View>
            </Pressable>
            <Text style={s.label}>{tstep("dueLabel")}</Text>
            <TextInput
              value={dueInput}
              onChangeText={(v) => { setDueInput(v); setDueError(false); }}
              placeholder={t("duePlaceholder")}
              placeholderTextColor={C.slateMutedLight}
              autoCapitalize="none"
              style={[s.input, dueError && { borderColor: C.dangerBorder }]}
            />
            {dueError ? (
              <Text style={s.fieldError} testID="care-team-invite-error" accessibilityLiveRegion="polite">{t("dueInvalid")}</Text>
            ) : null}

            {upgrade ? (
              <View style={s.upgrade} testID="care-team-invite-upgrade" accessibilityLiveRegion="polite">
                <Text style={s.upgradeText}>{tseats(upgrade.messageKey, { role: roleLabel.toLowerCase() })}</Text>
                <MobileButton testID="care-team-invite-upgrade-cta" label={tseats("upgrade.cta")} onPress={() => goUpgrade(upgrade.plan)} />
              </View>
            ) : null}
            {seatBlocked ? (
              upgrade ? null : (
                <View style={s.seatBlocked} accessibilityLiveRegion="polite">
                  <Text style={s.seatBlockedText}>
                    {ent.data?.sponsorshipType === "enterprise"
                      ? t("seatsNoneOrg", { role: roleLabel })
                      : t("seatsFull", { role: roleLabel })}
                  </Text>
                </View>
              )
            ) : (
              <View style={{ marginTop: 12 }}>
                <MobileButton testID="care-team-invite-send" label={sending ? tstep("sending") : t("sendInvite")} icon="messages" onPress={send} />
              </View>
            )}
          </ParentCard>
        );
        const teamSection = (
          <View>
            <View style={[s.onTeamHead, tablet && { marginTop: 0 }]}>
              <Text style={s.cardHead}>{t("onTeam")}</Text>
              {/* People on the team now, as the web Team page counts them. A
                  removed, declined or lapsed seat stays listed below as
                  history; it is not a person on the team. */}
              {r.status === "success" ? <Text testID="care-team-people-count" style={s.count}>{t("peopleCount", { count: (r.data ?? []).filter((m) => !removed.has(m.id) && ACTIVE_STATUS.includes(m.status)).length })}</Text> : null}
            </View>
            <ParentResultBoundary<TeamMember[]> result={r} isEmpty={(d) => (d ?? []).filter((m) => !removed.has(m.id)).length === 0}>
              {(team) => (
                <View style={{ gap: 12 }}>
                  {team.filter((m) => !removed.has(m.id)).map((m) => {
                    // Canonical requirement join (G-01): a member with a
                    // baseline requirement entry shows the CANONICAL evidence
                    // state; the loose "contributed" status line stays only on
                    // non-requirement members (explicitly not requirement proof).
                    const reqInfo = entryForMember(readiness, m.id);
                    return (
                      <ParentCard key={m.id} testID={`care-team-seat-${m.id}`}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                          <Avatar text={initialsFor(m.name)} size={42} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 2 }}>
                              <Tag label={m.teamRole} tone="info" />
                              <Tag label={m.status} tone={tones[m.status] ?? "info"} />
                            </View>
                            <Text style={s.memberName} numberOfLines={1}>{m.name}</Text>
                            <Text testID={`care-team-seat-email-${m.email}`} style={s.memberEmail} numberOfLines={1}>{m.email}</Text>
                          </View>
                          {reqInfo ? <RequirementChip entry={reqInfo.entry} required={reqInfo.required} /> : null}
                        </View>
                        {/* R3: the five contributor-status fields as separate
                            pills — a field with no source renders no pill. */}
                        <ContributorStatusPills
                          row={mapContributorRow({
                            ...memberStatusInputs(m.status),
                            required: reqInfo ? (reqInfo.required ? "required" : "optional") : null,
                            informantConflicts:
                              contrib.data?.get(m.id)?.informantConflicts?.map((c: InformantConflictWire) => ({
                                field: c.field,
                                values: conflictValues(c),
                              })) ?? null,
                            touchedFields: contrib.data?.get(m.id)?.touchedFields ?? null,
                            versions: contrib.data?.get(m.id)?.versions ?? [],
                          })}
                        />
                        {/* Requirement rows show the canonical evidence claim;
                            unknown server status falls back to the raw value
                            rather than a guessed translation. */}
                        <Text style={s.statusLine} testID={`care-team-seat-${m.id}-status-${m.status}`}>{statusKey[m.status] ? t(statusKey[m.status]) : m.status}</Text>
                        {reqInfo ? (
                          <View style={{ marginTop: 10 }}>
                            <EvidenceStateBadge entry={reqInfo.entry} />
                          </View>
                        ) : null}
                        {reqInfo && readiness ? (
                          <RequirementTogglePanel
                            learnerId={id}
                            learnerName={name}
                            entry={reqInfo.entry}
                            required={reqInfo.required}
                            readiness={readiness}
                            onSaved={() => readinessRes.reload()}
                          />
                        ) : null}
                        <View style={s.actions}>
                          {m.status === "invited" || m.status === "expired" ? (
                            reminded.has(m.id) ? (
                              <View style={[s.remind, s.remindDone]} accessibilityRole="text">
                                <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} /><Text style={[s.remindText, { color: C.teal }]}>{t("reminded")}</Text>
                              </View>
                            ) : (
                              <Pressable onPress={() => remind(m)} accessibilityRole="button" accessibilityLabel={t("remindA11y", { name: m.name })} style={s.remind}>
                                <Icon name="mail" size={13} color={C.ink2} /><Text style={s.remindText}>{t("remind")}</Text>
                              </Pressable>
                            )
                          ) : null}
                          {/* The roster includes the primary parent's own seat, which
                              the service never removes: no Remove there. */}
                          {ACTIVE_STATUS.includes(m.status) && !m.isPrimary ? (
                            <Pressable testID={`care-team-seat-${m.id}-remove`} onPress={() => remove(m)} accessibilityRole="button" accessibilityLabel={t("removeA11y", { name: m.name })}>
                              <Text style={s.remove}>{t("remove")}</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </ParentCard>
                    );
                  })}
                </View>
              )}
            </ParentResultBoundary>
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

function OptionalReadState<T>({ result }: { result: ParentResult<T> }) {
  const state = resultState(result);
  if (!state.kind) return null;
  const code = String(result.error?.code ?? "").toUpperCase();
  const expiredSession = ["401", "SVC_401"].includes(code);
  const kind = state.kind === "error" && !expiredSession ? "unavailable" : state.kind;
  return (
    <View>
      {state.connection
        ? <MobileConnectionBanner {...state.connection} />
        : <ParentResultPanel kind={kind} onRetry={state.onRetry} />}
    </View>
  );
}

/**
 * Requirement toggle (boards G-01/G-07 "two switches" — mobile half): whether
 * AIVO waits for this member's input before the baseline. A policy write
 * (PATCH baseline-contributors/:requirementId) with a LIVE consequence
 * preview from the CURRENT canonical readiness; only the server's refreshed
 * readiness updates the row (no optimistic success). Org-sourced rows render
 * the policy note instead of a toggle — parents cannot flip district policy.
 */
function RequirementTogglePanel({
  learnerId,
  learnerName,
  entry,
  required,
  readiness,
  onSaved,
}: {
  learnerId: string;
  learnerName: string;
  entry: BaselineReadinessEntry;
  required: boolean;
  readiness: BaselineReadiness;
  onSaved: () => void;
}) {
  const t = useTranslations("mobile.pages.careTeam");
  const tsw = useTranslations("parent.careTeam.twoSwitches");
  const tr = useTranslations("parent.readiness");
  const [nextRequired, setNextRequired] = React.useState(required);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);

  React.useEffect(() => setNextRequired(required), [required]);

  const requirementId = entry.requirementId;
  const orgManaged = isOrgSource(entry.source);
  const dirty = nextRequired !== required;
  const preview = requirementId ? consequencePreviewFor(readiness, requirementId, nextRequired) : null;

  if (orgManaged || !requirementId) {
    return (
      <View style={p.wrap}>
        <Text style={p.orgNote}>{tsw("orgManaged", { org: tr(orgLabelKeyFor(entry.source)) })}</Text>
      </View>
    );
  }

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setNotice(null);
    const res = await api.updateBaselineContributorRequirement(learnerId, requirementId, {
      required: nextRequired,
    });
    setSaving(false);
    if (res.status !== "success" || !res.data || res.data.partial) {
      setNotice({ kind: "err", text: t("requirementFailed") });
      return;
    }
    setNotice({ kind: "ok", text: t("requirementSaved") });
    onSaved();
  };

  return (
    <View style={p.wrap} testID="care-team-seat-scope">
      <Pressable
        onPress={() => { setNotice(null); setNextRequired((v) => !v); }}
        disabled={saving}
        accessibilityRole="switch"
        accessibilityState={{ checked: nextRequired }}
        style={p.row}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={p.label}>{tsw("requirementLabel")}</Text>
          <Text style={p.desc}>{tsw("requirementDesc", { learner: learnerName })}</Text>
        </View>
        <View style={[p.track, nextRequired && p.trackOn]}>
          <View style={[p.thumb, nextRequired && p.thumbOn]} />
        </View>
      </Pressable>
      <Text style={[p.preview, dirty && { color: C.warnInkDeep }]} accessibilityLiveRegion="polite">
        {preview && dirty && !preview.noop
          ? tsw("previewChange", { next: preview.nextWaiting, current: preview.currentWaiting })
          : tsw("previewNoChange")}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}>
        <Pressable
          onPress={() => void save()}
          disabled={!dirty || saving}
          accessibilityRole="button"
          style={[p.saveBtn, (!dirty || saving) && { opacity: 0.55 }]}
        >
          <Text style={p.saveText}>{saving ? tsw("saving") : tsw("save")}</Text>
        </Pressable>
        {notice ? (
          <Text
            style={[p.notice, { color: notice.kind === "err" ? C.dangerInk : C.successInkGreen }]}
            accessibilityLiveRegion="polite"
          >
            {notice.text}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const p = StyleSheet.create({
  wrap: { marginTop: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.slateSurface, borderRadius: 8, padding: 12 },
  orgNote: { fontSize: 12, fontFamily: FONT.adultBold, color: C.dangerInk, lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink },
  desc: { fontSize: 12, color: C.muted, marginTop: 1 },
  track: { width: 44, height: 24, borderRadius: 12, backgroundColor: C.slateBorder, padding: 2, justifyContent: "center" },
  trackOn: { backgroundColor: C.actionBg },
  thumb: { width: 20, height: 20, borderRadius: 8, backgroundColor: C.card, alignSelf: "flex-start" },
  thumbOn: { alignSelf: "flex-end" },
  preview: { marginTop: 8, fontSize: 12, fontFamily: FONT.adultBold, color: C.muted },
  saveBtn: { borderRadius: 8, backgroundColor: C.actionBg, paddingHorizontal: 13, paddingVertical: 8 },
  saveText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  notice: { fontSize: 12, fontFamily: FONT.adultBold, flexShrink: 1 },
});

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted },
  head: { flexDirection: "row", gap: 12, marginBottom: 16 },
  headIcon: { width: 44, height: 44, borderRadius: 8, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: FONT.heading,  fontSize: 22, color: C.ink },
  sub: { fontSize: 14, color: C.muted, marginTop: 3, lineHeight: 19, fontFamily: FONT.adultRegular },
  readinessLink: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", borderWidth: 1, borderColor: C.primaryBorderSoft, backgroundColor: C.primaryWash2, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 10, marginBottom: 14 },
  readinessLinkText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.actionBg },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  cardHead: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.ink },
  cardSub: { fontSize: 12, color: C.muted, marginTop: 3, marginBottom: 6, fontFamily: FONT.adultRegular },
  seatStrip: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4, marginBottom: 4 },
  seatPill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.border, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  seatPillFull: { borderColor: C.warnBorderPeach, backgroundColor: C.warnWashPeach },
  seatRole: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.muted, textTransform: "capitalize" },
  seatCount: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.ink },
  seatBlocked: { marginTop: 12, borderWidth: 1, borderColor: C.warnBorderPeach, backgroundColor: C.warnWashPeach, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11 },
  seatBlockedText: { color: C.warnInk, fontFamily: FONT.adultBold, fontSize: 12, lineHeight: 18 },
  upgrade: { marginTop: 12, gap: 10, borderWidth: 1, borderColor: colorWithAlpha(C.teal, 0.35), backgroundColor: C.tealWash, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12 },
  upgradeText: { color: C.ink, fontFamily: FONT.adultBold, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2, marginTop: 15, marginBottom: 9 },
  role: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12 },
  roleActive: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  roleIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: C.slateBorderSoft, alignItems: "center", justifyContent: "center" },
  roleLabel: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  roleLabelActive: { color: C.actionFg },
  roleSub: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted },
  roleSubActive: { color: C.actionFg },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 14, height: 48, fontSize: 14, color: C.ink, fontFamily: FONT.adultBold },
  requiredRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 15, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12 },
  requiredLabel: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  requiredNote: { fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 16 },
  switchTrack: { width: 44, height: 24, borderRadius: 12, backgroundColor: C.slateBorder, padding: 2, justifyContent: "center" },
  switchTrackOn: { backgroundColor: C.actionBg },
  switchThumb: { width: 20, height: 20, borderRadius: 8, backgroundColor: C.card, alignSelf: "flex-start" },
  switchThumbOn: { alignSelf: "flex-end" },
  fieldError: { marginTop: 6, fontSize: 12, fontFamily: FONT.adultBold, color: C.dangerInk },
  onTeamHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 12 },
  count: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold },
  memberName: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  memberEmail: { fontSize: 12, color: C.muted },
  statusLine: { fontSize: 12, color: C.muted, fontFamily: FONT.adultBold, marginTop: 10 },
  actions: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 10 },
  remind: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.border, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 7 },
  remindDone: { borderColor: C.successBorder, backgroundColor: C.successWash },
  remindText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2 },
  remove: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.dangerInk },
});
