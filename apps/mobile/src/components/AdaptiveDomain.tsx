import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  getAdaptiveDomain,
  getLatestSessionAdaptiveSummary,
  listAdaptiveDomains,
} from "@/lib/api/adaptive-learning";
import type {
  AdaptiveDomainsResponse,
  AdaptiveDomainDetail,
  AdaptiveDomainSummary,
  AdaptiveSkillTile,
  SessionAdaptiveSummary,
} from "@/lib/api/adaptive-learning";
import { getEntryCheck, offerEntryCheck } from "@/lib/api/entry-check";
import { LEARNER_ACCESS_DENIED } from "@/lib/api/wire/transport";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations, useLocale } from "@mobile/i18n";
import { formatDate } from "@mobile/i18n-format";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { LessonEvidenceExplainerNative } from "@mobile/components/LessonEvidenceExplainerNative";

/**
 * WS8 mobile twins of the web adaptive surfaces (design D "Virtual Brain per
 * domain" and F "adult progress"). Both render ONLY what learning-svc stores:
 * the per-domain read model (`/adaptive/domains`, `/adaptive/domains/:tutor`)
 * and the per-session adaptive summary. There is no mobile-side scoring, no
 * blended "overall level", and no mastery percentage — the same invariants the
 * web components enforce (apps/web/src/components/adaptive/*).
 *
 * i18n: the shared `adaptive.*` catalog (apps/web/messages) is reused through
 * the @messages alias, so web and mobile copy cannot drift.
 */

const NONE_YET_CODES = new Set(["SVC_404", "NOT_FOUND", "NO_SESSION", "SERVICE_UNCONFIGURED"]);

