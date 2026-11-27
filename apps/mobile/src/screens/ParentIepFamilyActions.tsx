/**
 * Native guardian signing and family requests on the canonical family IEP
 * screen — the same B06 contracts the web family pages use:
 *  - `GET /versions/:id/family-signature-status` (caller-scoped line), then
 *    `POST /versions/:id/signatures` bound to EXACTLY the served
 *    `contentHash`, then a re-read that must show the new receipt. A hash
 *    mismatch / not-signable answer re-reads instead of retrying. Signing is
 *    not consent and never sends `consentEstablishing`.
 *  - `GET/POST /learners/:id/family-requests` (one `clientRequestId` per
 *    draft, kept across retries) and `GET /family-requests/:id` with
 *    reply / withdraw sending `expectedVersion`; a 409 re-reads.
 * Offline, both stay read-only and say so — nothing is queued as if sent.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { Card } from "@mobile/components/ui";
import { IepWritingAssist } from "../components/IepWritingAssist";
import { Loading, ErrorState } from "@mobile/components/StateKit";
import { useData } from "@mobile/useData";
import { isPermissionDenied } from "@/components/family-iep/decide/shared";
import { createVersionSignature } from "@/components/staff-iep/decide/canonicalWire";
import {
  createFamilyRequest,
  getFamilyProgressReport,
  getFamilyRequest,
  getFamilySignatureStatus,
  isOpenFamilyRequestState,
  listFamilyRequests,
  newClientRequestId,
  transitionFamilyRequest,
  acknowledgeFamilyProgressReport,
  listFamilyProgressReports,
  type FamilyProgressReportDetailWire,
  type FamilyProgressReportSummaryWire,
  type FamilyRequestAction,
  type FamilyRequestDetailWire,
  type FamilyRequestTopic,
  type FamilyRequestWire,
  type FamilySignatureStatusWire,
} from "@mobile/lib/api/iepCanonical";

const shortHash = (h: string) => h.slice(0, 12);
const TOPICS: FamilyRequestTopic[] = ["goal", "support", "service", "child", "meeting", "other"];
const KNOWN_KINDS = new Set(["submitted", "amended", "family_reply", "withdrawn", "acknowledged", "review_started", "staff_response", "closed"]);

function Btn({
  label,
  onPress,
  disabled,
  tone = "primary",
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "outline";
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.btn, tone === "outline" ? s.btnOutline : s.btnPrimary, disabled ? { opacity: 0.6 } : null]}
    >
      <Text style={[s.btnText, tone === "outline" ? { color: C.primary } : { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

/* ------------------------------- signature ------------------------------- */

