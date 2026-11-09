import { useTranslations } from "next-intl";
import { Card, Badge } from "@/components/primitives";
import type { Operator } from "@/components/auth/useStepUp";
import { ServeModeRollback } from "./ServeModeRollback";
import { gatewayTone, isSilentFallback, serveModeTone } from "@/lib/serve-mode/parse";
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
  const copy = useTranslations("paA.generationHealth");
  const common = useTranslations("platformB.common");
  const { row, fallback, gateway, serves } = view;
  const notes = [
    row.killSwitch.state === "engaged" ? copy("notesKilled", { source: row.killSwitch.source ?? copy("unknown") }) : row.killSwitch.state === "clear" ? copy("notesClear", { source: row.killSwitch.source ?? copy("unknown") }) : copy("notesUnknown"),
    row.sourceModes.exported && row.sourceModes.totalServes != null ? row.sourceModes.totalServes === 0 ? copy("notesNoServes") : copy("notesMix", { mix: row.sourceModes.bySource.map((part) => `${part.label} ${part.value}`).join(" · ") }) : copy("notesNoMix"),
    copy("notesCertification", { state: row.scorecard.state, detail: row.scorecard.detail ?? "" }),
  ];
  if (row.sourceModes.unknownSourceServes > 0) notes.push(copy("notesSourceBug", { count: row.sourceModes.unknownSourceServes }));
  const envLabel = row.environment.name ?? copy("environmentNotIdentified");
  const fallbackKnown = row.sourceModes.bySource.some((part) => part.label === "authored_fallback");

  return (
    <>
      <h2 className="mb-2 mt-8 font-heading text-base font-semibold text-ink">{copy("serveModesHonestSourcing")}</h2>

      <Card>
        {/* ── the environment row ─────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-heading text-base font-semibold text-ink">
            {row.environment.name ?? copy("environmentNotIdentified")}
          </span>
          {row.mode ? (
            <Badge tone={serveModeTone(row.mode)}>
              {/* The mode is an environment VALUE — rendered verbatim, never title-cased. */}
              <span className="font-mono normal-case">{row.mode}</span>
            </Badge>
          ) : (
            <Badge tone="warn">{copy("modeUnknown")}</Badge>
          )}
          {row.killSwitch.state === "engaged" ? <Badge tone="neutral">{copy("generationKilled")}</Badge> : null}
          <span className="ms-auto text-xs font-semibold text-slate-500">
            {row.environment.source
              ? copy("environmentFromValue0", { value0: String(row.environment.source) })
              : copy("noRuntimeValueIdentifiesThisEnvironment")}
          </span>
        </div>

        <p className="mt-2 text-xs font-semibold text-slate-500">
          {row.mode
            ? copy("modeEvidencedByTheGenerationModePersistedOn")
            : copy("effectiveAIVOLESSONSCRIPTMODEIsUnknown", { value0: String(row.modeUnknownReason) })}
        </p>

        <ul className="mt-3 space-y-1.5">
          {notes.map((note) => (
            <li key={note} className="flex gap-2 text-xs text-slate-600">
              <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-md bg-slate-300" />
              <span>{note}</span>
            </li>
          ))}
        </ul>

        {view.metricsUnavailable ? (
          <p className="mt-2.5 text-xs font-semibold text-amber-800">
            {" "}{copy("learningSvcMetricsCouldNotBeRead2")}{" "}</p>
        ) : null}

        <p className="mt-3 text-xs font-semibold text-slate-500">
          {" "}{copy("oneControlPlaneReadsOneEnvironmentThe")}{" "}</p>

        {/* ── the two tiles ───────────────────────────────────────────── */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Authored fallback rate */}
          <div className="rounded-xl border border-plane-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500">
                {" "}{copy("authoredFallbackRate")}{" "}</span>
              <Badge tone="info">{copy("sinceProcessStart")}</Badge>
            </div>
            <div className="mt-1.5 font-heading text-xl font-semibold tabular-nums text-ink">
              {!fallbackKnown || fallback.ratePct == null ? (
                <span className="text-sm text-freshness-unavailable" title={copy("thisFigureCouldNotBeReadIt")}>
                  {" "}{copy("unavailable")}{" "}</span>
              ) : (
                `${fallback.ratePct.toFixed(1)}%`
              )}
            </div>
            {fallbackKnown && fallback.ratePct != null ? (
              <div className="mt-px text-xs font-semibold text-slate-500">
                {fallback.fallbackServes} {" "}{copy("of")}{" "}{fallback.totalServes} {" "}{copy("committedServes")}{" "}</div>
            ) : null}

            <p className="mt-2.5 text-xs font-semibold text-slate-500">
              {" "}{copy("everyFallbackCarriesItsTypedReasonSilent")}{" "}</p>

            {!fallbackKnown || fallback.untypedFallbacks == null ? (
              <p className="mt-1.5 text-xs font-semibold text-amber-800">
                {" "}{copy("thatInvariantCouldNotBeCHECKEDHere")}{" "}</p>
            ) : fallback.untypedFallbacks > 0 || fallback.hasUnlabelledReason ? (
              <p className="mt-1.5 text-xs font-bold text-rose-700">
                {" "}{copy("schemaViolation")}{" "}{fallback.untypedFallbacks} {" "}{copy("authoredFallbackServeSCarryNoTyped")}{" "}{fallback.hasUnlabelledReason ? copy("andAReasonSampleArrivedUnlabelled") : ""}.
              </p>
            ) : (
              <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                {" "}{copy("checkedAgainstTheCountersEveryCountedFallback")}{" "}</p>
            )}

            {fallback.byReason.length > 0 ? (
              <ul className="mt-2.5 space-y-1">
                {fallback.byReason.map((d) => (
                  <li key={d.label} className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-slate-500">{d.label}</span>
                    <span className="ms-auto font-bold text-ink">{d.value}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs font-semibold text-slate-500">
                {" "}{copy("noFallbackReasonSamplesExportedTheBreakdown")}{" "}</p>
            )}

            <p className="mt-2.5 text-xs font-semibold text-slate-500">
              {" "}{copy("theDesignAsksForA7Day")}{" "}</p>
          </div>

          {/* Gateway health */}
          <div className="rounded-xl border border-plane-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500">
                {" "}{copy("gatewayHealth")}{" "}</span>
              <Badge tone={gatewayTone(gateway)}>
                {gateway.state === "read" ? gateway.status : gateway.state === "not_configured" ? copy("notConfigured") : copy("unknown")}
              </Badge>
            </div>

            {gateway.state === "not_configured" ? (
              <p className="mt-2 text-xs font-semibold text-slate-500">
                {" "}{copy("aISVCURLIsNotConfiguredFor")}{" "}</p>
            ) : gateway.state === "unreachable" ? (
              <p className="mt-2 text-xs font-semibold text-amber-800">{gateway.detail}</p>
            ) : (
              <>
                <div className="mt-1.5 font-heading text-xl font-semibold tabular-nums text-ink">
                  {gateway.keysPresent}/{gateway.providersConfigured.length}
                  <span className="ms-1.5 text-sm font-semibold text-slate-500">{copy("providerKeysPresent")}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {gateway.providersConfigured.map((p) => (
                    <Badge key={p.provider} tone={p.configured ? "ok" : "neutral"}>
                      {p.provider}: {p.configured ? copy("key") : copy("noKey")}
                    </Badge>
                  ))}
                </div>
                <p className="mt-2.5 text-xs font-semibold text-slate-600">
                  {gateway.lockedOutModels.length} {" "}{copy("of")}{" "}{gateway.modelPriority.length} {" "}{copy("modelsUnderModerationLockout")}{" "}{gateway.lockedOutModels.length > 0 ? `: ${gateway.lockedOutModels.join(", ")}` : ""}.
                </p>
                {gateway.mockMode ? (
                  <p className="mt-1.5 text-xs font-bold text-amber-800">
                    {" "}{copy("aIMOCK1ThisGatewayReturnsCanned")}{" "}</p>
                ) : null}
              </>
            )}

            <p className="mt-2.5 text-xs font-semibold text-slate-500">
              {" "}{copy("readFromAiSvcSKeylessReadiness")}{" "}</p>
          </div>
        </div>
      </Card>

      {/* ── lesson.source_served sample ───────────────────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-base font-semibold text-ink">
        {" "}{copy("lessonSourceServedRecentServes")}{" "}</h2>
      <Card>
        {serves.state === "read" && serves.records.length > 0 ? (
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead>
                <tr className="text-xs font-extrabold text-slate-500">
                  <th scope="col" className="pb-2 pe-3 font-extrabold">{copy("tutor")}</th>
                  <th scope="col" className="pb-2 pe-3 font-extrabold">{copy("contentSource")}</th>
                  <th scope="col" className="pb-2 pe-3 font-extrabold">{copy("generationMode")}</th>
                  <th scope="col" className="pb-2 pe-3 font-extrabold">{copy("fallbackReason")}</th>
                  <th scope="col" className="pb-2 font-extrabold">{copy("servedAt")}</th>
                </tr>
              </thead>
              <tbody>
                {serves.records.map((r, i) => (
                  <tr key={`${r.servedAt ?? "no-ts"}:${r.tutor ?? "no-tutor"}:${i}`} className="border-t border-plane-100">
                    <td className="py-1.5 pe-3 font-mono text-ink">{r.tutor ?? copy("unknown")}</td>
                    <td className="py-1.5 pe-3 font-mono text-ink">{r.contentSource ?? copy("unknown")}</td>
                    <td className="py-1.5 pe-3 font-mono text-slate-600">{r.generationMode ?? copy("unknown")}</td>
                    <td className="py-1.5 pe-3 font-mono text-slate-600">
                      {r.fallbackReason ?? (isSilentFallback(r) ? <span className="font-bold text-rose-700">{copy("missingSchemaViolation")}</span> : copy("unavailable"))}
                    </td>
                    <td className="py-1.5 font-mono text-slate-600">{r.servedAt ?? copy("unknown")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : serves.state === "read" ? (
          <p className="text-xs font-semibold text-slate-500">
            {" "}{copy("learningSvcReturnedNoServeRowsA")}{" "}</p>
        ) : serves.state === "not_configured" ? (
          <p className="text-xs font-semibold text-slate-500">
            {" "}{copy("lEARNINGSVCURLIsNotConfiguredFor")}{" "}</p>
        ) : serves.state === "endpoint_absent" ? (
          <p className="text-xs font-semibold text-amber-800">
            {" "}{copy("theRunningLearningSvcBuildExportsNo2")}{" "}<span className="font-mono">{serves.path}</span> {" "}{copy("read")}{serves.detail}{copy("perServeProvenanceISPersistedLessonSessions")}{" "}</p>
        ) : (
          <p className="text-xs font-semibold text-amber-800">
            {" "}{"learning-svc"}{" "}<span className="font-mono">{serves.path}</span> {serves.detail} {" "}{copy("recentServesAreUnknownNotEmpty")}{" "}</p>
        )}
      </Card>

      {/* ── rollback ──────────────────────────────────────────────────── */}
      <h2 className="mb-2 mt-8 font-heading text-base font-semibold text-ink">{copy("rollback")}</h2>
      <Card className="border-red-200">
        <p className="text-xs font-semibold text-slate-600">
          {" "}{copy("rollingBackToAuthoredOnlyIsA")}{" "}</p>
        <p className="mt-2 text-xs font-semibold text-slate-500">
          {" "}{copy("thePlatformExposesNoVersionedConfigDomain")}{" "}</p>
        {canRollBack ? (
          <ServeModeRollback
            operator={operator}
            environmentLabel={envLabel}
            killSwitchEngaged={
              row.killSwitch.state === "unknown" ? null : row.killSwitch.state === "engaged"
            }
          />
        ) : (
          <p className="mt-3 text-xs font-semibold text-slate-500">
            {" "}{copy("yourOperatorRoleDoesNotManageFeature")}{" "}<span className="font-mono">{"feature_flags:write"}</span> {" "}{copy("andAFreshStepUpAdminSvc")}{" "}</p>
        )}
      </Card>
    </>
  );
}
