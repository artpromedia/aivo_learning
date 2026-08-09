import { Card, Badge } from "@/components/primitives";
import type { Operator } from "@/components/auth/useStepUp";
import { ServeModeRollback } from "./ServeModeRollback";
import { gatewayTone, isSilentFallback, serveModeNotes, serveModeTone } from "@/lib/serve-mode/parse";
import type { ServeModeView } from "@/lib/serve-mode/server";

/**
 * Serve modes & honest sourcing (platform lens of the Adult & Admin Console
 * design). Server-rendered from real readings only — every "unknown" below is
 * a real unknown, and no tile is allowed to read healthy on absent telemetry.
 */
export function ServeModePanel({
  view,
  canRollBack,
  operator,
}: {
  view: ServeModeView;
  canRollBack: boolean;
  operator: Operator;
}) {
  const { row, fallback, gateway, serves } = view;
  const envLabel = row.environment.name ?? "this environment";

  return (
    <>
      <h2 className="mb-2 mt-8 font-heading text-[15px] font-semibold text-ink">Serve modes & honest sourcing</h2>

      <Card>
        {/* ── the environment row ─────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-heading text-[15px] font-semibold text-ink">
            {row.environment.name ?? "Environment not identified"}
          </span>
          {row.mode ? (
            <Badge tone={serveModeTone(row.mode)}>
              {/* The mode is an environment VALUE — rendered verbatim, never title-cased. */}
              <span className="font-mono normal-case">{row.mode}</span>
            </Badge>
          ) : (
            <Badge tone="warn">mode unknown</Badge>
          )}
          {row.killSwitch.state === "engaged" ? <Badge tone="neutral">generation killed</Badge> : null}
          <span className="ms-auto text-[11.5px] font-semibold text-slate-500">
            {row.environment.source
              ? `environment from ${row.environment.source}`
              : "no runtime value identifies this environment"}
          </span>
        </div>

        <p className="mt-2 text-[12.5px] font-semibold text-slate-500">
          {row.mode
            ? "Mode evidenced by the generationMode persisted on the most recent lesson serve — what actually served, not what a config file says."
            : `Effective AIVO_LESSON_SCRIPT_MODE is unknown: ${row.modeUnknownReason}. It is NOT assumed to be authored_only.`}
        </p>

        <ul className="mt-3 space-y-1.5">
          {serveModeNotes(row).map((note) => (
            <li key={note} className="flex gap-2 text-[12.5px] text-slate-600">
              <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-slate-300" />
              <span>{note}</span>
            </li>
          ))}
        </ul>

        {view.metricsUnavailable ? (
          <p className="mt-2.5 text-[12.5px] font-semibold text-amber-800">
            learning-svc /metrics could not be read at all, so every counter-derived figure on this panel is unknown —
            not zero, and not healthy.
          </p>
        ) : null}

        <p className="mt-3 text-[11.5px] font-semibold text-slate-500">
          One control plane reads one environment. The serve mode of any OTHER environment is not readable from here —
          that console is deployed beside its own services.
        </p>

        {/* ── the two tiles ───────────────────────────────────────────── */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Authored fallback rate */}
          <div className="rounded-2xl border border-plane-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                Authored fallback rate
              </span>
              <Badge tone="info">since process start</Badge>
            </div>
            <div className="mt-1.5 font-heading text-[22px] font-semibold tabular-nums text-ink">
              {fallback.ratePct == null ? (
                <span className="text-[14px] text-freshness-unavailable" title="This figure could not be read. It is not zero.">
                  Unavailable
                </span>
              ) : (
                `${fallback.ratePct.toFixed(1)}%`
              )}
            </div>
            {fallback.ratePct != null ? (
              <div className="mt-px text-[11.5px] font-semibold text-slate-400">
                {fallback.fallbackServes} of {fallback.totalServes} committed serves
              </div>
            ) : null}

            <p className="mt-2.5 text-[11.5px] font-semibold text-slate-500">
              Every fallback carries its typed reason — silent fallback is a schema violation.
            </p>

            {fallback.untypedFallbacks == null ? (
              <p className="mt-1.5 text-[11.5px] font-semibold text-amber-800">
                That invariant could not be CHECKED here: one of lesson_generation_total /
                lesson_authored_fallback_total is not exported by the running build.
              </p>
            ) : fallback.untypedFallbacks > 0 || fallback.hasUnlabelledReason ? (
              <p className="mt-1.5 text-[12px] font-bold text-rose-700">
                Schema violation: {fallback.untypedFallbacks} authored_fallback serve(s) carry no typed reason
                {fallback.hasUnlabelledReason ? ", and a reason sample arrived unlabelled" : ""}.
              </p>
            ) : (
              <p className="mt-1.5 text-[11.5px] font-semibold text-emerald-700">
                Checked against the counters: every counted fallback is accounted for by a typed reason.
              </p>
            )}

            {fallback.byReason.length > 0 ? (
              <ul className="mt-2.5 space-y-1">
                {fallback.byReason.map((d) => (
                  <li key={d.label} className="flex items-center gap-2 text-[12px]">
                    <span className="font-mono text-slate-500">{d.label}</span>
                    <span className="ms-auto font-bold text-ink">{d.value}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[11.5px] font-semibold text-slate-500">
                No fallback-reason samples exported — the breakdown is unknown, not empty.
              </p>
            )}

            <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
              The design asks for a 7-day window. These are instantaneous counter reads, cumulative since the
              learning-svc process started; a true 7-day rate needs a range query against the metrics backend, which
              the control plane has no configured reader for. The window is stated rather than assumed.
            </p>
          </div>

          {/* Gateway health */}
          <div className="rounded-2xl border border-plane-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                Gateway health
              </span>
              <Badge tone={gatewayTone(gateway)}>
                {gateway.state === "read" ? gateway.status : gateway.state === "not_configured" ? "not configured" : "unknown"}
              </Badge>
            </div>

            {gateway.state === "not_configured" ? (
              <p className="mt-2 text-[12.5px] font-semibold text-slate-500">
                AI_SVC_URL is not configured for the control plane — provider-key presence and moderation lockouts
                cannot be read here. Unknown, not healthy.
              </p>
            ) : gateway.state === "unreachable" ? (
              <p className="mt-2 text-[12.5px] font-semibold text-amber-800">{gateway.detail}</p>
            ) : (
              <>
                <div className="mt-1.5 font-heading text-[22px] font-semibold tabular-nums text-ink">
                  {gateway.keysPresent}/{gateway.providersConfigured.length}
                  <span className="ms-1.5 text-[13px] font-semibold text-slate-400">provider keys present</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {gateway.providersConfigured.map((p) => (
                    <Badge key={p.provider} tone={p.configured ? "ok" : "neutral"}>
                      {p.provider}: {p.configured ? "key" : "no key"}
                    </Badge>
                  ))}
                </div>
                <p className="mt-2.5 text-[12.5px] font-semibold text-slate-600">
                  {gateway.lockedOutModels.length} of {gateway.modelPriority.length} models under moderation lockout
                  {gateway.lockedOutModels.length > 0 ? `: ${gateway.lockedOutModels.join(", ")}` : ""}.
                </p>
                {gateway.mockMode ? (
                  <p className="mt-1.5 text-[12px] font-bold text-amber-800">
                    AI_MOCK=1 — this gateway returns canned responses. Nothing it serves is a real model output.
                  </p>
                ) : null}
              </>
            )}

            <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
              Read from ai-svc&apos;s keyless readiness document (configured keys, model priority, circuit-breaker
              lockouts). No live-call probe is issued from this console — a probe that spends tokens per page view
              would be both a cost bug and a fake signal.
            </p>
          </div>
        </div>
      </Card>

      {/* ── lesson.source_served sample ───────────────────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-[15px] font-semibold text-ink">
        lesson.source_served — recent serves
      </h2>
      <Card>
        {serves.state === "read" && serves.records.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[12.5px]">
              <thead>
                <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th scope="col" className="pb-2 pe-3 font-extrabold">Tutor</th>
                  <th scope="col" className="pb-2 pe-3 font-extrabold">Content source</th>
                  <th scope="col" className="pb-2 pe-3 font-extrabold">Generation mode</th>
                  <th scope="col" className="pb-2 pe-3 font-extrabold">Fallback reason</th>
                  <th scope="col" className="pb-2 font-extrabold">Served at</th>
                </tr>
              </thead>
              <tbody>
                {serves.records.map((r, i) => (
                  <tr key={`${r.servedAt ?? "no-ts"}:${r.tutor ?? "no-tutor"}:${i}`} className="border-t border-plane-100">
                    <td className="py-1.5 pe-3 font-mono text-ink">{r.tutor ?? "—"}</td>
                    <td className="py-1.5 pe-3 font-mono text-ink">{r.contentSource ?? "—"}</td>
                    <td className="py-1.5 pe-3 font-mono text-slate-600">{r.generationMode ?? "—"}</td>
                    <td className="py-1.5 pe-3 font-mono text-slate-600">
                      {r.fallbackReason ?? (isSilentFallback(r) ? <span className="font-bold text-rose-700">missing (schema violation)</span> : "—")}
                    </td>
                    <td className="py-1.5 font-mono text-slate-600">{r.servedAt ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : serves.state === "read" ? (
          <p className="text-[12.5px] font-semibold text-slate-500">
            learning-svc returned no serve rows — a truthful empty result, not a failed read.
          </p>
        ) : serves.state === "not_configured" ? (
          <p className="text-[12.5px] font-semibold text-slate-500">
            LEARNING_SVC_URL is not configured for the control plane — serve provenance cannot be read in this
            environment.
          </p>
        ) : serves.state === "endpoint_absent" ? (
          <p className="text-[12.5px] font-semibold text-amber-800">
            The running learning-svc build exports no <span className="font-mono">{serves.path}</span> read
            ({serves.detail}). Per-serve provenance IS persisted (lesson_sessions.content_source /
            generation_mode / fallback_reason) and evented as lesson.source_served, but no platform-scoped endpoint
            publishes it yet — a named backend gap. Nothing is reconstructed from counters and shown as a serve.
          </p>
        ) : (
          <p className="text-[12.5px] font-semibold text-amber-800">
            learning-svc <span className="font-mono">{serves.path}</span> {serves.detail} — recent serves are unknown,
            not empty.
          </p>
        )}
      </Card>

      {/* ── rollback ──────────────────────────────────────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-[15px] font-semibold text-ink">Rollback</h2>
      <Card className="border-red-200">
        <p className="text-[12.5px] font-semibold text-slate-600">
          Rolling back to authored_only is a high-risk platform write: it requires a fresh step-up, a reason, and it is
          recorded to the audit log with the operator identity and timestamp by admin-svc. Learners in session finish
          the script they were already served.
        </p>
        <p className="mt-2 text-[11.5px] font-semibold text-slate-500">
          The platform exposes no versioned config domain for AIVO_LESSON_SCRIPT_MODE, so this control writes the
          AIVO_FEATURE_GENERATED_LESSONS kill switch — the mechanism that forces authored_only regardless of the mode
          value. What that write reaches, and what it does not, is spelled out before you confirm.
        </p>
        {canRollBack ? (
          <ServeModeRollback
            operator={operator}
            environmentLabel={envLabel}
            killSwitchEngaged={
              row.killSwitch.state === "unknown" ? null : row.killSwitch.state === "engaged"
            }
          />
        ) : (
          <p className="mt-3 text-[12.5px] font-semibold text-slate-500">
            Your operator role does not manage feature flags, so the rollback control is not offered here. The write
            requires <span className="font-mono">feature_flags:write</span> and a fresh step-up; admin-svc enforces
            both regardless of what this page renders.
          </p>
        )}
      </Card>
    </>
  );
}