export function FamilySignatureCard({ versionId, offline }: { versionId: string | null; offline: boolean }) {
  const t = useTranslations("familyIep.decide.sign");
  const ti = useTranslations("mobileAccessAndIep");
  const errorText = useErrorText();
  const app = useApp();
  const authorityUnverified = Boolean(app?.authorityUnverified);
  const res = useData<FamilySignatureStatusWire | null>(
    () => getFamilySignatureStatus(versionId!),
    [versionId],
    null,
  );
  const [aff, setAff] = React.useState([false, false, false]);
  const [typedName, setTypedName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [recorded, setRecorded] = React.useState<{ id: string; signedAt: string } | null>(null);

  let body: React.ReactNode;
  if (!versionId) body = <Text style={s.muted}>{t("noVersionBody")}</Text>;
  else if (offline) body = <Text style={s.muted}>{t("loadFailed")}</Text>;
  else if (authorityUnverified) body = <Text style={s.muted} testID="family-signature-authority-unverified">{ti("reconnectAction")}</Text>;
  else if (res.status === "loading") body = <Loading />;
  else if (res.status === "error" || !res.data) {
    body = isPermissionDenied(res.status === "error" ? res.error : undefined) ? (
      <Text style={s.muted}>{t("deniedBody")}</Text>
    ) : (
      <ErrorState onRetry={res.reload} />
    );
  } else {
    const status = res.data;
    const signerRole = status.signerRole;
    const canSign = status.signable && !status.signed && !!signerRole;
    const current = status.mySignatures.find((r) => r.validity === "valid" && r.versionHash === status.contentHash) ?? null;
    const stale = !current ? (status.mySignatures.find((r) => r.versionHash !== status.contentHash) ?? null) : null;
    const sign = async () => {
      if (!canSign || !signerRole || busy || authorityUnverified) return;
      if (!typedName.trim()) { setError(t("typedNameRequired")); return; }
      setBusy(true);
      setError(null);
      const result = await createVersionSignature(versionId, {
        signerRole,
        intent: "agreement",
        signedText: t("signedTextTemplate", { hash: shortHash(status.contentHash) }),
        signatureKind: "typed",
        typedName: typedName.trim(),
        versionHash: status.contentHash,
      });
      if (result.status === "success" && result.data) {
        const readback = await getFamilySignatureStatus(versionId);
        setBusy(false);
        const persisted = readback.status === "success" ? readback.data?.mySignatures.find((r) => r.id === result.data!.id) : undefined;
        if (persisted) setRecorded({ id: persisted.id, signedAt: persisted.signedAt });
        else setError(t("receiptUnconfirmed"));
        res.reload();
        return;
      }
      setBusy(false);
      const code = result.status === "error" ? result.error?.code : undefined;
      if (code === "version_hash_mismatch" || code === "version_not_signable") {
        setError(t("hashMismatchHint"));
        res.reload();
        return;
      }
      setError(errorText(result.status === "error" ? result.error : undefined, t("signFailed")));
    };
    body = (
      <View style={{ gap: 8 }}>
        <Text style={s.muted} selectable>{`${t("bindingLine")}: ${shortHash(status.contentHash)}`}</Text>
        {recorded ? (
          <Text style={s.ok} accessibilityRole="alert">{`${t("recordedInlineTitle")} · ${recorded.signedAt} · ${recorded.id}`}</Text>
        ) : null}
        {status.notSignableReason && status.notSignableReason !== "already_signed" ? (
          <Text style={s.body}>{t(`notSignable_${status.notSignableReason}_body`)}</Text>
        ) : null}
        {current ? <Text style={s.body}>{t("alreadySignedBody")}</Text> : null}
        {stale ? <Text style={s.body}>{t("resignBody", { date: stale.signedAt, hash: shortHash(stale.versionHash) })}</Text> : null}
        {canSign ? (
          <>
            {[0, 1, 2].map((i) => (
              <Pressable
                key={i}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: aff[i] }}
                onPress={() => setAff(aff.map((v, j) => (j === i ? !v : v)))}
                style={s.checkRow}
              >
                <Text style={s.checkBox}>{aff[i] ? "☑" : "☐"}</Text>
                <Text style={[s.body, { flex: 1 }]}>{t(`aff${i + 1}`)}</Text>
              </Pressable>
            ))}
            <Text style={s.label}>{t("typedNameLabel")}</Text>
            <TextInput value={typedName} onChangeText={setTypedName} editable={!busy} accessibilityLabel={t("typedNameLabel")} style={s.input} />
            <Btn label={busy ? t("signing") : t("signCta")} onPress={() => void sign()} disabled={busy || !aff.every(Boolean)} />
          </>
        ) : null}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        <Text style={s.muted}>{t("consentSeparate")}</Text>
      </View>
    );
  }
  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.head}>{t("title")}</Text>
      {body}
    </Card>
  );
}

/* -------------------------------- requests -------------------------------- */

