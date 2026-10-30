import * as React from "react";
import { View, Text, TextInput, Pressable, Switch, Share, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { LivingIEP } from "@mobile/shared";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import type { IepGoalTimelineEntry } from "@/lib/api";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { Loading, ErrorState, EmptyState, PermissionDenied, FieldError } from "@mobile/components/StateKit";
import { Avatar, Card, Tag, GradientButton, OutlineButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { getCanonicalLearnerOverview, type CanonicalLearnerOverview } from "@mobile/lib/api/iepCanonical";
import { iepCanonicalCache } from "@mobile/lib/offline";
import { IepLivingCanonical } from "@mobile/screens/IepLivingCanonical";

type TabId = "plaafp" | "goals" | "accom" | "services" | "meetings" | "sign";
const TAB_IDS: TabId[] = ["plaafp", "goals", "accom", "services", "meetings", "sign"];

type Banner = { kind: "ok" | "error"; text: string } | null;

/**
 * Native Living-IEP hub (teacher/therapist). Mirrors the web LivingIEP.tsx tabs
 * against the SAME /api/iep/* backend: PLAAFP edit, goals (+goal bank, progress
 * logging, per-goal history timeline), accommodations/modifications, services,
 * meetings + PWN, signatures, proposal agreement, amend/promote and real export
 * (server-rendered artifact fetched with the session bearer, then shared).
 * Access is enforced server-side (iep:read/iep:write + assertCanReadLearner) —
 * a learner outside the caseload renders the deny state.
 */
export function IepLiving() {
  const t = useTranslations("iep");
  const tm = useTranslations("iep.mobile");
  const tLifecycle = useTranslations("iep.lifecycle");
  const { detail, setScreen } = useApp();
  const learnerId = detail?.kind === "learner" ? detail.id : null;
  const r = useData<LivingIEP | null>(
    () => (learnerId ? api.getLivingIep(learnerId) : present<LivingIEP | null>(null)),
    [learnerId],
    null,
  );
  const teamR = useData<{ lifecycleState: string; currentVersionId: string } | null>(
    () => (learnerId ? (api.getIepTeam(learnerId) as unknown as Promise<import("@mobile/shared").Result<{ lifecycleState: string; currentVersionId: string } | null>>) : present<{ lifecycleState: string; currentVersionId: string } | null>(null)),
    [learnerId],
    null,
  );
  // Canonical-plane gate (flag-gated server-side by the /api/iep-canonical/*
  // proxy — see lib/api/iepCanonical.ts). Fired unconditionally alongside the
  // legacy reads above so a flag-OFF tenant's render timing/output is
  // untouched (byte-identical): this fetch resolves to an honest
  // IEP_CANONICAL_NOT_ENABLED / IEP_CANONICAL_NO_PLAN error for every tenant
  // that hasn't cut over, and the branch below only ever swaps to the
  // canonical view on a CONFIRMED success with a rendered version.
  const canon = useData<CanonicalLearnerOverview | null>(
    () => (learnerId ? getCanonicalLearnerOverview(learnerId) : present<CanonicalLearnerOverview | null>(null)),
    [learnerId],
    null,
  );
  // A network-shaped failure (unreachable proxy — the offline signal this
  // app has, since there is no NetInfo dependency) is distinct from a
  // definitive "not enabled for this tenant" answer: only the former falls
  // back to the last cached canonical snapshot; the latter falls straight
  // through to the legacy view below, same as any other non-cutover tenant.
  const canonOffline = canon.status === "error" && canon.error?.code === "SERVICE_UNREACHABLE";
  const [cachedCanon, setCachedCanon] = React.useState<{ payload: CanonicalLearnerOverview; cachedAt: number } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    if (canonOffline && learnerId) {
      void iepCanonicalCache.get<CanonicalLearnerOverview>(learnerId, "learner_overview").then((entry) => {
        if (!cancelled) setCachedCanon(entry);
      });
    } else {
      setCachedCanon(null);
    }
    return () => { cancelled = true; };
  }, [canonOffline, learnerId]);
  React.useEffect(() => {
    if (canon.status === "success" && canon.data?.renderedVersion && learnerId) {
      void iepCanonicalCache.put({ learnerId, kind: "learner_overview", payload: canon.data });
    }
  }, [canon.status, canon.data, learnerId]);

  const [gate, setGate] = React.useState<{ canActivate: boolean; checks: Array<{ key: string; label: string; passed: boolean; detail: string }> } | null>(null);
  const [gateOpen, setGateOpen] = React.useState(false);
  const [tab, setTab] = React.useState<TabId>("plaafp");
  const [banner, setBanner] = React.useState<Banner>(null);
  const [amending, setAmending] = React.useState(false);
  const [amendText, setAmendText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // Every successful child-record read lands in the append-only audit log —
  // the same view_iep entry the web hub writes (Phase E).
  React.useEffect(() => {
    if (r.status === "success" && r.data) {
      void api.auditLog({ action: "view_iep", subjectId: r.data.learnerId, resource: "iep" });
    }
  }, [r.status, r.data]);

  const ok = (text: string) => setBanner({ kind: "ok", text });
  const err = (text?: string) => setBanner({ kind: "error", text: text ?? t("toast.saveError") });

  const onExport = async () => {
    if (!learnerId || busy) return;
    setBusy(true);
    const res = await api.exportIep(learnerId);
    if (res.status !== "success" || !res.data?.url) { err(); setBusy(false); return; }
    try {
      // The export route is auth-gated; Linking.openURL can't carry the bearer,
      // so fetch the real artifact with the session headers, then hand the
      // document to the OS share sheet (mail/files/print).
      const resp = await fetch(apiUrl(res.data.url), { headers: authHeaders() });
      if (!resp.ok) throw new Error(`export_${resp.status}`);
      const html = await resp.text();
      const plain = html
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      await Share.share({ title: res.data.filename, message: plain });
      ok(t("toast.exported"));
    } catch {
      err();
    }
    setBusy(false);
  };

  const onAmend = async () => {
    const summary = amendText.trim();
    if (!learnerId || !summary || busy) return;
    setBusy(true);
    const res = await api.amendIep(learnerId, summary);
    setBusy(false);
    if (res.status === "success") { ok(t("toast.amendStarted")); setAmending(false); setAmendText(""); r.reload(); }
    else err(res.error?.message);
  };

  const onToggleGate = async () => {
    if (!learnerId || busy) return;
    if (gateOpen) { setGateOpen(false); return; }
    setBusy(true);
    const res = await api.getActivationGate(learnerId);
    setBusy(false);
    if (res.status === "success" && res.data) { setGate(res.data); setGateOpen(true); }
    else err(t("activation.loadError"));
  };

  const onActivate = async () => {
    if (!learnerId || busy || !gate?.canActivate) return;
    setBusy(true);
    const res = await api.activateIep(learnerId);
    setBusy(false);
    if (res.status === "success" && res.data?.activated) {
      ok(t("activation.activated"));
      setGateOpen(false);
      r.reload();
      teamR.reload();
    } else {
      const failures = res.status === "success" ? res.data?.report?.checks?.filter((c) => !c.passed) ?? [] : [];
      if (failures.length > 0) setGate(res.data!.report as never);
      err(res.status === "success" ? t("activation.blockedNote") : res.error?.message);
    }
  };

  if (!learnerId) {
    return (
      <View>
        <EmptyState title={t("states.denyTitle")} body={tm("noLearner")} />
        <OutlineButton label={t("back")} onPress={() => setScreen("iep")} />
      </View>
    );
  }
  if (r.status === "loading") return <Loading />;
  if (r.status === "error") return <ErrorState onRetry={r.reload} />;
  const iep = r.data;
  if (!iep) return <PermissionDenied title={t("states.denyTitle")} body={t("states.denyBody")} />;

  // Canonical plane takes over ONLY on a confirmed success with a rendered
  // version. Every other canon outcome — still loading, IEP_CANONICAL_NOT_
  // ENABLED, IEP_CANONICAL_NO_PLAN, or offline with nothing cached yet —
  // falls straight through to the legacy view below, UNCHANGED: a flag-off
  // tenant never sees this branch evaluate true, so its render is
  // byte-identical to the pre-canonical behavior.
  if (canon.status === "success" && canon.data?.renderedVersion) {
    return <View testID="iep-living-root"><IepLivingCanonical overview={canon.data} reload={canon.reload} /></View>;
  }
  if (canonOffline && cachedCanon) {
    return <View testID="iep-living-root"><IepLivingCanonical overview={cachedCanon.payload} offline dataAsOfMs={cachedCanon.cachedAt} reload={canon.reload} /></View>;
  }

  const statusKey = iep.status === "active" || iep.status === "draft" || iep.status === "archived" ? iep.status : "active";
  // Canonical ADR-0010 lifecycle from the team read; falls back to the coarse
  // legacy status and NEVER coerces an unknown state to Active.
  const lifecycle = teamR.status === "success" ? teamR.data?.lifecycleState ?? null : null;
  const lifecycleLabel = lifecycle
    ? (["evidence_collecting","ready_for_generation","generating","generation_failed","draft","team_review","changes_requested","approval_pending","signature_pending","approved","active","amendment_proposed","amendment_review","superseded","archived"].includes(lifecycle)
        ? tLifecycle(lifecycle as never)
        : lifecycle.replace(/_/g, " "))
    : null;

  return (
    <View testID="iep-living-root">
      <Pressable onPress={() => setScreen("iep")} accessibilityRole="button" accessibilityLabel={t("back")} style={s.backRow}>
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.slateMuted} /></View>
        <Text style={s.backText}>{t("back")}</Text>
      </Pressable>

      <View style={s.headRow}>
        <Avatar text={iep.initials} bg={iep.avatarColor} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.title} numberOfLines={1}>{iep.learnerName} · {t("iepSuffix")}</Text>
          <Text style={s.sub} numberOfLines={2}>{t("subtitle", { grade: iep.grade, cm: iep.caseManager, date: iep.nextReview })}</Text>
        </View>
      </View>
      <View style={s.badgeRow}>
        <Tag
          label={lifecycleLabel ?? t(`statusBadge.${statusKey}`, { year: iep.schoolYear })}
          tone={(lifecycle ?? statusKey) === "active" ? "info" : lifecycle === "generation_failed" || lifecycle === "changes_requested" ? undefined : "warn"}
        />
        <Tag label={t("reviewBadge", { n: iep.reviewInDays })} tone="warn" />
        <Tag label={`${iep.completeness.pct}%`} tone="ok" />
      </View>

      {banner ? (
        <View style={[s.banner, banner.kind === "error" ? s.bannerErr : null]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, banner.kind === "error" ? s.bannerTextErr : null]}>{banner.text}</Text>
        </View>
      ) : null}

      <View style={s.actionRow}>
        <OutlineButton label={t("exportPdf")} icon="↗" onPress={onExport} style={{ flexGrow: 1 }} />
        {statusKey === "draft" ? (
          <OutlineButton label={gateOpen ? t("activation.hide") : t("activation.checklist")} tint={C.teal} onPress={onToggleGate} style={{ flexGrow: 1 }} />
        ) : null}
        <GradientButton label={t("amend")} onPress={() => setAmending((v) => !v)} style={{ flexGrow: 1 }} />
      </View>

      {gateOpen && gate ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={s.cardHead}>{t("activation.checklist")}</Text>
          {gate.checks.map((c) => (
            <Text key={c.key} style={{ fontSize: 13, lineHeight: 20, color: c.passed ? C.teal : C.slateMuted, marginBottom: 2 }}>
              {c.passed ? "✓" : "○"} {c.label} — {c.detail}
            </Text>
          ))}
          {gate.canActivate ? (
            <GradientButton label={t("activation.activate")} onPress={onActivate} style={{ marginTop: 10 }} />
          ) : (
            <Text style={{ fontSize: 12.5, color: C.slateMuted, marginTop: 8 }}>{t("activation.blockedNote")}</Text>
          )}
        </Card>
      ) : null}

      {amending ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={s.cardHead}>{t("amend")}</Text>
          <TextInput
            value={amendText}
            onChangeText={setAmendText}
            multiline
            editable={!busy}
            placeholder={t("meetings.pwnBody")}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("amend")}
            style={s.inputMulti}
          />
          <View style={{ marginTop: 10 }}>
            <GradientButton label={busy ? "…" : t("amend")} onPress={onAmend} />
          </View>
        </Card>
      ) : null}

      <ProposalBanner iep={iep} onDone={r.reload} onDiscuss={() => setTab("meetings")} onError={err} />

      <View style={s.tabRow} accessibilityRole="tablist">
        {TAB_IDS.map((id) => {
          const active = tab === id;
          return (
            <Pressable
              key={id}
              onPress={() => setTab(id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(`tabs.${id}`)}
              style={[s.tabChip, active && s.tabChipActive]}
            >
              <Text style={[s.tabText, active && s.tabTextActive]}>{t(`tabs.${id}`)}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === "plaafp" ? <PlaafpTab iep={iep} onOk={ok} onErr={err} reload={r.reload} /> : null}
      {tab === "goals" ? <GoalsTab iep={iep} onOk={ok} onErr={err} reload={r.reload} /> : null}
      {tab === "accom" ? <AccomTab iep={iep} onOk={ok} onErr={err} reload={r.reload} /> : null}
      {tab === "services" ? <ServicesTab iep={iep} /> : null}
      {tab === "meetings" ? <MeetingsTab iep={iep} onOk={ok} onErr={err} reload={r.reload} /> : null}
      {tab === "sign" ? <SignTab iep={iep} onOk={ok} onErr={err} reload={r.reload} /> : null}
    </View>
  );
}

/* ------------------------- proposal (team N-of-M) ------------------------- */
function ProposalBanner({ iep, onDone, onDiscuss, onError }: { iep: LivingIEP; onDone: () => void; onDiscuss: () => void; onError: (m?: string) => void }) {
  const t = useTranslations("iep");
  const proposal = iep.proposal;
  const [agreed, setAgreed] = React.useState(proposal?.agreed ?? 0);
  const [done, setDone] = React.useState(proposal?.status === "agreed");
  const [busy, setBusy] = React.useState(false);
  if (!proposal) return null;

  const [recordedNote, setRecordedNote] = React.useState(false);
  const onAgree = async () => {
    if (busy) return;
    setBusy(true);
    const res = await api.agreeProposal(iep.learnerId, proposal.id);
    void api.auditLog({ action: "agree_proposal", subjectId: iep.learnerId, resource: `iep/proposal/${proposal.id}` });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setAgreed(res.data.agreed);
      // Only a server-confirmed APPLY completes the banner; a recorded decision
      // that still awaits the rest of the policy chain says so honestly.
      if (res.data.applied) { setDone(true); onDone(); }
      else setRecordedNote(true);
    } else onError(res.error?.message);
  };

  if (done) {
    return (
      <View style={s.agreedCard} accessibilityLiveRegion="polite">
        <Icon name="check" size={16} color={C.teal} strokeWidth={2.6} />
        <Text style={s.agreedText}>{t("agreedDone")}</Text>
      </View>
    );
  }
  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.proposalEyebrow}>{t("proposal.eyebrow")}</Text>
      <Text style={s.proposalTitle}>{proposal.title}</Text>
      <Text style={s.proposalBody}>{proposal.rationale}</Text>
      {recordedNote ? <Text style={{ fontSize: 12.5, color: C.slateMuted, marginBottom: 6 }}>{t("proposal.recorded")}</Text> : null}
      <View style={s.proposalRow}>
        <Text style={s.proposalCount}>{t("proposal.agreeCount", { n: agreed, m: proposal.needed })}</Text>
        <Pressable onPress={onAgree} disabled={busy} accessibilityRole="button" accessibilityLabel={t("proposal.agree")} style={s.miniPrimary}>
          <Text style={s.miniPrimaryText}>{t("proposal.agree")}</Text>
        </Pressable>
        <Pressable onPress={onDiscuss} accessibilityRole="button" accessibilityLabel={t("proposal.discuss")} style={s.miniBtn}>
          <Text style={s.miniBtnText}>{t("proposal.discuss")}</Text>
        </Pressable>
      </View>
    </Card>
  );
}

