"use client";

/**
 * W4 §5.8 Team & Decisions tab — real team roster (`sped` team-membership
 * read via the canonical proxy), the meeting list with `MeetingCenter`
 * entry links, human-recorded decisions pulled from real meeting detail
 * rows, and the two separate legal ledgers (signatures, consents) with
 * their real states.
 *
 * Legal honesty rules enforced here: consent and signatures render as
 * SEPARATE sections (a signature is never presented as consent), staff get
 * no consent controls (only the family decides), and a failed sub-read
 * says so instead of showing an empty ledger.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Pill } from "@/components/iep-canonical/Pill";
import {
  CONSENT_STATE_META,
  MEETING_TYPE_LABELS,
  TEAM_ROLE_LABELS,
} from "@/components/iep-canonical/tokens";
import type { CaseRecord } from "./caseRecord";
import { fmtDate, fmtDateTime } from "./fmt";

function Card({ title, children, footer }: { title: string; children: React.ReactNode; footer?: string }) {
  return (
    <section className="rounded-card border border-default bg-card p-3.5">
      <h2 className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{title}</h2>
      <div className="mt-2.5">{children}</div>
      {footer ? <p className="mt-2.5 border-t border-default pt-2 text-[11.5px] font-semibold text-muted">{footer}</p> : null}
    </section>
  );
}

function Unavailable({ text }: { text: string }) {
  return (
    <p className="text-[12px] font-semibold text-muted" role="status">
      {text}
    </p>
  );
}

export function TeamTab({ record }: { record: CaseRecord }) {
  const t = useTranslations("staffIep.case.team");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const tCase = useTranslations("staffIep.case");

  const activeTeam = record.team.ok ? record.team.data.filter((m) => m.state === "active") : [];
  const openRecs = record.recommendations.ok
    ? record.recommendations.data.filter((r) => r.state === "open" || r.state === "in_review")
    : [];

  const decisions = record.meetingDetails.flatMap((md) =>
    md.detail.ok
      ? md.detail.data.decisions.map((d, i) => ({
          key: `${md.meetingId}-${i}`,
          meetingType: md.detail.ok ? md.detail.data.meetingType : "",
          ...d,
        }))
      : [],
  );
  const failedMeetingDetails = record.meetingDetails.filter((md) => !md.detail.ok).length;

  return (
    <div className="flex flex-col gap-3.5">
      <Card title={t("roster")} footer={t("rosterFooter")}>
        {!record.team.ok ? (
          <Unavailable text={tCase("sliceUnavailable", { section: t("roster"), reason: errorText(record.team.error, tCommon("states.errorBody")) })} />
        ) : activeTeam.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-muted">{t("rosterEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {activeTeam.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                <span className="font-bold text-ink">{TEAM_ROLE_LABELS[m.role] ?? m.role}</span>
                <span className="text-[11px] font-bold text-muted">
                  {[
                    m.canReview ? t("flags.reviews") : null,
                    m.canApprove ? t("flags.approves") : null,
                    m.canConsent ? t("flags.consentAuthority") : null,
                    m.signatureRequired ? t("flags.signatureRequired") : null,
                    m.advisory ? t("flags.advisory") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || t("flags.member")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("meetings")}>
        {!record.meetings.ok ? (
          <Unavailable text={tCase("sliceUnavailable", { section: t("meetings"), reason: errorText(record.meetings.error, tCommon("states.errorBody")) })} />
        ) : record.meetings.data.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-muted">{t("meetingsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {record.meetings.data.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                <span>
                  <span className="font-bold text-ink">{MEETING_TYPE_LABELS[m.meetingType] ?? m.meetingType.replace(/_/g, " ")}</span>{" "}
                  · {m.status}
                  {m.agreedTime ? ` · ${fmtDateTime(m.agreedTime, locale)}` : ""}
                </span>
                <Link
                  href={`/learners/${encodeURIComponent(record.learnerId)}/iep/meetings/${encodeURIComponent(m.id)}`}
                  className="text-[11.5px] font-extrabold text-primary underline underline-offset-2"
                >
                  {t("openMeeting")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("decisions")}>
        {decisions.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-muted">{t("decisionsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {decisions.map((d) => (
              <li key={d.key} className="text-[12.5px] font-semibold text-ink-2">
                <span className="font-bold text-ink">{d.subject}</span> — {d.decision}
                <span className="ml-1 text-[11px] font-bold text-muted">
                  {MEETING_TYPE_LABELS[d.meetingType] ?? d.meetingType.replace(/_/g, " ")}
                  {d.decidedAt ? ` · ${fmtDate(d.decidedAt, locale)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        {failedMeetingDetails > 0 ? (
          <p className="mt-2 text-[11.5px] font-semibold text-muted" role="status">
            {t("decisionsPartial", { count: failedMeetingDetails })}
          </p>
        ) : null}
      </Card>

      <Card title={t("recommendations")}>
        {!record.recommendations.ok ? (
          <Unavailable
            text={tCase("sliceUnavailable", { section: t("recommendations"), reason: errorText(record.recommendations.error, tCommon("states.errorBody")) })}
          />
        ) : openRecs.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-muted">{t("recommendationsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {openRecs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                <span className="font-bold text-ink">{r.title}</span>
                <span className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-muted">{r.materiality}</span>
                  <Link
                    href={`/learners/${encodeURIComponent(record.learnerId)}/iep/recommendations/${encodeURIComponent(r.id)}`}
                    className="text-[11.5px] font-extrabold text-primary underline underline-offset-2"
                  >
                    {t("reviewRecommendation")}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Card title={t("signatures")} footer={t("legalFooter")}>
          {record.signatureStatus === null ? (
            <p className="text-[12.5px] font-semibold text-muted">{t("signaturesNoVersion")}</p>
          ) : !record.signatureStatus.ok ? (
            <Unavailable
              text={tCase("sliceUnavailable", { section: t("signatures"), reason: errorText(record.signatureStatus.error, tCommon("states.errorBody")) })}
            />
          ) : record.signatureStatus.data.required.length === 0 ? (
            <p className="text-[12.5px] font-semibold text-muted">{t("signaturesEmpty")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {record.signatureStatus.data.required.map((s) => (
                <li key={`${s.personId}-${s.role}`} className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                  <span>{TEAM_ROLE_LABELS[s.role] ?? s.role}</span>
                  <span className={`text-[11px] font-extrabold ${s.signed ? "text-[#047857]" : "text-[#92400E]"}`}>
                    {s.signed ? t("signedTag") : t("pendingTag")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("consents")} footer={t("consentFooter")}>
          {!record.consents.ok ? (
            <Unavailable text={tCase("sliceUnavailable", { section: t("consents"), reason: errorText(record.consents.error, tCommon("states.errorBody")) })} />
          ) : record.consents.data.length === 0 ? (
            <p className="text-[12.5px] font-semibold text-muted">{t("consentsEmpty")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {record.consents.data.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                  <span>{c.kind.replace(/_/g, " ")}</span>
                  <span className="flex items-center gap-2">
                    <Pill visual={CONSENT_STATE_META[c.state] ?? { glyph: "○", label: c.state, text: "#64748B", bg: "#F1F5F9" }} />
                    <span className="text-[11px] font-bold text-muted">
                      {c.decidedAt ? t("decidedOn", { date: fmtDate(c.decidedAt, locale) ?? c.decidedAt }) : t("requestedOn", { date: fmtDate(c.requestedAt, locale) ?? c.requestedAt })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