export function FamilyRequestsCard({ learnerId, versionId, offline }: { learnerId: string; versionId: string | null; offline: boolean }) {
  const t = useTranslations("familyIep.engage.track");
  const ti = useTranslations("mobileAccessAndIep");
  const tr = useTranslations("familyIep.engage.request");
  const errorText = useErrorText();
  const app = useApp();
  const authorityUnverified = Boolean(app?.authorityUnverified);
  const list = useData<{ requests: FamilyRequestWire[] }>(() => listFamilyRequests(learnerId), [learnerId], { requests: [] });
  const [topic, setTopic] = React.useState<FamilyRequestTopic | null>(null);
  const [concern, setConcern] = React.useState("");
  const [evidence, setEvidence] = React.useState("");
  const [key, setKey] = React.useState<{ id: string; for: string } | null>(null);
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setTopic(null); setConcern(""); setEvidence(""); setKey(null); setOpenId(null); setError(null);
  }, [learnerId]);

  const send = async () => {
    if (!topic || concern.trim() === "" || sending || offline || authorityUnverified) return;
    // Reuse the key only for the identical payload; an edit is a new request.
    const fp = JSON.stringify([topic, concern.trim(), evidence.trim(), versionId]);
    const k = key && key.for === fp ? key.id : newClientRequestId("fr");
    setKey({ id: k, for: fp });
    setSending(true);
    setError(null);
    const res = await createFamilyRequest(learnerId, {
      clientRequestId: k,
      topic,
      concern: concern.trim(),
      ...(evidence.trim() ? { evidence: evidence.trim() } : {}),
      ...(versionId ? { versionId } : {}),
    });
    setSending(false);
    const created = res.status === "success" ? res.data?.request : undefined;
    if (created?.id) {
      setTopic(null); setConcern(""); setEvidence(""); setKey(null);
      setOpenId(created.id);
      list.reload();
      return;
    }
    const code = res.status === "error" ? res.error?.code : undefined;
    setError(code === "no_iep_plan" ? tr("sendNoPlan") : code === "idempotency_key_conflict" ? tr("sendKeyConflict") : errorText(res.status === "error" ? res.error : undefined, tr("sendFailed")));
  };

  const rows = list.status === "success" ? list.data?.requests ?? [] : [];
  return (
    <Card style={{ marginBottom: 14 }}>
      <Text style={s.head}>{t("listTitle")}</Text>
      {list.status === "loading" ? <Loading /> : null}
      {list.status === "error" ? (
        isPermissionDenied(list.error) ? <Text style={s.muted}>{t("deniedBody")}</Text> : <ErrorState onRetry={list.reload} />
      ) : null}
      {list.status === "success" && rows.length === 0 ? <Text style={s.muted}>{t("listEmpty")}</Text> : null}
      {rows.map((r) => (
        <View key={r.id} style={s.item}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: openId === r.id }} onPress={() => setOpenId(openId === r.id ? null : r.id)}>
            <Text style={s.bodyStrong}>{`${r.reference} · ${t(`topic_${r.topic}`)}`}</Text>
            <Text style={s.muted}>{`${t(`state_${r.state}`)} · ${r.routed ? "Routed to case manager" : "Unassigned — awaiting routing"}`}</Text>
          </Pressable>
          {openId === r.id ? <RequestDetail requestId={r.id} learnerId={learnerId} offline={offline || authorityUnverified} onChanged={list.reload} /> : null}
        </View>
      ))}

      <View style={[s.item, { gap: 8 }]}>
        <Text style={s.bodyStrong}>{tr("title")}</Text>
        {offline ? (
          <Text style={s.muted}>{tr("sendFailed")}</Text>
        ) : authorityUnverified ? (
          <Text style={s.muted} testID="family-requests-authority-unverified">{ti("reconnectAction")}</Text>
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} accessibilityRole="radiogroup">
              {TOPICS.map((k) => (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: topic === k }} onPress={() => setTopic(k)} style={[s.chip, topic === k ? s.chipOn : null]}>
                  <Text style={[s.chipText, topic === k ? { color: "#fff" } : null]}>{t(`topic_${k}`)}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.label}>{tr("concernLabel")}</Text>
            <TextInput value={concern} onChangeText={setConcern} multiline maxLength={4000} editable={!sending} accessibilityLabel={tr("concernLabel")} style={s.input} />
            <IepWritingAssist
              learnerId={learnerId}
              purpose={topic === "meeting" ? "meeting_note" : "change_request"}
              recipientLabel="School IEP team (routed to case manager upon submission)"
              currentText={concern}
              onApplyText={setConcern}
              baseVersionId={versionId}
              offline={offline || authorityUnverified}
              testIDPrefix="mobile-family-request-assist"
            />
            <Text style={s.label}>{tr("evidenceLabel")}</Text>
            <TextInput value={evidence} onChangeText={setEvidence} multiline maxLength={4000} editable={!sending} accessibilityLabel={tr("evidenceLabel")} style={s.input} />
            <Text style={s.muted}>{tr("sendNote")}</Text>
            {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
            <Btn label={sending ? tr("sending") : tr("sendAction")} onPress={() => void send()} disabled={sending || !topic || concern.trim() === ""} />
          </>
        )}
      </View>
    </Card>
  );
}