/* -------------------------------- PLAAFP -------------------------------- */
function PlaafpTab({ iep, onOk, onErr, reload }: TabProps) {
  const t = useTranslations("iep");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const save = async () => {
    if (!editingId || !text.trim() || busy) return;
    setBusy(true);
    const res = await api.editIepPlaafp(iep.learnerId, editingId, text.trim());
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.plaafpSaved")); setEditingId(null); reload(); }
    else onErr(res.error?.message);
  };

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <Text style={s.cardHead}>{t("plaafp.completeness")}</Text>
        <Text style={s.bigStat}>{iep.completeness.pct}%</Text>
        <Text style={s.mutedNote}>{t("plaafp.completenessNote", { complete: iep.completeness.complete, total: iep.completeness.total })}</Text>
      </Card>
      <Card>
        <Text style={s.cardHead}>{t("plaafp.eligibility")}</Text>
        <KvRow k={t("plaafp.primary")} v={iep.eligibility.primary} />
        <KvRow k={t("plaafp.secondary")} v={iep.eligibility.secondary} />
        <KvRow k={t("plaafp.reevalDue")} v={iep.eligibility.reevalDue} />
      </Card>
      {iep.plaafp.map((p) => (
        <Card key={p.id}>
          <View style={s.rowBetween}>
            <Text style={s.cardHead}>{p.area}</Text>
            <Pressable
              onPress={() => { setEditingId(editingId === p.id ? null : p.id); setText(p.text); }}
              accessibilityRole="button"
              accessibilityLabel={`${t("plaafp.edit")} · ${p.area}`}
            >
              <Text style={s.linkText}>{t("plaafp.edit")}</Text>
            </Pressable>
          </View>
          <Text style={s.bodyText}>{p.text}</Text>
          {p.evidence.length > 0 ? (
            <View style={s.chipWrap}>
              {p.evidence.map((e) => <Tag key={e} label={e} tone="info" />)}
            </View>
          ) : null}
          {editingId === p.id ? (
            <View style={{ marginTop: 10 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                editable={!busy}
                accessibilityLabel={`${t("plaafp.edit")} · ${p.area}`}
                placeholder={p.area}
                placeholderTextColor={C.muted}
                style={s.inputMulti}
              />
              <View style={{ marginTop: 10 }}>
                <GradientButton label={t("plaafp.edit")} onPress={save} />
              </View>
            </View>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

/* --------------------------------- goals --------------------------------- */
function GoalsTab({ iep, onOk, onErr, reload }: TabProps) {
  const t = useTranslations("iep");
  const [bankOpen, setBankOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const addSuggested = async () => {
    if (busy) return;
    const first = iep.learnerName.split(" ")[0];
    setBusy(true);
    const res = await api.addIepGoal(iep.learnerId, {
      domain: t("banner.title"),
      standard: "AIVO",
      text: `Given targeted support, ${first} will make measurable progress toward this AIVO-suggested goal, demonstrating mastery across 3 of 4 consecutive probes.`,
    });
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.goalAdded")); reload(); }
    else onErr(res.error?.message);
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={s.actionRow}>
        <GradientButton label={t("goals.addSuggested")} onPress={addSuggested} style={{ flexGrow: 1 }} />
        <OutlineButton label={t("goals.addFromBank")} onPress={() => setBankOpen((v) => !v)} style={{ flexGrow: 1 }} />
      </View>
      {bankOpen ? <GoalBankPanel iep={iep} onOk={onOk} onErr={onErr} reload={reload} onClose={() => setBankOpen(false)} /> : null}
      {iep.goals.map((g) => <GoalCard key={g.id} iep={iep} goalId={g.id} onOk={onOk} onErr={onErr} reload={reload} />)}
    </View>
  );
}

function GoalBankPanel({ iep, onOk, onErr, reload, onClose }: TabProps & { onClose: () => void }) {
  const t = useTranslations("iep");
  const bank = useData(() => api.listGoalBank(), [], []);
  const [addedIds, setAddedIds] = React.useState<Set<string>>(new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const add = async (id: string, domain: string, standard: string, text: string) => {
    if (busyId) return;
    setBusyId(id);
    const res = await api.addIepGoal(iep.learnerId, { domain, standard, text, goalBankId: id });
    setBusyId(null);
    if (res.status === "success") {
      setAddedIds((prev) => new Set(prev).add(id));
      void api.auditLog({ action: "add_goal", subjectId: iep.learnerId, resource: `goalbank/${id}` });
      onOk(t("toast.goalAdded"));
      reload();
    } else onErr(res.error?.message);
  };

  return (
    <Card>
      <View style={s.rowBetween}>
        <Text style={s.cardHead}>{t("goals.bankTitle")}</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("goals.close")}>
          <Text style={s.linkText}>{t("goals.close")}</Text>
        </Pressable>
      </View>
      {bank.status === "loading" ? <Loading /> : null}
      {bank.status === "error" ? <ErrorState onRetry={bank.reload} /> : null}
      {bank.status === "success" ? (
        <View style={{ gap: 10 }}>
          {(bank.data ?? []).map((b) => {
            const added = addedIds.has(b.id);
            return (
              <View key={b.id} style={s.bankItem}>
                <View style={s.chipWrap}>
                  <Tag label={b.domain} tone="info" />
                  <Tag label={b.standard} tone="ok" />
                </View>
                <Text style={s.bodyText}>{b.text}</Text>
                <Pressable
                  onPress={() => add(b.id, b.domain, b.standard, b.text)}
                  disabled={added || busyId === b.id}
                  accessibilityRole="button"
                  accessibilityLabel={added ? t("goals.added") : `${t("goals.addToIep")}: ${b.text}`}
                  style={[s.miniPrimary, added && { backgroundColor: C.green }]}
                >
                  <Text style={s.miniPrimaryText}>{added ? t("goals.added") : t("goals.addToIep")}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}

const GOAL_TINT: Record<string, string> = { on_track: C.green, monitor: C.warnInkStrong, off_track: C.badge };

function GoalCard({ iep, goalId, onOk, onErr, reload }: TabProps & { goalId: string }) {
  const t = useTranslations("iep");
  const tm = useTranslations("iep.mobile");
  const g = iep.goals.find((x) => x.id === goalId);
  const [logging, setLogging] = React.useState(false);
  const [score, setScore] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [history, setHistory] = React.useState<{ status: "closed" | "loading" | "error" | "open"; entries: IepGoalTimelineEntry[] }>({ status: "closed", entries: [] });
  if (!g) return null;
  const tint = GOAL_TINT[g.statusKind] ?? C.primary;

  const log = async () => {
    const value = Number(score);
    if (busy || score.trim() === "" || Number.isNaN(value)) return;
    setBusy(true);
    const res = await api.logIepGoalProgress(iep.learnerId, g.id, value, note.trim() || undefined);
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.logged")); setLogging(false); setScore(""); setNote(""); reload(); }
    else onErr(res.error?.message);
  };

  const toggleHistory = async () => {
    if (history.status === "open" || history.status === "error") { setHistory({ status: "closed", entries: [] }); return; }
    setHistory({ status: "loading", entries: [] });
    const res = await api.getIepGoalTimeline(iep.learnerId, g.id);
    if (res.status === "success") setHistory({ status: "open", entries: res.data ?? [] });
    else { setHistory({ status: "error", entries: [] }); onErr(res.error?.message); }
  };

  return (
    <Card>
      <View style={s.chipWrap}>
        <Tag label={g.domain} tone="info" />
        <Tag label={g.standard} tone="ok" />
        <Tag label={g.status} tone={g.statusKind === "on_track" ? "ok" : "warn"} />
      </View>
      <Text style={s.goalText}>{g.text}</Text>
      <View style={s.goalPctRow}>
        <Text style={[s.goalPct, { color: tint }]}>{g.pct}%</Text>
        <Text style={s.mutedNote}>{t("goals.toMastery")}</Text>
      </View>
      <View style={s.meter} accessibilityLabel={`${g.pct}% ${t("goals.toMastery")}`}>
        <View style={[s.meterFill, { width: `${Math.max(0, Math.min(100, g.pct))}%`, backgroundColor: tint }]} />
      </View>
      <KvRow k={t("goals.baseline")} v={g.baseline} />
      <KvRow k={t("goals.target")} v={g.target} />
      <KvRow k={t("goals.measure")} v={g.measure} />
      <KvRow k={t("goals.probes")} v={g.probes} />
      <View style={[s.actionRow, { marginTop: 10, marginBottom: 0 }]}>
        <Pressable onPress={() => setLogging((v) => !v)} accessibilityRole="button" accessibilityLabel={`${t("goals.logProgress")}: ${g.domain}`} style={s.miniBtn}>
          <Text style={s.miniBtnText}>{t("goals.logProgress")}</Text>
        </Pressable>
        <Pressable onPress={toggleHistory} accessibilityRole="button" accessibilityLabel={`${tm("history")}: ${g.domain}`} style={s.miniBtn}>
          <Text style={s.miniBtnText}>{tm("history")}</Text>
        </Pressable>
      </View>
      {logging ? (
        <View style={{ marginTop: 10, gap: 8 }}>
          <TextInput
            value={score}
            onChangeText={setScore}
            keyboardType="numeric"
            editable={!busy}
            placeholder={t("goals.measure")}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("goals.measure")}
            style={s.input}
          />
          <TextInput
            value={note}
            onChangeText={setNote}
            editable={!busy}
            placeholder={t("goals.logNote")}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("goals.logNote")}
            style={s.input}
          />
          <GradientButton label={t("goals.logProgress")} onPress={log} />
        </View>
      ) : null}
      {history.status === "loading" ? <Loading /> : null}
      {history.status === "open" ? (
        <View style={{ marginTop: 10, gap: 6 }}>
          {history.entries.length === 0 ? <Text style={s.mutedNote}>{tm("historyEmpty")}</Text> : null}
          {history.entries.map((e, i) => (
            <View key={`${e.observedAt}-${i}`} style={s.historyRow}>
              <Tag label={e.source} tone="info" />
              <Text style={s.historyValue}>{e.value}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                {e.note ? <Text style={s.mutedNote} numberOfLines={2}>{e.note}</Text> : null}
                <Text style={s.historyDate}>{new Date(e.observedAt).toLocaleDateString()}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/* ----------------------------- accommodations ----------------------------- */
function AccomTab({ iep, onOk, onErr, reload }: TabProps) {
  const t = useTranslations("iep");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const add = async () => {
    const value = name.trim();
    if (!value || busy) return;
    setBusy(true);
    const res = await api.addIepAccommodation(iep.learnerId, { name: value, detail: t("accom.addDetail") });
    setBusy(false);
    if (res.status === "success") { setName(""); onOk(t("toast.accomAdded")); reload(); }
    else onErr(res.error?.message);
  };

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <Text style={s.cardHead}>{t("accom.title")}</Text>
        <Text style={s.mutedNote}>{t("accom.subtitle", { name: iep.learnerName.split(" ")[0] })}</Text>
        <View style={{ marginTop: 8 }}>
          {iep.accommodations.map((a) => <AccomRow key={a.id} iep={iep} accomId={a.id} onOk={onOk} onErr={onErr} reload={reload} />)}
        </View>
        <TextInput
          value={name}
          onChangeText={setName}
          editable={!busy}
          placeholder={t("accom.placeholder")}
          placeholderTextColor={C.muted}
          accessibilityLabel={t("accom.add")}
          style={[s.input, { marginTop: 10 }]}
        />
        <View style={{ marginTop: 10 }}>
          <GradientButton label={t("accom.add")} onPress={add} />
        </View>
      </Card>
      <Card>
        <Text style={s.cardHead}>{t("accom.modifications")}</Text>
        <Text style={s.mutedNote}>{t("accom.modSubtitle")}</Text>
        <View style={{ marginTop: 8, gap: 6 }}>
          {iep.modifications.map((m) => (
            <View key={m} style={s.modRow}>
              <View style={s.dot} />
              <Text style={s.bodyText}>{m}</Text>
            </View>
          ))}
        </View>
      </Card>
      <View style={s.warnCard}>
        <Text style={s.warnTitle}>{t("accom.stateTitle")}</Text>
        <Text style={s.warnBody}>{t("accom.stateNote")}</Text>
      </View>
    </View>
  );
}

function AccomRow({ iep, accomId, onOk, onErr, reload }: TabProps & { accomId: string }) {
  const t = useTranslations("iep");
  const a = iep.accommodations.find((x) => x.id === accomId);
  const [on, setOn] = React.useState(a?.enabled ?? false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { setOn(a?.enabled ?? false); }, [a?.enabled]);
  if (!a) return null;

  const toggle = async (next: boolean) => {
    if (busy) return;
    setOn(next); // optimistic; reverted on failure
    setBusy(true);
    const res = await api.toggleIepAccommodation(iep.learnerId, a.id, next);
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.accomToggled")); reload(); }
    else { setOn(!next); onErr(res.error?.message); }
  };

  return (
    <View style={s.accomRow}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.itemTitle}>{a.name}</Text>
        <Text style={s.mutedNote}>{a.detail}</Text>
      </View>
      <Switch
        value={on}
        disabled={busy}
        onValueChange={toggle}
        accessibilityLabel={a.name}
        trackColor={{ true: C.primary, false: C.slateBorderStrong }}
      />
    </View>
  );
}

/* -------------------------------- services -------------------------------- */
function ServicesTab({ iep }: { iep: LivingIEP }) {
  const t = useTranslations("iep");
  const sum = iep.serviceSummary;
  return (
    <View style={{ gap: 12 }}>
      <View style={s.kpiGrid}>
        <KpiTile label={t("services.minutesPerWeek")} value={String(sum.minutesPerWeek)} color={C.primary} />
        <KpiTile label={t("services.delivered")} value={`${sum.deliveredPct}%`} color={C.green} />
        <KpiTile label={t("services.providers")} value={String(sum.providers)} color={C.blue} />
        <KpiTile label={t("services.medicaid")} value={sum.medicaid} color={C.amber} />
      </View>
      <Card>
        <Text style={s.cardHead}>{t("services.tableTitle")}</Text>
        {iep.services.map((x) => (
          <View key={x.id} style={s.serviceRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.itemTitle}>{x.name}</Text>
              <Text style={s.mutedNote} numberOfLines={2}>{x.freq} · {x.setting} · {x.provider}</Text>
            </View>
            <Tag label={`${x.deliveredPct}%`} tone={x.deliveredPct >= 90 ? "ok" : "warn"} />
          </View>
        ))}
      </Card>
    </View>
  );
}

function KpiTile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={s.kpiTile}>
      <Text style={s.kpiLabel} numberOfLines={2}>{label}</Text>
      <Text style={[s.kpiValue, { color }]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

/* -------------------------------- meetings -------------------------------- */
function MeetingsTab({ iep, onOk, onErr, reload }: TabProps) {
  const t = useTranslations("iep");
  const tm = useTranslations("iep.mobile");
  const [scheduling, setScheduling] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const schedule = async () => {
    if (busy) return;
    setFieldError(null);
    const when = new Date(date.trim());
    if (!title.trim() || date.trim() === "" || Number.isNaN(when.getTime())) {
      setFieldError(tm("dateHint"));
      return;
    }
    setBusy(true);
    const res = await api.scheduleIepMeeting(iep.learnerId, { title: title.trim(), scheduledFor: when.toISOString() });
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.scheduled")); setScheduling(false); setTitle(""); setDate(""); reload(); }
    else onErr(res.error?.message);
  };

  const pwn = async () => {
    if (busy) return;
    setBusy(true);
    const res = await api.generatePwn(iep.learnerId);
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.pwnGenerated")); reload(); }
    else onErr(res.error?.message);
  };

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={s.rowBetween}>
          <Text style={s.cardHead}>{t("meetings.title")}</Text>
          <Pressable onPress={() => setScheduling((v) => !v)} accessibilityRole="button" accessibilityLabel={t("meetings.schedule")}>
            <Text style={s.linkText}>{t("meetings.schedule")}</Text>
          </Pressable>
        </View>
        {scheduling ? (
          <View style={{ gap: 8, marginBottom: 10 }}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              editable={!busy}
              placeholder={t("meetings.title")}
              placeholderTextColor={C.muted}
              accessibilityLabel={t("meetings.title")}
              style={s.input}
            />
            <TextInput
              value={date}
              onChangeText={setDate}
              editable={!busy}
              placeholder={tm("dateHint")}
              placeholderTextColor={C.muted}
              accessibilityLabel={tm("dateHint")}
              style={s.input}
            />
            {fieldError ? <FieldError>{fieldError}</FieldError> : null}
            <GradientButton label={t("meetings.schedule")} onPress={schedule} />
          </View>
        ) : null}
        {iep.meetings.map((m) => (
          <View key={m.id} style={s.meetingRow}>
            <View style={s.meetingDate}>
              <Text style={s.meetingMon}>{m.mon}</Text>
              <Text style={s.meetingDay}>{m.day}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.itemTitle}>{m.title}</Text>
              <Text style={s.mutedNote} numberOfLines={2}>{m.detail}</Text>
            </View>
            <Tag label={m.tag} tone={m.tagKind === "complete" ? "ok" : m.tagKind === "upcoming" ? "info" : undefined} />
          </View>
        ))}
      </Card>
      <Card>
        <Text style={s.cardHead}>{t("meetings.pwnTitle")}</Text>
        <Text style={s.mutedNote}>{t("meetings.pwnBody")}</Text>
        <View style={{ marginTop: 10 }}>
          <OutlineButton label={t("meetings.pwnCta")} onPress={pwn} />
        </View>
      </Card>
      <Card>
        <Text style={s.cardHead}>{t("meetings.complianceTitle")}</Text>
        <ComplianceRow ok label={t("meetings.c1")} />
        <ComplianceRow ok label={t("meetings.c2")} />
        <ComplianceRow label={t("meetings.c3")} />
      </Card>
    </View>
  );
}

function ComplianceRow({ ok, label }: { ok?: boolean; label: string }) {
  return (
    <View style={s.complianceRow}>
      <Icon name={ok ? "check" : "shield"} size={14} color={ok ? C.teal : C.amber} strokeWidth={2.6} />
      <Text style={s.bodyText}>{label}</Text>
    </View>
  );
}

/* ------------------------------- signatures ------------------------------- */
function SignTab({ iep, onOk, onErr, reload }: TabProps) {
  const t = useTranslations("iep");
  const signedCount = iep.signers.filter((x) => x.signed).length;
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={s.rowBetween}>
          <Text style={s.cardHead}>{t("sign.title")}</Text>
          <Tag label={t("sign.count", { signed: signedCount, total: iep.signers.length })} tone="warn" />
        </View>
        <Text style={s.mutedNote}>{t("sign.body")}</Text>
        <View style={{ marginTop: 10 }}>
          {iep.signers.map((sg) => <SignerRow key={sg.id} iep={iep} signerId={sg.id} onOk={onOk} onErr={onErr} reload={reload} />)}
        </View>
      </Card>
      <View style={s.infoCard}>
        <Icon name="lock" size={16} color={C.blue} />
        <Text style={s.infoText}>{t("sign.legal", { langs: iep.signLangs })}</Text>
      </View>
    </View>
  );
}

function SignerRow({ iep, signerId, onOk, onErr, reload }: TabProps & { signerId: string }) {
  const t = useTranslations("iep");
  const sg = iep.signers.find((x) => x.id === signerId);
  const [signing, setSigning] = React.useState(false);
  const [typedName, setTypedName] = React.useState(sg?.name ?? "");
  const [consented, setConsented] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  if (!sg) return null;

  const sign = async () => {
    if (busy || !typedName.trim() || !consented) return;
    setBusy(true);
    const res = await api.captureIepSignature(iep.learnerId, sg.id, typedName.trim(), t("sign.consent"));
    setBusy(false);
    if (res.status === "success") { onOk(t("toast.sigRequested")); setSigning(false); reload(); }
    else onErr(res.error?.message);
  };

  return (
    <View style={s.signerBlock}>
      <View style={s.signerRow}>
        <Avatar text={sg.initials} bg={sg.avatarColor} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.itemTitle}>{sg.name}</Text>
          <Text style={s.mutedNote}>{sg.role}</Text>
        </View>
        {sg.signed ? (
          <View style={{ alignItems: "flex-end" }}>
            <Tag label={t("sign.signed")} tone="ok" />
            {sg.date ? <Text style={s.historyDate}>{sg.date}</Text> : null}
          </View>
        ) : (
          <Pressable
            onPress={() => setSigning((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={`${t("sign.request")}: ${sg.name}`}
            style={s.miniPrimary}
          >
            <Text style={s.miniPrimaryText}>{t("sign.request")}</Text>
          </Pressable>
        )}
      </View>
      {signing && !sg.signed ? (
        <View style={{ marginTop: 8, gap: 8 }}>
          <Text style={s.mutedNote}>{t("sign.captureBody")}</Text>
          <TextInput
            value={typedName}
            onChangeText={setTypedName}
            editable={!busy}
            placeholder={t("sign.typedNamePlaceholder")}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("sign.typedNamePlaceholder")}
            style={s.input}
          />
          <Pressable
            onPress={() => setConsented((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consented }}
            accessibilityLabel={t("sign.consent")}
            style={s.consentRow}
          >
            <View style={[s.checkbox, consented && s.checkboxOn]}>
              {consented ? <Icon name="check" size={12} color="#fff" strokeWidth={3} /> : null}
            </View>
            <Text style={[s.bodyText, { flex: 1 }]}>{t("sign.consent")}</Text>
          </Pressable>
          <GradientButton testID={sg.signed ? "iep-review-signed" : "iep-review-sign"} label={t("sign.sign")} onPress={sign} />
        </View>
      ) : null}
    </View>
  );
}

/* --------------------------------- shared --------------------------------- */
interface TabProps { iep: LivingIEP; onOk: (m: string) => void; onErr: (m?: string) => void; reload: () => void }

function KvRow({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.kvRow}>
      <Text style={s.kvKey}>{k}</Text>
      <Text style={s.kvVal} numberOfLines={2}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  backRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10, alignSelf: "flex-start" },
  backText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  headRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink },
  sub: { fontSize: 12.5, color: C.muted, marginTop: 2, lineHeight: 17 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  bannerErr: { backgroundColor: C.dangerWashWarm, borderColor: C.dangerBorderStrong },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13 },
  bannerTextErr: { color: C.dangerInkDeep },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 14 },
  tabChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  tabChipActive: { borderColor: C.primary, backgroundColor: C.primary },
  tabText: { fontWeight: "800", fontSize: 12, color: C.muted },
  tabTextActive: { color: C.white },
  cardHead: { fontWeight: "800", fontSize: 14, color: C.ink2, marginBottom: 6 },
  bigStat: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.green },
  mutedNote: { fontSize: 12.5, color: C.muted, lineHeight: 18 },
  bodyText: { fontSize: 13.5, color: C.ink2, fontWeight: "600", lineHeight: 19 },
  linkText: { color: C.primary, fontWeight: "800", fontSize: 12.5 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: C.ink, fontWeight: "600" },
  inputMulti: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, minHeight: 90, fontSize: 14, color: C.ink, fontWeight: "600", textAlignVertical: "top" },
  proposalEyebrow: { fontSize: 10.5, fontWeight: "800", color: C.primary, letterSpacing: 0.6, textTransform: "uppercase" },
  proposalTitle: { fontWeight: "800", fontSize: 14, color: C.ink, marginTop: 3 },
  proposalBody: { fontSize: 12.5, color: C.muted, marginTop: 2, lineHeight: 18 },
  proposalRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 10 },
  proposalCount: { fontSize: 12, fontWeight: "700", color: C.slateMuted },
  agreedCard: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  agreedText: { flex: 1, color: C.successInkDeep, fontWeight: "700", fontSize: 12.5, lineHeight: 17 },
  miniBtn: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  miniBtnText: { color: C.ink2, fontWeight: "800", fontSize: 12 },
  miniPrimary: { backgroundColor: C.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  miniPrimaryText: { color: C.white, fontWeight: "800", fontSize: 12 },
  bankItem: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, gap: 6 },
  goalText: { fontSize: 14, color: C.ink, fontWeight: "700", lineHeight: 20, marginTop: 2 },
  goalPctRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 8 },
  goalPct: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22 },
  meter: { height: 8, borderRadius: 999, backgroundColor: C.slateBorderSoft, overflow: "hidden", marginVertical: 8 },
  meterFill: { height: "100%", borderRadius: 999 },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  historyValue: { fontWeight: "800", fontSize: 13, color: C.ink, minWidth: 28 },
  historyDate: { fontSize: 11, color: C.muted },
  accomRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.divider },
  itemTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  modRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.primary },
  warnCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: RADIUS.lg, padding: 14 },
  warnTitle: { color: C.warnInk, fontWeight: "800", fontSize: 13, marginBottom: 4 },
  warnBody: { color: C.warnInkOlive, fontSize: 12.5, lineHeight: 18 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpiTile: { flexBasis: "47%", flexGrow: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 12 },
  kpiLabel: { fontSize: 11, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, marginTop: 2 },
  serviceRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.divider },
  meetingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.divider },
  meetingDate: { width: 44, alignItems: "center" },
  meetingMon: { fontSize: 10, fontWeight: "800", color: C.muted, textTransform: "uppercase" },
  meetingDay: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.ink },
  complianceRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  infoCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.infoWash, borderWidth: 1, borderColor: C.infoWashStrong, borderRadius: RADIUS.lg, padding: 14 },
  infoText: { flex: 1, color: C.infoInkDeep, fontSize: 12.5, lineHeight: 18, fontWeight: "600" },
  signerBlock: { borderBottomWidth: 1, borderBottomColor: C.divider, paddingVertical: 8 },
  signerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  consentRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: C.borderSoft, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: C.primary, borderColor: C.primary },
  kvRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 3 },
  kvKey: { fontSize: 12.5, color: C.muted, fontWeight: "700" },
  kvVal: { fontSize: 12.5, color: C.ink, fontWeight: "700", flexShrink: 1, textAlign: "right" },
});
