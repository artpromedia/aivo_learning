"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, Circle, CircleDot, Copy, KeyRound, Link2, Plus, Trash2 } from "lucide-react";
import {
  deleteLtiPlatform,
  getLtiPosture,
  getLtiToolConfiguration,
  listLtiPlatforms,
  mintLtiDynamicRegistrationToken,
  registerLtiPlatform,
  updateLtiPlatform,
  type LtiPlatform,
} from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { statValue } from "@/lib/admin-dashboard/grid-state";
import { cn } from "@/lib/cn";

/**
 * District-scoped LTI 1.3 LMS installation and verification section (I04).
 *
 * Kept explicitly separate from Classroom Sync and OneRoster CSV/REST:
 * - Exposes AIVO's public tool configuration (OIDC login, launch URL, JWKS,
 *   Deep Linking URL, scopes) for LMS setup.
 * - Mints short-lived tenant-bound dynamic registration links ONLY inside the
 *   explicit registration flow (cleared on dismiss/reload).
 * - Supports manual platform registration, deployment management, and removal.
 * - Displays tenant-scoped launch, Deep Linking / NRPS / AGS verification posture.
 */
export function LtiSetupSection() {
  const t = useTranslations("admin.integrations.classroomSync");
  const { toast } = useToast();

  const label = (key: string, fallback: string, values?: Record<string, string | number>) =>
    t.has(key) ? t(key as never, values) : fallback;

  const toolConfig = useResult(() => getLtiToolConfiguration(), []);
  const platforms = useResult(() => listLtiPlatforms(), []);
  const posture = useResult(() => getLtiPosture(), []);

  const [showManualForm, setShowManualForm] = React.useState(false);
  const [issuer, setIssuer] = React.useState("");
  const [clientId, setClientId] = React.useState("");
  const [jwksUrl, setJwksUrl] = React.useState("");
  const [authTokenUrl, setAuthTokenUrl] = React.useState("");
  const [authLoginUrl, setAuthLoginUrl] = React.useState("");
  const [platformLabel, setPlatformLabel] = React.useState("");
  const [deploymentId, setDeploymentId] = React.useState("");
  const [savingPlatform, setSavingPlatform] = React.useState(false);

  const [dynRegLabel, setDynRegLabel] = React.useState("");
  const [mintingDynReg, setMintingDynReg] = React.useState(false);
  const [dynRegLink, setDynRegLink] = React.useState<{ url: string; expiresAt: string } | null>(null);

  const [addingDeploymentFor, setAddingDeploymentFor] = React.useState<string | null>(null);
  const [extraDeploymentId, setExtraDeploymentId] = React.useState("");
  const [extraDeploymentLabel, setExtraDeploymentLabel] = React.useState("");
  const [busyPlatformId, setBusyPlatformId] = React.useState<string | null>(null);

  async function copyText(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(label("lti.copied", `Copied ${what}`, { what }), { tone: "success" });
    } catch {
      toast(label("lti.copyFailed", "Copy unavailable in this browser"), { tone: "error" });
    }
  }

  async function handleMintDynamicRegistration(e: React.FormEvent) {
    e.preventDefault();
    setMintingDynReg(true);
    const res = await mintLtiDynamicRegistrationToken(dynRegLabel.trim() ? { label: dynRegLabel.trim() } : undefined);
    setMintingDynReg(false);
    if (res.status === "success" && res.data) {
      setDynRegLink({ url: res.data.registrationUrl, expiresAt: res.data.expiresAt });
      toast(label("lti.dynRegMinted", "Generated single-use dynamic registration link"), { tone: "success" });
    } else {
      toast(label("lti.dynRegFailed", "Could not generate dynamic registration link"), {
        tone: "error",
      });
    }
  }

  async function handleRegisterPlatform(e: React.FormEvent) {
    e.preventDefault();
    if (!issuer.trim() || !clientId.trim() || !jwksUrl.trim() || !authTokenUrl.trim() || !authLoginUrl.trim()) {
      toast(label("lti.requiredFieldsError", "Issuer, client ID, JWKS URL, token URL, and OIDC login URL are required."), {
        tone: "error",
      });
      return;
    }
    setSavingPlatform(true);
    const res = await registerLtiPlatform({
      issuer: issuer.trim(),
      clientId: clientId.trim(),
      jwksUrl: jwksUrl.trim(),
      authTokenUrl: authTokenUrl.trim(),
      authLoginUrl: authLoginUrl.trim(),
      label: platformLabel.trim() || undefined,
      deployments: deploymentId.trim() ? [{ deploymentId: deploymentId.trim() }] : undefined,
    });
    setSavingPlatform(false);
    if (res.status === "success") {
      toast(label("lti.platformSaved", "LTI 1.3 platform saved"), { tone: "success" });
      setShowManualForm(false);
      setIssuer("");
      setClientId("");
      setJwksUrl("");
      setAuthTokenUrl("");
      setAuthLoginUrl("");
      setPlatformLabel("");
      setDeploymentId("");
      platforms.reload();
      posture.reload();
    } else {
      toast(label("lti.platformSaveFailed", "Could not register LTI platform"), { tone: "error" });
    }
  }

  async function handleAddDeployment(platform: LtiPlatform, e: React.FormEvent) {
    e.preventDefault();
    if (!extraDeploymentId.trim()) return;
    setBusyPlatformId(platform.id);
    const nextDeployments = [
      ...platform.deployments.map((d) => ({
        deploymentId: d.deploymentId,
        ...(d.label ? { label: d.label } : {}),
      })),
      {
        deploymentId: extraDeploymentId.trim(),
        ...(extraDeploymentLabel.trim() ? { label: extraDeploymentLabel.trim() } : {}),
      },
    ];
    const res = await updateLtiPlatform(platform.id, { deployments: nextDeployments });
    setBusyPlatformId(null);
    if (res.status === "success") {
      toast(label("lti.deploymentAdded", "Deployment added"), { tone: "success" });
      setAddingDeploymentFor(null);
      setExtraDeploymentId("");
      setExtraDeploymentLabel("");
      platforms.reload();
      posture.reload();
    } else {
      toast(label("lti.deploymentAddFailed", "Could not update deployments"), { tone: "error" });
    }
  }

  async function handleDeletePlatform(platform: LtiPlatform) {
    setBusyPlatformId(platform.id);
    const res = await deleteLtiPlatform(platform.id);
    setBusyPlatformId(null);
    if (res.status === "success") {
      toast(label("lti.platformDeleted", "LTI platform registration removed"), { tone: "success" });
      platforms.reload();
      posture.reload();
    } else {
      toast(label("lti.platformDeleteFailed", "Could not remove platform"), { tone: "error" });
    }
  }

  const postureData = posture.data;
  const platformList = platforms.data ?? [];
  const cfg = toolConfig.data;
  const scopes = cfg?.scopes ?? [];
  const supportsDeepLinking = Boolean(cfg?.deepLinkUrl);
  const supportsNrps = scopes.some((s) => s.includes("nrps") || s.includes("contextmembership"));
  const supportsAgs = scopes.some((s) => s.includes("ags") || s.includes("score") || s.includes("lineitem"));

  return (
    <section aria-labelledby="lti-setup-heading" className="mt-9 space-y-4" data-testid="district-lti-section">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="lti-setup-heading" className="text-base font-extrabold text-ink">
            {label("lti.title", "LTI 1.3 LMS installation & verification")}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {label(
              "lti.subtitle",
              "Register Canvas, Schoology, Moodle, or other LTI 1.3 platforms for single-sign-on launches, Deep Linking, NRPS, and AGS grade return — separate from Classroom Sync.",
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowManualForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-sm bg-action px-3.5 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover"
        >
          <Plus className="size-3.5" aria-hidden />
          {label("lti.registerButton", "Register LTI platform")}
        </button>
      </div>

      {/* ── LTI Verification Posture ────────────────────────────────────── */}
      {posture.status === "error" ? (
        <AdminUnavailablePanel onRetry={posture.reload} />
      ) : (
        <div className="space-y-2">
          <AdminStatStrip
            sourceId="district-lti-posture"
            label={label("lti.postureLabel", "LTI 1.3 readiness & passback posture")}
            items={[
              {
                id: "platforms",
                label: label("lti.statPlatforms", "Registered platforms"),
                value: statValue(postureData?.platforms.total ?? null, new Intl.NumberFormat()),
              },
              {
                id: "deployments",
                label: label("lti.statDeployments", "Enabled deployments"),
                value: statValue(postureData?.deployments.registered ?? null, new Intl.NumberFormat()),
                tone: (postureData?.deployments.registered ?? 0) > 0 ? "ok" : "warn",
              },
              {
                id: "launches",
                label: label("lti.statLaunches", "Verified contexts"),
                value: statValue(postureData?.launches.contexts ?? null, new Intl.NumberFormat()),
              },
              {
                id: "passback",
                label: label("lti.statPassbackPosted", "AGS scores posted"),
                value: statValue(postureData?.gradePassback.posted ?? null, new Intl.NumberFormat()),
                tone: (postureData?.gradePassback.failed ?? 0) > 0 || (postureData?.gradePassback.dead ?? 0) > 0 ? "warn" : "ok",
              },
            ]}
          />
          {postureData ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="font-bold">{label("lti.lastLaunchLabel", "Last verified launch:")}</span>
              <span>
                {postureData.launches.lastLaunchAt
                  ? new Date(postureData.launches.lastLaunchAt).toLocaleString()
                  : label("lti.neverLaunched", "No LTI launches recorded yet")}
              </span>
              {postureData.deployments.autoRecorded > 0 ? (
                <span className="rounded-chip bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                  {label("lti.autoRecordedNotice", "{count} deployment awaiting registration confirmation", {
                    count: postureData.deployments.autoRecorded,
                  })}
                </span>
              ) : null}
              {postureData.gradePassback.failed + postureData.gradePassback.dead > 0 ? (
                <span className="rounded-chip bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                  {label("lti.passbackIssues", "{failed} failed · {dead} exhausted AGS passback", {
                    failed: postureData.gradePassback.failed,
                    dead: postureData.gradePassback.dead,
                  })}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* ── AIVO Tool Configuration & Capabilities ──────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-card border border-default bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-ink">
              {label("lti.toolConfigTitle", "Aivo LTI 1.3 tool configuration")}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-chip bg-surface px-2 py-0.5 text-xs font-bold text-muted-strong">
              <KeyRound className="size-3" aria-hidden /> LTI 1.3
            </span>
          </div>
          {toolConfig.status === "error" ? (
            <AdminUnavailablePanel onRetry={toolConfig.reload} />
          ) : cfg ? (
            <>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className={cn("rounded-pill border px-2 py-0.5 font-bold", supportsDeepLinking ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-default text-muted")}>
                  Deep Linking: {supportsDeepLinking ? "Supported" : "Unavailable"}
                </span>
                <span className={cn("rounded-pill border px-2 py-0.5 font-bold", supportsNrps ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-default text-muted")}>
                  NRPS: {supportsNrps ? "Supported" : "Optional"}
                </span>
                <span className={cn("rounded-pill border px-2 py-0.5 font-bold", supportsAgs ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-default text-muted")}>
                  AGS grade return: {supportsAgs ? "Supported" : "Optional"}
                </span>
              </div>
              <dl className="space-y-2 text-xs">
                {[
                  [label("lti.fieldLoginUrl", "OIDC Initiate Login URL"), cfg.loginUrl],
                  [label("lti.fieldLaunchUrl", "Redirect / Launch URL"), cfg.launchUrl],
                  [label("lti.fieldJwksUrl", "Public Keyset (JWKS) URL"), cfg.jwksUrl],
                  [label("lti.fieldDeepLinkUrl", "Deep Linking Target URI"), cfg.deepLinkUrl],
                ].map(([fieldLabel, url]) => (
                  <div key={fieldLabel} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5">
                    <div className="min-w-0">
                      <dt className="font-bold text-muted">{fieldLabel}</dt>
                      <dd className="truncate font-mono text-ink">{url}</dd>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(url, fieldLabel)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-default bg-card px-2 py-1 font-extrabold text-ink-2 hover:bg-surface"
                    >
                      <Copy className="size-3" aria-hidden />
                      {label("lti.copy", "Copy")}
                    </button>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className="text-xs text-muted">{label("lti.loadingConfig", "Loading tool endpoints…")}</p>
          )}
        </div>

        {/* ── Short-lived Dynamic Registration Flow ─────────────────────── */}
        <div className="rounded-card border border-default bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-ink">
              {label("lti.dynRegTitle", "IMS Dynamic Registration (recommended)")}
            </h3>
            <Link2 className="size-4 text-muted" aria-hidden />
          </div>
          <p className="text-xs text-muted">
            {label(
              "lti.dynRegBody",
              "Generate a short-lived, district-bound registration URL to paste into your LMS external tool setup. Never reuse a link across districts.",
            )}
          </p>
          <form onSubmit={(e) => void handleMintDynamicRegistration(e)} className="flex flex-wrap items-end gap-2">
            <label className="min-w-[180px] flex-1 text-xs font-bold text-ink">
              {label("lti.dynRegLabelField", "LMS label (optional)")}
              <input
                value={dynRegLabel}
                onChange={(e) => setDynRegLabel(e.target.value)}
                placeholder="District Canvas Production"
                className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink outline-none focus:border-primary"
              />
            </label>
            <button
              type="submit"
              disabled={mintingDynReg}
              className="rounded-sm bg-action px-3.5 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40"
            >
              {mintingDynReg
                ? label("lti.dynRegMinting", "Generating…")
                : label("lti.dynRegGenerate", "Generate registration link")}
            </button>
          </form>

          {dynRegLink ? (
            <div data-testid="lti-dynreg-link-box" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
              <p className="font-extrabold text-amber-900">
                {label("lti.dynRegActiveHeading", "Short-lived registration URL (paste into LMS before {time})", {
                  time: new Date(dynRegLink.expiresAt).toLocaleTimeString(),
                })}
              </p>
              <p className="break-all font-mono text-amber-950">{dynRegLink.url}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(dynRegLink.url, "dynamic registration URL")}
                  className="rounded-sm bg-amber-700 px-2.5 py-1 font-extrabold text-white hover:bg-amber-800"
                >
                  {label("lti.copyUrl", "Copy link")}
                </button>
                <button
                  type="button"
                  onClick={() => setDynRegLink(null)}
                  className="rounded-sm border border-amber-300 bg-card px-2.5 py-1 font-extrabold text-amber-900"
                >
                  {label("lti.dismiss", "Hide")}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Manual Platform Registration Form ───────────────────────────── */}
      {showManualForm ? (
        <form
          onSubmit={(e) => void handleRegisterPlatform(e)}
          data-testid="lti-manual-form"
          className="grid gap-3 rounded-card border border-default bg-card p-4 sm:grid-cols-2"
        >
          <h3 className="text-sm font-extrabold text-ink sm:col-span-2">
            {label("lti.manualTitle", "Manual LMS platform registration")}
          </h3>
          <label className="text-xs font-bold text-ink">
            {label("lti.labelField", "Friendly label (optional)")}
            <input
              value={platformLabel}
              onChange={(e) => setPlatformLabel(e.target.value)}
              placeholder="Canvas Production"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="text-xs font-bold text-ink">
            {label("lti.issuerField", "Issuer URL *")}
            <input
              required
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              placeholder="https://canvas.instructure.com"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="text-xs font-bold text-ink">
            {label("lti.clientIdField", "Client ID *")}
            <input
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="10000000000001"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="text-xs font-bold text-ink">
            {label("lti.deploymentIdField", "Initial Deployment ID (recommended)")}
            <input
              value={deploymentId}
              onChange={(e) => setDeploymentId(e.target.value)}
              placeholder="1:abcdef"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="text-xs font-bold text-ink">
            {label("lti.jwksUrlField", "Platform JWKS URL *")}
            <input
              required
              value={jwksUrl}
              onChange={(e) => setJwksUrl(e.target.value)}
              placeholder="https://sso.canvaslms.com/api/lti/security/jwks"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="text-xs font-bold text-ink">
            {label("lti.authLoginUrlField", "Platform OIDC Auth URL *")}
            <input
              required
              value={authLoginUrl}
              onChange={(e) => setAuthLoginUrl(e.target.value)}
              placeholder="https://sso.canvaslms.com/api/lti/authorize_redirect"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="text-xs font-bold text-ink sm:col-span-2">
            {label("lti.authTokenUrlField", "Platform OAuth2 Access Token URL *")}
            <input
              required
              value={authTokenUrl}
              onChange={(e) => setAuthTokenUrl(e.target.value)}
              placeholder="https://sso.canvaslms.com/login/oauth2/token"
              className="mt-1 w-full rounded-sm border border-default bg-card px-3 py-1.5 text-xs text-ink"
            />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={savingPlatform}
              className="rounded-sm bg-action px-4 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40"
            >
              {savingPlatform ? label("lti.saving", "Saving…") : label("lti.savePlatform", "Save LTI platform")}
            </button>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="rounded-sm border border-default px-4 py-2 text-xs font-extrabold text-ink-2"
            >
              {label("canvasConnect.cancel", "Cancel")}
            </button>
          </div>
        </form>
      ) : null}

      {/* ── Registered Platforms List ───────────────────────────────────── */}
      {platforms.status === "error" ? (
        <AdminUnavailablePanel onRetry={platforms.reload} />
      ) : platformList.length === 0 ? (
        <div className="rounded-card border border-default bg-card p-4 text-xs text-muted">
          {label("lti.emptyPlatforms", "No LTI 1.3 LMS platforms registered for this district yet.")}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {platformList.map((p) => {
            const hasDeployment = p.deployments.length > 0;
            const busy = busyPlatformId === p.id;
            return (
              <article key={p.id} className="rounded-card border border-default bg-card p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-ink">{p.label || p.issuer}</div>
                    <div className="truncate font-mono text-xs text-muted">
                      {p.issuer} · {p.clientId}
                    </div>
                  </div>
                  <span
                    className={cn(
                      "rounded-chip px-2.5 py-0.5 text-xs font-extrabold",
                      hasDeployment ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800",
                    )}
                  >
                    {hasDeployment ? (
                      <>
                        <BadgeCheck className="me-1 inline size-3.5" aria-hidden />
                        {label("lti.deploymentReady", "{count} deployment(s) ready", { count: p.deployments.length })}
                      </>
                    ) : (
                      <>
                        <CircleDot className="me-1 inline size-3.5" aria-hidden />
                        {label("lti.deploymentPending", "Pending deployment ID")}
                      </>
                    )}
                  </span>
                </div>

                {p.deployments.length > 0 ? (
                  <ul className="flex flex-wrap gap-1.5 text-xs">
                    {p.deployments.map((d) => (
                      <li key={d.id} className="rounded-pill border border-default bg-surface px-2.5 py-0.5 font-mono text-ink-2">
                        {d.deploymentId}
                        {d.label ? ` (${d.label})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">
                    {label(
                      "lti.noDeploymentsHint",
                      "Add a deployment ID or run your first LTI launch from the LMS to verify deployment readiness.",
                    )}
                  </p>
                )}

                {addingDeploymentFor === p.id ? (
                  <form onSubmit={(e) => void handleAddDeployment(p, e)} className="flex flex-wrap gap-2 pt-1">
                    <input
                      required
                      value={extraDeploymentId}
                      onChange={(e) => setExtraDeploymentId(e.target.value)}
                      placeholder="Deployment ID"
                      className="rounded-sm border border-default bg-card px-2.5 py-1 text-xs text-ink"
                    />
                    <input
                      value={extraDeploymentLabel}
                      onChange={(e) => setExtraDeploymentLabel(e.target.value)}
                      placeholder="Label (optional)"
                      className="rounded-sm border border-default bg-card px-2.5 py-1 text-xs text-ink"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-sm bg-action px-3 py-1 text-xs font-extrabold text-action-fg"
                    >
                      {label("lti.add", "Add")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingDeploymentFor(null)}
                      className="rounded-sm border border-default px-3 py-1 text-xs font-extrabold text-ink-2"
                    >
                      {label("canvasConnect.cancel", "Cancel")}
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setAddingDeploymentFor(p.id);
                        setExtraDeploymentId("");
                        setExtraDeploymentLabel("");
                      }}
                      className="rounded-sm border border-default px-2.5 py-1 text-xs font-extrabold text-ink-2 hover:bg-surface"
                    >
                      {label("lti.addDeployment", "Add deployment")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeletePlatform(p)}
                      className="inline-flex items-center gap-1 rounded-sm border border-red-200 px-2.5 py-1 text-xs font-extrabold text-red-700 hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 className="size-3" aria-hidden />
                      {label("lti.remove", "Remove")}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