function RequestDetail({ requestId, learnerId, offline, onChanged }: { requestId: string; learnerId: string; offline: boolean; onChanged: () => void }) {
  const t = useTranslations("familyIep.engage.track");
  const errorText = useErrorText();
  const res = useData<FamilyRequestDetailWire | null>(() => getFamilyRequest(requestId), [requestId], null);
  const [reply, setReply] = React.useState("");
  const [busy, setBusy] = React.useState<FamilyRequestAction | null>(null);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);
  const keys = React.useRef<Record<string, string>>({});

  if (res.status === "loading") return <Loading />;
  if (res.status === "error" || !res.data || res.data.request.learnerId !== learnerId) return <ErrorState onRetry={res.reload} />;
  const { request, history } = res.data;
  const open = isOpenFamilyRequestState(request.state);

  const act = async (action: FamilyRequestAction, input: { body?: string }) => {
    if (busy || offline) return;
    const slot = `${action}:${JSON.stringify(input)}`;
    const k = keys.current[slot] ?? newClientRequestId(`fr-${action}`);
    keys.current[slot] = k;
    setBusy(action);
    setNotice(null);
    const r = await transitionFamilyRequest(request.id, action, { ...input, expectedVersion: request.version, clientRequestId: k });
    setBusy(null);
    if (r.status === "success") {
      delete keys.current[slot];
      if (action === "reply") setReply("");
      setNotice({ ok: true, text: t("saved") });
      res.reload();
      onChanged();
      return;
    }
    const code = r.error?.code;
    if (code === "stale_version" || code === "illegal_transition") {
      delete keys.current[slot];
      setNotice({ ok: false, text: t(code === "stale_version" ? "staleVersion" : "illegalTransition") });
      res.reload();
      onChanged();
      return;
    }
    setNotice({ ok: false, text: errorText(r.error, t("actionFailed")) });
  };

  return (
    <View style={{ gap: 6, marginTop: 8 }} accessibilityLabel={t("referenceLine", { reference: request.reference })}>
      <Text style={s.label}>{t("concernLabel")}</Text>
      <Text style={s.body}>{request.concern}</Text>
      {request.evidence ? (
        <>
          <Text style={s.label}>{t("evidenceLabel")}</Text>
          <Text style={s.body}>{request.evidence}</Text>
        </>
      ) : null}
      {!request.routed ? <Text style={s.muted}>{t("notRouted")}</Text> : null}
      <Text style={s.muted}>{t("notConsent")}</Text>
      <Text style={s.label}>{t("historyTitle")}</Text>
      {history.map((e) => (
        <View key={e.seq}>
          <Text style={s.muted}>{`${t(`kind_${KNOWN_KINDS.has(e.kind) ? e.kind : "other"}`)} · ${e.actorSide === "staff" ? t("bySchool") : t("byYou")} · ${e.createdAt}`}</Text>
          {e.body ? <Text style={s.body}>{e.body}</Text> : null}
        </View>
      ))}
      {notice ? <Text style={notice.ok ? s.ok : s.error} accessibilityRole="alert">{notice.text}</Text> : null}
      {open && !offline ? (
        <>
          <Text style={s.label}>{t("replyLabel")}</Text>
          <TextInput value={reply} onChangeText={setReply} multiline maxLength={4000} editable={busy === null} accessibilityLabel={t("replyLabel")} style={s.input} />
          <IepWritingAssist
            learnerId={learnerId}
            purpose="family_reply"
            recipientLabel="School IEP team (added to this tracked request thread)"
            currentText={reply}
            onApplyText={setReply}
            threadRequestId={request.id}
            baseVersionId={request.versionId ?? null}
            offline={offline}
            testIDPrefix="mobile-family-reply-assist"
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Btn label={busy === "reply" ? t("sending") : t("replyAction")} onPress={() => void act("reply", { body: reply.trim() })} disabled={busy !== null || reply.trim() === ""} />
            <Btn tone="outline" label={t("withdrawAction")} onPress={() => void act("withdraw", {})} disabled={busy !== null} />
          </View>
        </>
      ) : null}
    </View>
  );
}

