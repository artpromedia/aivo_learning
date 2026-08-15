// Server-renderable incident record body (spec 12, screen 15) — shared by
// the incidents-table drawer and the /incidents/[incidentId] full page.
// Honesty rules: session impact is a live aggregate or an explicit
// unavailable (never zero); rollback "not recorded" is not "not taken";
// learner impact renders the record's own continuity statement or names its
// absence; every operator action shows its receipt ref (or its absence).
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import {
  ActorKindMark,
  DigestCode,
  IncidentStateChip,
  IncidentTypeWord,
  SeverityChip,
} from "@/components/model-ops/ModelOpsBits";
import type { ModelOpsIncidentRow } from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-400">
        {title}
      </h3>
      {children}
    </section>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-plane-50 py-2 last:border-b-0">
      <span className="text-[12.5px] font-semibold text-slate-500">{k}</span>
      <span className="text-right text-[12.5px] font-bold text-ink">{v}</span>
    </div>
  );
}

/** The full incident record, rendered from REAL adapted fields only. */
export function IncidentRecord({ incident }: { incident: ModelOpsIncidentRow }) {
  const i = incident;
  return (
    <div>
      {/* Header identity line */}
      <div className="flex flex-wrap items-center gap-2">
        <SeverityChip severity={i.severity} />
        <IncidentStateChip state={i.state} />
        <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">
          {i.incidentId}
        </MonoCode>
        <IncidentTypeWord type={i.incidentType} />
      </div>
      <h2 className="mt-1.5 font-heading text-[17px] font-semibold text-ink">{i.title}</h2>

      {/* Kill switch + rollback posture — words, never colour alone */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-slate-500">
        <span>
          kill switch:{" "}
          {i.killSwitchEngaged ? (
            <span className="font-extrabold text-red-700">ENGAGED</span>
          ) : (
            <span className="font-extrabold text-slate-600">NOT engaged</span>
          )}
        </span>
        <span aria-hidden>·</span>
        <span>
          rollback target: {i.rollbackTarget ? <MonoCode>{i.rollbackTarget}</MonoCode> : "—"}
        </span>
        <span aria-hidden>·</span>
        <span>
          rollback taken:{" "}
          {i.rollbackTaken == null ? (
            <span title={COPY.modelOps.rollbackNotRecorded}>—</span>
          ) : i.rollbackTaken ? (
            "yes"
          ) : (
            "no"
          )}
        </span>
      </div>

      <Section title="Affected">
        <div className="rounded-2xl border border-plane-100 px-4">
          <KV k="Model version" v={i.modelVersion ? <MonoCode>{i.modelVersion}</MonoCode> : "—"} />
          <KV
            k="Artifact digest"
            v={i.artifactDigest ? <DigestCode digest={i.artifactDigest} /> : "—"}
          />
          <KV k="Tutor" v={i.tutorKey ?? "—"} />
          <KV k="Tenants" v={i.tenantCount == null ? "—" : i.tenantCount.toLocaleString("en-US")} />
          <KV
            k="Active-session impact"
            v={
              i.sessionImpact == null ? (
                <span title={COPY.modelOps.sessionImpactUnavailable}>—</span>
              ) : (
                i.sessionImpact.toLocaleString("en-US")
              )
            }
          />
          <KV k="Opened (UTC)" v={i.openedAt ? <MonoCode>{i.openedAt}</MonoCode> : "—"} />
        </div>
      </Section>

      <Section title="Timeline · operator actions (UTC)">
        {i.timeline.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-slate-400">
            No timeline events on this record.
          </p>
        ) : (
          <ol className="space-y-2">
            {i.timeline.map((e, idx) => (
              <li key={`${e.at}-${idx}`} className="flex items-start gap-2.5">
                <MonoCode className="mt-0.5 shrink-0 tabular-nums">{e.at}</MonoCode>
                <ActorKindMark kind={e.actorKind} />
                <span className="text-[12.5px] font-semibold leading-snug text-slate-600">
                  {e.text}
                </span>
              </li>
            ))}
          </ol>
        )}
        {i.operatorActions.length > 0 ? (
          <ul className="mt-3 space-y-1.5 rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3">
            {i.operatorActions.map((a, idx) => (
              <li
                key={`${a.at}-${idx}`}
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold text-slate-600"
              >
                <MonoCode className="tabular-nums">{a.at}</MonoCode>
                <span className="font-bold text-ink">{a.action}</span>
                {a.actor ? <span className="text-slate-400">by {a.actor}</span> : null}
                {a.receiptRef ? (
                  <IntelBadge tone="neutral" title="Receipt reference recorded by the server">
                    receipt <MonoCode>{a.receiptRef}</MonoCode>
                  </IntelBadge>
                ) : (
                  <span
                    className="text-slate-300"
                    title="No receipt ref on this action — an absence the record shows, not hides"
                  >
                    receipt —
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </Section>

      <Section title="Evidence & resolution">
        <div className="space-y-2 text-[12.5px] font-semibold leading-relaxed text-slate-600">
          <p>
            <span className="font-extrabold text-ink">Evidence:</span>{" "}
            {i.evidence.length === 0 ? (
              <span className="text-slate-400">none recorded on this record</span>
            ) : (
              i.evidence.map((ev, idx) => (
                <span key={ev}>
                  {idx > 0 ? " · " : null}
                  <MonoCode>{ev}</MonoCode>
                </span>
              ))
            )}
          </p>
          <p>
            <span className="font-extrabold text-ink">Learner impact:</span>{" "}
            {i.learnerImpact ?? (
              <span className="text-slate-400">{COPY.modelOps.incidentImpactNotRecorded}</span>
            )}
          </p>
          <p>
            <span className="font-extrabold text-ink">Mitigation:</span> {i.mitigation ?? "—"}
          </p>
          <p>
            <span className="font-extrabold text-ink">Resolution:</span> {i.resolution ?? "—"}
          </p>
          <p>
            <span className="font-extrabold text-ink">Post-incident review:</span>{" "}
            {i.pirRef ? <MonoCode>{i.pirRef}</MonoCode> : "—"}{" "}
            <span className="text-slate-400">· {COPY.modelOps.incidentPirRule}</span>
          </p>
        </div>
      </Section>
    </div>
  );
}