function tutorLabel(slug: string): string {
  return slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

function EvidenceTag({ evidenceClass }: { evidenceClass: AdaptiveDomainSummary["evidenceClass"] }) {
  const t = useTranslations("adaptive.evidenceClass");
  const tone = evidenceClass === "measured" ? "ok" : evidenceClass === "not_assessed" ? "neutral" : "info";
  return <Tag label={t(evidenceClass)} tone={tone} />;
}

function TargetTag({ status }: { status: AdaptiveDomainSummary["targetStatus"] }) {
  const t = useTranslations("adaptive.targetStatus");
  if (!status) return null;
  return <Tag label={t(status)} tone={status === "validated" ? "ok" : "warn"} />;
}

// P6 item 1: mobile twin of the web EvidenceFreshnessBadge -- server date +
// the shared policy windows (24h fresh / 7d aging); when the server publishes
// no freshness policy the badge shows the date only (unknown window, never
// a fabricated one).
function freshnessLabel(locale: string, lastAt: string): string {
  const ageMs = Date.now() - new Date(lastAt).getTime();
  const FRESH_H = 24, AGING_D = 7;
  if (ageMs < FRESH_H * 3_600_000) return formatDate(locale, lastAt) + " \u00b7 fresh";
  if (ageMs < AGING_D * 86_400_000) return formatDate(locale, lastAt) + " \u00b7 aging";
  return formatDate(locale, lastAt) + " \u00b7 stale";
}

function SkillRow({ tile }: { tile: AdaptiveSkillTile }) {
  const t = useTranslations("adaptive.domain.tiles");
  const { locale } = useLocale();
  const tr = useTranslations("adaptive.role");
  return (
    <View style={s.skillRow} testID={`adaptive-skill-${tile.skillId}`}>
      <View style={{ flex: 1 }}>
        <Text style={s.skillName}>{tile.standardCode ?? tile.skillId}</Text>
        <Text style={s.skillMeta}>
          {t("independentItems", { n: tile.independentItems })} · {t("supportedItems", { n: tile.supportedItems })}
        </Text>
        {tile.evidence?.status === "regressed" ? <Text style={s.skillWarn}>{t("regressed")}</Text> : null}
        {tile.evidence?.needsRetentionCheck ? <Text style={s.skillWarn}>{t("retentionDue")}</Text> : null}
        {/* P6 §16 D: evidence freshness per tile — the same server dates +
            shared policy windows the web EvidenceFreshnessBadge uses. */}
        {tile.lastAt ? (
          <Text testID={`evidence-freshness-${tile.skillId}`} style={s.skillMeta}>
            {freshnessLabel(locale, tile.lastAt)}
          </Text>
        ) : null}
      </View>
      <Tag label={tile.isBridge ? tr("bridge") : tr("target")} tone={tile.isBridge ? "warn" : "ok"} />
    </View>
  );
}

/** Design D on mobile: the detail for one tutor domain (expanded in place). */
function DomainDetailBody({ learnerId, tutorSlug }: { learnerId: string; tutorSlug: string }) {
  const t = useTranslations("adaptive.domain");
  const tc = useTranslations("adaptive.confidence");
  const tv = useTranslations("adaptive.volume");
  const { locale } = useLocale();
  const r = useData<AdaptiveDomainDetail | null>(() => getAdaptiveDomain(learnerId, tutorSlug), [learnerId, tutorSlug], null);
  return (
    <DataState<AdaptiveDomainDetail | null> r={r} isEmpty={(d) => !d}>
      {(d) => {
        if (!d) return null;
        const target = d.target;
        return (
          <View style={{ gap: 10, marginTop: 10 }} testID={`adaptive-domain-detail-${tutorSlug}`}>
            {d.revisions ? (
              <Text style={s.meta}>
                {d.revisions.active ? t("revision.active", { n: d.revisions.active.profileVersion }) : null}
                {d.revisions.active && d.revisions.proposed ? " · " : null}
                {d.revisions.proposed ? t("revision.proposed", { n: d.revisions.proposed.profileVersion }) : null}
              </Text>
            ) : null}
            <View>
              <Text style={s.h}>{target ? t("target.heading", { grade: target.targetGrade }) : t("page.noTargetHeading")}</Text>
              {target ? (
                <>
                  <TargetTag status={target.targetStatus} />
                  <Text style={s.body}>{target.objectiveText ?? t("target.noValidatedObjective", { grade: target.targetGrade })}</Text>
                  {!target.creditsTargetGrade ? (
                    <Text style={s.note}>{t("target.notCreditedYet", { targetGrade: target.targetGrade })}</Text>
                  ) : null}
                  {target.boundSkill ? (
                    <Text style={s.note}>{t("target.currentlyPractising", { skill: target.boundSkill.title })}</Text>
                  ) : null}
                  {target.targetStatus === "bridge_only" && target.objectiveGradeBand ? (
                    <Text style={s.note}>{t("target.bridgeOnlyNote", { objectiveGrade: target.objectiveGradeBand, grade: target.targetGrade })}</Text>
                  ) : null}
                  {target.targetStatus === "unresolved" ? <Text style={s.note}>{t("target.unresolvedNote", { grade: target.targetGrade })}</Text> : null}
                  <Text style={s.meta}>
                    {target.authority ? t("target.authority", { authority: target.authority }) : t("target.aivoDefault")}
                  </Text>
                  <Text style={s.meta}>{t("target.readingDemand", { band: target.readingDemand })}</Text>
                  <Text style={s.meta}>{t("target.language", { lang: target.instructionLanguage })}</Text>
                  {target.requiredAccommodations.length > 0 ? (
                    <Text style={s.meta}>{t("target.required", { list: target.requiredAccommodations.join(", ") })}</Text>
                  ) : null}
                  <Text style={s.note}>{t("target.changeHint")}</Text>
                </>
              ) : (
                <Text style={s.body}>{t("page.notAssessedNotGuessed", { subject: d.subject })}</Text>
              )}
            </View>

            <View>
              <Text style={s.h}>{t("tiles.independent")}</Text>
              {d.independent.length === 0 ? <Text style={s.meta}>{t("tiles.noneIndependent")}</Text> : d.independent.map((x) => <SkillRow key={x.skillId} tile={x} />)}
            </View>
            <View>
              <Text style={s.h}>{t("tiles.supported")}</Text>
              {d.supported.length === 0 ? <Text style={s.meta}>{t("tiles.noneSupported")}</Text> : d.supported.map((x) => <SkillRow key={x.skillId} tile={x} />)}
              <Text style={s.note}>{t("tiles.supportedNote")}</Text>
            </View>

            <View>
              <Text style={s.h}>{t("estimate.heading")}</Text>
              <Text style={s.body}>{d.estimate.text}</Text>
              <Text style={s.meta}>{tc(d.estimate.confidenceTier)}</Text>
              <Text style={s.meta}>
                {tv("label", { domain: d.subject })} · {tv("count", { items: d.estimate.volume.independentItems, required: d.estimate.volume.required })}
              </Text>
              {d.estimate.exactGradeEquivalent.shown ? (
                <Text style={s.note}>{t("estimate.exactGrade", { value: d.estimate.exactGradeEquivalent.value, expires: d.estimate.exactGradeEquivalent.expiresAt ?? "—" })}</Text>
              ) : d.estimate.exactGradeEquivalent.reason === "scale_expired" ? (
                <Text style={s.note}>{t("estimate.scaleExpiredNotice", { date: d.estimate.exactGradeEquivalent.expiredAt ?? "" })}</Text>
              ) : (
                <Text style={s.note}>{t("estimate.noExactGrade")}</Text>
              )}
              {/* R6: the server-classified external-evidence provenance —
                  verbatim class, never client-derived. */}
              {d.externalEvidence ? (
                <Text testID="external-evidence-chip" style={s.meta}>
                  {d.externalEvidence.evidenceClass === "measured"
                    ? t("externalEvidence.measured", {
                        instrument: d.externalEvidence.instrument === "slp_record" ? t("externalEvidence.slpRecord") : (d.externalEvidence.instrument ?? t("externalEvidence.externalRecord")),
                        date: d.externalEvidence.measuredAt ? formatDate(locale, d.externalEvidence.measuredAt) : t("externalEvidence.noDate"),
                      })
                    : t("externalEvidence.reported", {
                        instrument: d.externalEvidence.instrument === "slp_record" ? t("externalEvidence.slpRecord") : (d.externalEvidence.instrument ?? t("externalEvidence.externalRecord")),
                      })}
                </Text>
              ) : null}
            </View>

            {d.summary?.entryCheck?.sessionId ? (
              <MobileEntryCheckSummary learnerId={learnerId} sessionId={d.summary.entryCheck.sessionId} />
            ) : null}

            <View>
              <Text style={s.h}>{t("nextChecks.heading")}</Text>
              {d.nextChecks.length === 0 ? (
                <Text style={s.meta}>{t("nextChecks.none")}</Text>
              ) : (
                d.nextChecks.map((c, i) => (
                  <Text key={`${c.kind}-${c.skillId ?? i}`} style={s.body}>
                    {t(`nextChecks.${c.kind}`)} · {c.label} · {c.dueAt ? t("nextChecks.dueAfter", { date: formatDate(locale, c.dueAt) }) : t("nextChecks.noDate")}
                  </Text>
                ))
              )}
              <Text style={s.note}>{t("nextChecks.notScheduledNote")}</Text>
            </View>

            <View>
              <Text style={s.h}>{t("why.heading")}</Text>
              <Text style={s.meta}>{t("why.sub", { n: d.ledger.length })}</Text>
              {d.ledger.length === 0 ? <Text style={s.meta}>{t("why.empty")}</Text> : null}
              {/* R2: the three semantics are separate columns, never blended. */}
              {d.ledger.map((row) => (
                <View key={row.id} style={s.skillRow} testID={`adaptive-ledger-${row.id}`}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.skillName}>{row.standardCode ?? row.skillId}</Text>
                    <Text style={s.skillMeta}>{row.correct}/{row.attempted} · {t(`why.outcome.${row.outcome}`)}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 2 }}>
                    <Tag label={t(`why.independence.${row.independence}`)} tone={row.independence === "independent" ? "ok" : "info"} />
                    <Tag label={t(`why.validity.${row.validity}`)} tone={row.validity === "valid" ? "ok" : row.validity === "unscored" ? "neutral" : "warn"} />
                    {!row.countsTowardMastery ? (
                      <Text style={s.skillMeta}>{row.reasonCode ? t(`why.reason.${row.reasonCode}`) : t("why.notCounted")}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
              <Text style={s.note}>{t("why.rule", { policy: d.policyVersion })}</Text>
            </View>
          </View>
        );
      }}
    </DataState>
  );
}

/**
 * D01 offer CTA (brief P2b). When the domain summary says a check is
 * available, Start offers the session server-side and routes to the runner.
 * An already-open session jumps straight in.
 */
function EntryCheckCta({ learnerId, sessionId }: { learnerId: string; sessionId?: string | null }) {
  const t = useTranslations("entryCheck");
  const { navigate } = useApp();
  const [busy, setBusy] = React.useState(false);
  const go = async () => {
    setBusy(true);
    let sid = sessionId ?? null;
    if (!sid) {
      const r = await offerEntryCheck(learnerId, "music");
      sid = r.status === "success" ? r.data?.session?.id ?? null : null;
    }
    setBusy(false);
    if (sid) {
      navigate("entry-check", {
        intent: {
          v: 1,
          canonicalPath: `/learner/entry-check/${sid}`,
          role: "learner",
          screen: "entry-check",
          params: { sessionId: sid },
          query: {},
          fragment: null,
          subview: null,
          mode: null,
          learnerContext: learnerId,
          parentDestination: "home",
          source: "nav",
          receivedAt: new Date().toISOString(),
        },
      });
    }
  };
  return (
    <Pressable testID="entry-check-cta" accessibilityRole="button" disabled={busy} onPress={() => void go()} style={s.entryCta}>
      <Text style={s.entryCtaText}>{sessionId ? t("resume") : t("start")}</Text>
    </Pressable>
  );
}

/** Adult entry-check evidence card — native twin of AdultEntryCheckSummary. */
function MobileEntryCheckSummary({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const t = useTranslations("entryCheck.adult");
  const r = useData(() => getEntryCheck(learnerId, sessionId), [learnerId, sessionId], null);
  if (r.status !== "success" || !r.data) return null;
  const { session, evidence } = r.data;
  return (
    <View style={{ gap: 6 }} testID={`entry-check-summary-${sessionId}`}>
      <Text style={s.h}>{t("title", { domain: session.domain })}</Text>
      <Text style={s.meta}>
        {t(`status.${session.status}`)} · {t("policy", { version: session.taskSet })}
      </Text>
      {(evidence ?? []).map((e) => (
        <View key={e.id} style={s.skillRow}>
          <Text style={s.skillName}>{t(`construct.${e.constructId}`)}</Text>
          <Text style={s.skillMeta}>
            {t(`class.${e.evidenceClass}`)}
            {e.evidenceClass === "provisional" ? ` · ${t("validCount", { n: e.validCount })}` : ""}
          </Text>
        </View>
      ))}
      {(evidence ?? []).some((e) => e.evidenceClass === "not_assessed") ? (
        <Text style={s.note}>{t("notAssessedWhy")}</Text>
      ) : null}
      <Text style={s.note}>{t("whatChanged")}</Text>
    </View>
  );
}

/** Design D on mobile: the per-domain list, one tile per tutor, expand-in-place detail. */
export function AdaptiveDomainSection({ learnerId, initialOpen = null }: { learnerId: string; initialOpen?: string | null }) {
  const t = useTranslations("adaptive.domain");
  const [open, setOpen] = React.useState<string | null>(initialOpen);
  React.useEffect(() => {
    if (initialOpen) setOpen(initialOpen);
  }, [initialOpen]);
  const r = useData<AdaptiveDomainsResponse | null>(() => listAdaptiveDomains(learnerId), [learnerId], null);
  return (
    <Card testID="adaptive-domain-section">
      <Text style={s.cardHead}>{t("listLabel")}</Text>
      <DataState<AdaptiveDomainsResponse | null> r={r} isEmpty={(d) => !d || d.domains.length === 0}>
        {(d) => (
          <View style={{ gap: 8 }}>
            {d!.domains.map((dom) => {
              const isOpen = open === dom.tutorSlug;
              return (
                <View key={dom.tutorSlug} style={s.domainTile} testID={`adaptive-domain-${dom.tutorSlug}`}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    onPress={() => setOpen(isOpen ? null : dom.tutorSlug)}
                    style={s.domainHead}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.domainName}>{dom.subject || tutorLabel(dom.tutorSlug)}</Text>
                      <Text style={s.meta}>
                        {t("tiles.independentItems", { n: dom.independentSkills })} · {t("tiles.supportedItems", { n: dom.supportedSkills })}
                        {dom.evidenceBasis === "lesson_evidence" ? ` · ${t("lessonEvidence")}` : ""}
                        {dom.evidenceBasis === "baseline_legacy" ? ` · ${t("legacy")}` : ""}
                      </Text>
                      {dom.evidenceClass === "not_assessed" && dom.entryCheck?.available ? (
                        <EntryCheckCta learnerId={learnerId} sessionId={dom.entryCheck.sessionId} />
                      ) : null}
                    </View>
                    <View style={{ gap: 4, alignItems: "flex-end" }}>
                      <EvidenceTag evidenceClass={dom.evidenceClass} />
                      <TargetTag status={dom.targetStatus} />
                    </View>
                  </Pressable>
                  {isOpen ? <DomainDetailBody learnerId={learnerId} tutorSlug={dom.tutorSlug} /> : null}
                </View>
              );
            })}
            <Text style={s.note}>{t("noGlobalLevel")}</Text>
          </View>
        )}
      </DataState>
    </Card>
  );
}

/** Design F on mobile: the latest completed lesson's adaptive summary, above the mastery grid. */
export function LatestSessionEvidenceSection({ learnerId }: { learnerId: string }) {
  const t = useTranslations("adaptive.progress");
  const tr = useTranslations("adaptive.role");
  const to = useTranslations("oversight.state");
  const r = useData<SessionAdaptiveSummary | null>(() => getLatestSessionAdaptiveSummary(learnerId), [learnerId], null);
  if (r.status === "error" && r.error?.code === LEARNER_ACCESS_DENIED) {
    return (
      <Card testID="adaptive-session-denied">
        <Text style={s.meta}>{to("unauthorized")}</Text>
      </Card>
    );
  }
  if (r.status === "error" && NONE_YET_CODES.has(r.error?.code ?? "")) {
    return (
      <Card testID="adaptive-session-none">
        <Text style={s.meta}>{t("noneYet")}</Text>
      </Card>
    );
  }
  return (
    <DataState<SessionAdaptiveSummary | null> r={r} isEmpty={(d) => !d}>
      {(d) => {
        if (!d) return null;
        const role = d.conformance?.servedRole ?? "no_contract";
        return (
          <View style={{ gap: 12 }} testID="adaptive-session-evidence">
            <LessonEvidenceExplainerNative summary={d} />
            <Card>
              <Text style={s.cardHead}>{t("sessionTitle", { subject: d.subject, tutor: tutorLabel(d.tutorSlug) })}</Text>
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginVertical: 6 }}>
                <Tag label={tr(role)} tone={role === "target" ? "ok" : role === "bridge" ? "warn" : "info"} />
                {d.durationMinutes != null ? <Tag label={t("minutes", { n: d.durationMinutes })} /> : null}
              </View>
              {/* D08: server-derived bridge naming, parent words (§19). */}
              {d.bridge ? (
                <Text style={s.body} testID="adaptive-session-bridge">
                  {d.bridge.kind === "foundation"
                    ? t("bridgeFoundation", { low: d.bridge.plannedSessions?.low, high: d.bridge.plannedSessions?.high, target: d.contract?.objectiveText ?? d.subject ?? d.tutorSlug })
                    : t("bridgeWarmup")}
                </Text>
              ) : null}
              <Text style={s.body}>{d.contract?.objectiveText ?? t("noObjectiveText")}</Text>
              {d.contract && d.contract.bridgeSkills.length > 0 ? (
                <Text style={s.meta}>{t("bridge", { list: d.contract.bridgeSkills.map((b) => b.title).join(", ") })}</Text>
              ) : null}
            </Card>

            <Card>
              <Text style={s.h}>{t("triad.independent")}</Text>
              <Text style={s.meta}>{t("triad.independentSub")}</Text>
              {d.independent.map((x) => (
                <Text key={x.skillId} style={s.body}>{x.standardCode ?? x.skillId} · {x.correct}/{x.attempted}</Text>
              ))}
              <Text style={[s.h, { marginTop: 10 }]}>{t("triad.supported")}</Text>
              {d.supported.map((x) => (
                <Text key={x.skillId} style={s.body}>
                  {x.standardCode ?? x.skillId} · {x.correct}/{x.attempted} · {t(`triad.reason.${x.reason}`, { hints: x.hintsUsed ?? 0 })}
                </Text>
              ))}
              <Text style={s.note}>{t("triad.supportedNote")}</Text>
              {d.contract && d.contract.requiredAccommodations.length > 0 ? (
                <Text style={s.note}>{t("triad.accommodationNote", { list: d.contract.requiredAccommodations.join(", ") })}</Text>
              ) : null}
              <Text style={[s.h, { marginTop: 10 }]}>{t("triad.uncertain")}</Text>
              {d.uncertain.length === 0 ? (
                <Text style={s.meta}>{t("triad.noneUncertain")}</Text>
              ) : (
                d.uncertain.map((u) => <Text key={u.skillId} style={s.body}>{u.skillId} · {u.reason}</Text>)
              )}
            </Card>

            <Card>
              <Text style={s.h}>{t("next.heading")}</Text>
              {d.nextChanges.length === 0 ? (
                <Text style={s.meta}>{t("next.none")}</Text>
              ) : (
                d.nextChanges.map((c, i) => (
                  <View key={`${c.kind}-${i}`} style={{ marginTop: 6 }}>
                    <Tag label={t(`next.${c.kind}`)} tone={c.kind === "restore" ? "warn" : c.kind === "fade_reversible" ? "info" : undefined} />
                    <Text style={s.body}>{c.what}</Text>
                    <Text style={s.meta}>{c.why}</Text>
                  </View>
                ))
              )}
            </Card>

            <Card>
              <Text style={s.h}>{t("lasting.heading")}</Text>
              <Text style={s.body}>{t("lasting.completed")}: {d.lastingVsDone.sessionsCompleted}</Text>
              <Text style={s.body}>{t("lasting.retention")}: {t("lasting.notTracked")}</Text>
              <Text style={s.body}>{t("lasting.transfer")}: {t("lasting.notTracked")}</Text>
              <Text style={s.note}>{t("lasting.note")}</Text>
            </Card>
          </View>
        );
      }}
    </DataState>
  );
}

const s = StyleSheet.create({
  cardHead: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 15.5, color: C.ink, marginBottom: 8 },
  h: { fontWeight: "700", fontSize: 13.5, color: C.ink, marginBottom: 2 },
  body: { fontSize: 13.5, color: C.ink, lineHeight: 19 },
  meta: { fontSize: 12, color: C.muted, lineHeight: 17 },
  note: { fontSize: 12, color: C.muted, fontStyle: "italic", lineHeight: 17, marginTop: 4 },
  domainTile: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, backgroundColor: C.card },
  domainHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  domainName: { fontWeight: "700", fontSize: 14, color: C.ink },
  skillRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider },
  skillName: { fontWeight: "600", fontSize: 13, color: C.ink },
  skillMeta: { fontSize: 12, color: C.muted },
  skillWarn: { fontSize: 12, color: C.warnInk },
  entryCta: { marginTop: 6, alignSelf: "flex-start", backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 8 },
  entryCtaText: { fontFamily: FONT.bodyBold, fontSize: 13, color: C.white },
});