/* ---------------------------- released reports --------------------------- */

/**
 * Progress reports the school has released to this family. Opening a report
 * calls `getFamilyProgressReport(report.id)` to record the separate `viewed`
 * receipt event (distinct from receipt acknowledgment, consent, or signature).
 * Receipt binds to EXACTLY the `contentHash` listed: a report corrected since
 * is re-read and offered again, never acknowledged as the older copy.
 */
export function FamilyReportsCard({ learnerId, offline }: { learnerId: string; offline: boolean }) {
  const t = useTranslations("familyIep.engage.reports");
  const ti = useTranslations("mobileAccessAndIep");
  const app = useApp();
  const authorityUnverified = Boolean(app?.authorityUnverified);
  const list = useData<{ reports: FamilyProgressReportSummaryWire[] }>(() => listFamilyProgressReports(learnerId), [learnerId], { reports: [] });
  const [busy, setBusy] = React.useState<string | null>(null);
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const [reportDetails, setReportDetails] = React.useState<Record<string, FamilyProgressReportDetailWire>>({});
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);
  const keys = React.useRef<Record<string, string>>({});

  React.useEffect(() => {
    setNotice(null);
    setReportDetails({});
    keys.current = {};
  }, [learnerId]);

  const viewReport = async (report: FamilyProgressReportSummaryWire) => {
    if (viewingId || offline || authorityUnverified) return;
    if (typeof getFamilyProgressReport !== "function") return;
    setViewingId(report.id);
    setNotice(null);
    const res = await getFamilyProgressReport(report.id).catch(() => null);
    setViewingId(null);
    if (res?.status === "success" && res.data) {
      const detail = res.data;
      setReportDetails((prev) => ({ ...prev, [report.id]: detail }));
      list.reload();
      return;
    }
    setNotice({ ok: false, text: ti("reportOpenError") });
  };

  const acknowledge = async (report: FamilyProgressReportSummaryWire) => {
    if (busy || offline || authorityUnverified) return;
    const slot = `${report.id}:${report.contentHash}`;
    const key = keys.current[slot] ?? newClientRequestId("pr-ack");
    keys.current[slot] = key;
    setBusy(report.id);
    setNotice(null);
    const res = await acknowledgeFamilyProgressReport(report.id, { contentHash: report.contentHash, clientRequestId: key }).catch(() => null);
    setBusy(null);
    if (res?.status === "success") {
      delete keys.current[slot];
      setNotice({ ok: true, text: t("acknowledged") });
    } else if (res?.status === "error" && res.error?.code === "content_hash_mismatch") {
      setNotice({ ok: false, text: t("reportChanged") });
    } else {
      setNotice({ ok: false, text: t("notRecorded") });
      return;
    }
    list.reload();
  };

  let body: React.ReactNode;
  if (offline) body = <Text style={s.muted}>{t("offline")}</Text>;
  else if (authorityUnverified) body = <Text style={s.muted} testID="family-reports-authority-unverified">{ti("reconnectAction")}</Text>;
  else if (list.status === "loading") body = <Loading />;
  else if (list.status === "error") {
    body = isPermissionDenied(list.error) ? <Text style={s.muted}>{t("deniedBody")}</Text> : <ErrorState onRetry={list.reload} />;
  } else if ((list.data?.reports ?? []).length === 0) body = <Text style={s.muted}>{t("emptyBody")}</Text>;
  else {
    body = (
      <View style={{ gap: 12 }}>
        {(list.data?.reports ?? []).map((report) => {
          const detail = reportDetails[report.id] ?? null;
          const viewedAt = detail?.delivery?.viewedAt ?? detail?.viewedAt ?? report.viewedAt ?? report.delivery?.viewedAt ?? null;
          return (
            <View key={report.id} style={s.reportCard} testID={`family-report-${report.id}`}>
              <Text style={s.reportTitle}>{report.periodLabel}</Text>
              <Text style={s.muted}>{t("goalCount", { count: report.goalCount })}</Text>
              {viewedAt ? (
                <Text style={s.muted} testID={`family-report-viewed-${report.id}`}>
                  {ti("reportViewed", { date: new Date(viewedAt).toLocaleDateString() })}
                </Text>
              ) : null}
              <View style={s.reportActions}>
                <Btn
                  tone="outline"
                  testID={`family-report-view-${report.id}`}
                  label={viewingId === report.id ? ti("reportOpening") : ti("reportView", { period: report.periodLabel })}
                  disabled={viewingId !== null || busy !== null}
                  onPress={() => void viewReport(report)}
                />
                {report.acknowledgedAt ? (
                  <Text style={s.muted} testID={`family-report-ack-${report.id}`}>
                    {t("acknowledgedOn", { date: new Date(report.acknowledgedAt).toLocaleDateString() })}
                  </Text>
                ) : (
                  <Btn
                    label={`${t("acknowledge")} — ${report.periodLabel}`}
                    disabled={busy !== null || viewingId !== null}
                    onPress={() => void acknowledge(report)}
                  />
                )}
              </View>
              {detail ? (
                <View style={s.reportDetailBox} testID={`family-report-detail-${report.id}`}>
                  {detail.services?.map((service, index) => typeof service.deliveredMinutes === "number" ?
                    <Text key={index} style={s.body}>{t("serviceMinutes", {
                      service: service.serviceType?.replace(/_/g, " ") || t("unnamedService"), minutes: service.deliveredMinutes,
                    })}</Text> : null)}
                  {detail.summary ? <Text style={s.body}>{detail.summary}</Text> : null}
                  {(detail.goals ?? []).map((g, idx) => (
                    <View key={g.goalId ?? g.id ?? String(idx)} style={s.reportGoalRow}>
                      {g.domain ? <Text style={s.label}>{g.domain}</Text> : null}
                      {g.statement ? <Text style={s.bodyStrong}>{g.statement}</Text> : null}
                      {g.progress ? <Text style={s.body}>{g.progress}</Text> : null}
                      {g.narrative ? <Text style={s.muted}>{g.narrative}</Text> : null}
                      {g.snapshotAsOf ? <Text style={s.muted}>{ti("snapshotAsOf", { date: g.snapshotAsOf })}</Text> : null}
                      {g.snapshotStale ? (
                        <Text style={s.muted}>{ti("reportSnapshotStale")}</Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
        <Text style={s.muted}>{t("openOnWeb")}</Text>
        <Text style={s.muted}>{t("receiptNote")}</Text>
      </View>
    );
  }
  return (
    <Card>
      <Text accessibilityRole="header" style={s.reportsHead}>{t("title")}</Text>
      {notice ? <Text accessibilityLiveRegion="polite" accessibilityRole={notice.ok ? "text" : "alert"} style={[notice.ok ? s.ok : s.error, { marginBottom: 8 }]}>{notice.text}</Text> : null}
      {body}
    </Card>
  );
}

const s = StyleSheet.create({
  head: { fontFamily: FONT.heading, fontSize: 15, color: C.ink, marginBottom: 8 },
  reportsHead: { fontFamily: FONT.heading, fontSize: 16, color: C.ink, marginBottom: 8 },
  reportCard: { gap: 6 },
  reportTitle: { fontFamily: FONT.adultBold, fontSize: 15, color: C.ink },
  reportActions: { gap: 8, marginTop: 4 },
  reportDetailBox: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, padding: 10, gap: 6, marginTop: 6 },
  reportGoalRow: { borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 6, gap: 2 },
  body: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 21, color: C.ink2 },
  bodyStrong: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  muted: { fontFamily: FONT.adultRegular, fontSize: 12.5, color: C.muted, lineHeight: 18 },
  label: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  ok: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.ink },
  error: { fontFamily: FONT.adultBold, color: C.dangerInk, fontSize: 12.5 },
  item: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, color: C.ink, fontFamily: FONT.adultRegular, fontSize: 14, textAlignVertical: "top" },
  checkRow: { flexDirection: "row", gap: 8, alignItems: "flex-start", minHeight: 44 },
  checkBox: { fontFamily: FONT.adult, fontSize: 18, color: C.primary },
  btn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  btnPrimary: { backgroundColor: C.primary },
  btnOutline: { borderWidth: 1, borderColor: C.primary },
  btnText: { fontFamily: FONT.adultBold, fontSize: 13.5 },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.border, justifyContent: "center" },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink2 },
});
