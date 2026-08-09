"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, Lock } from "lucide-react";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { DistrictLearnerBrainStatusLine } from "@/components/brain-clone/DistrictBrainStatus";

const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fmtDate(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

/**
 * Per-learner drill-down gate (design §7 — off by default for District).
 * Reads the `perLearnerDrilldown` boolean the settings console stores in the
 * district feature-override row (`district_settings.feature_overrides`);
 * absent or unreadable fails CLOSED, so an individual learner record never
 * opens (and is never even fetched) unless the district turned drill-down on.
 */
const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";
function perLearnerDrilldownEnabled(d: DistrictSettings): boolean {
  const f = d.features.find((x) => x.key === PER_LEARNER_DRILLDOWN_KEY);
  if (f) return f.enabled;
  const raw = d.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return raw === true || raw === "true";
}

function BackLink() {
  const tc = useTranslations("common");
  return (
    <Link
      href="/admin/district/learners"
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
    </Link>
  );
}

/**
 * District → learner detail, behind the tenant drill-down setting. The gate
 * resolves FIRST: while it is off, the learner record is not fetched at all —
 * the page states honestly that drill-down is off and points the admin (every
 * viewer here is a district admin) at the settings toggle. Only a confirmed
 * "on" mounts the real detail view below, which behaves exactly as before.
 */
export default function DistrictLearnerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const settingsRes = useResult(() => api.getDistrictSettings(), []);

  if (settingsRes.status === "loading")
    return <div><BackLink /><Loading label={tc("states.loading")} /></div>;
  if (settingsRes.status === "error")
    return (
      <div>
        <BackLink />
        <ErrorState
          onRetry={settingsRes.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </div>
    );
  if (!settingsRes.data || !perLearnerDrilldownEnabled(settingsRes.data)) {
    return (
      <div>
        <BackLink />
        <EmptyState
          variant="compact"
          icon={<Lock className="size-7" aria-hidden />}
          title={t("drilldownOffTitle")}
          body={t("drilldownOffBody")}
          action={
            <Link
              href="/admin/district/settings"
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 font-heading text-[14px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("drilldownOpenSettings")}
            </Link>
          }
        />
      </div>
    );
  }
  return <LearnerDetailBody id={id} />;
}

/** The pre-existing learner detail view — unchanged behavior once drill-down is on. */
function LearnerDetailBody({ id }: { id: string }) {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const res = useResult(() => api.getDistrictLearner(id), [id]);

  const back = <BackLink />;

  if (res.status === "loading") return <div>{back}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </div>
    );
  const d = res.data;
  if (!d) return <div>{back}<EmptyState title={t("learnerNotFound")} /></div>;

  return (
    <div>
      {back}
      <h1 className="font-heading text-[28px] font-bold text-ink">{d.learner.name}</h1>
      <div className="mb-5 text-sm text-muted-faint">
        {[d.learner.gradeLevel, d.learner.functioningLevel].filter(Boolean).join(" · ") || "—"}
      </div>

      {/* profile */}
      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={tcol("school")} value={d.school?.name ?? null} href={d.school ? `/admin/district/schools/${d.school.id}` : undefined} />
          <Field label={t("parent")} value={d.parent?.name ?? null} sub={d.parent?.email} />
          <Field label={t("grade")} value={d.learner.gradeLevel} />
          <Field label={tcol("level")} value={d.learner.functioningLevel} />
        </div>
      </div>

      {/* R3 — Learning Brain status line (audited drill-down; status only, never insight contents) */}
      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-2 font-heading text-base font-bold text-ink">Learning Brain</div>
        <DistrictLearnerBrainStatusLine learnerId={d.learner.id} />
      </div>

      {/* curriculum + manual override */}
      <div className="mb-5">
        <CurriculumOverride learnerId={d.learner.id} current={d.learner} onSaved={res.reload} />
      </div>

      {/* IEP */}
      <Section title={t("iep")} empty={d.ieps.length === 0} emptyBody={t("noneRecorded")}>
        <TableHead cols={[tcol("status"), t("disability"), t("placement"), t("reviewDate")]} grid="grid-cols-[0.9fr_1.2fr_1fr_1fr]" />
        {d.ieps.map((r) => (
          <div key={r.id} className="grid grid-cols-[0.9fr_1.2fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <span className="text-[12.5px] font-bold text-muted-strong">{r.status ? roleLabel(r.status) : "—"}</span>
            <span className="truncate text-[13px] text-ink">{r.disabilityCategory ?? "—"}</span>
            <span className="truncate text-[13px] text-muted-strong">{r.placement ?? "—"}</span>
            <span className="text-[13px] text-muted-strong">{fmtDate(r.reviewDate)}</span>
          </div>
        ))}
      </Section>

      {/* interventions */}
      <Section title={t("interventions")} empty={d.interventions.length === 0} emptyBody={t("noneRecorded")}>
        <TableHead cols={[t("type"), t("tier"), tcol("status"), t("start"), t("end")]} grid="grid-cols-[1.4fr_0.6fr_1fr_1fr_1fr]" />
        {d.interventions.map((i) => (
          <div key={i.id} className="grid grid-cols-[1.4fr_0.6fr_1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <span className="truncate text-[13px] font-extrabold text-ink">{i.type ?? "—"}</span>
            <span className="text-[13px] text-muted-strong">{i.tier ?? "—"}</span>
            <span className="text-[12.5px] font-bold text-muted-strong">{i.status ? roleLabel(i.status) : "—"}</span>
            <span className="text-[13px] text-muted-strong">{fmtDate(i.startDate)}</span>
            <span className="text-[13px] text-muted-strong">{fmtDate(i.endDate)}</span>
          </div>
        ))}
      </Section>

      {/* sensory */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-2 font-heading text-base font-bold text-ink">{t("sensory")}</div>
        <p className="text-[13px] text-muted-strong">
          {d.sensoryProfile
            ? d.sensoryProfile.name || d.sensoryProfile.presetId || t("sensory")
            : t("noneRecorded")}
        </p>
      </div>
    </div>
  );
}

/**
 * Manual curriculum override (spec §11.4). Shows the learner's current
 * curriculum + a real, wired form that calls the audited identity-svc override
 * endpoint and reloads on success. Authorization (DISTRICT_ADMIN own-tenant /
 * PLATFORM_ADMIN) is enforced server-side; this page already sits behind the
 * district-admin route gate.
 */
function CurriculumOverride({
  learnerId,
  current,
  onSaved,
}: {
  learnerId: string;
  current: {
    districtName?: string | null;
    curriculumFramework?: string | null;
    curriculumSource?: string | null;
    country?: string | null;
  };
  onSaved: () => void;
}) {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [country, setCountry] = React.useState(current.country ?? "US");
  const [zipCode, setZipCode] = React.useState("");
  const [districtId, setDistrictId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const submit = async () => {
    const r = reason.trim();
    if (!r || busy) return;
    setBusy(true);
    setMsg(null);
    const result = await api.overrideLearnerCurriculum(learnerId, {
      reason: r,
      country: country.trim() || undefined,
      zipCode: zipCode.trim() || undefined,
      districtId: districtId.trim() || undefined,
    });
    setBusy(false);
    if (result.status === "success" && result.data?.success !== false) {
      setReason("");
      setZipCode("");
      setDistrictId("");
      setOpen(false);
      setMsg({ ok: true, text: t("overrideSaved") });
      onSaved();
    } else {
      setMsg({ ok: false, text: t("overrideFailed") });
    }
  };

  const sourceManual = current.curriculumSource === "manual_override";

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="font-heading text-base font-bold text-ink">{t("curriculum")}</div>
        {!open && (
          <Button variant="dark" size="sm" onClick={() => { setOpen(true); setMsg(null); }}>
            {t("overrideCurriculum")}
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("curriculumFramework")} value={current.curriculumFramework ?? null} />
        <Field label={t("districtLabel")} value={current.districtName ?? null} />
        <Field
          label={t("curriculumSourceLabel")}
          value={current.curriculumSource ? (sourceManual ? t("sourceManual") : current.curriculumSource) : null}
        />
      </div>

      {open && (
        <div className="mt-4 grid gap-3 border-t border-subtle pt-4">
          <div>
            <Label htmlFor="ov-reason">{t("overrideReason")}</Label>
            <Input id="ov-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("overrideReasonHint")} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="ov-country">{t("overrideCountry")}</Label>
              <Input id="ov-country" value={country} onChange={(e) => setCountry(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ov-zip">{t("overrideZip")}</Label>
              <Input id="ov-zip" value={zipCode} onChange={(e) => setZipCode(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ov-district">{t("overrideDistrictId")}</Label>
              <Input id="ov-district" value={districtId} onChange={(e) => setDistrictId(e.target.value)} />
            </div>
          </div>
          <div className="flex gap-2.5">
            <Button variant="dark" size="sm" onClick={submit} disabled={busy || !reason.trim()}>
              {tc("actions.save")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setOpen(false); setMsg(null); }}>
              {tc("actions.cancel")}
            </Button>
          </div>
        </div>
      )}

      {msg && (
        <p className={`mt-3 text-[13px] font-bold ${msg.ok ? "text-emerald-600" : "text-red-600"}`} role="status">
          {msg.text}
        </p>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  sub,
  href,
}: {
  label: string;
  value: string | null;
  sub?: string | null;
  href?: string;
}) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      {href && value ? (
        <Link href={href} className="text-[14px] font-bold text-primary hover:underline">
          {value}
        </Link>
      ) : (
        <div className="text-[14px] font-bold text-ink">{value || "—"}</div>
      )}
      {sub && <div className="text-[12px] text-muted-faint">{sub}</div>}
    </div>
  );
}

function Section({
  title,
  empty,
  emptyBody,
  children,
}: {
  title: string;
  empty: boolean;
  emptyBody?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 font-heading text-base font-bold text-ink">{title}</div>
      {empty ? <EmptyState title={title} body={emptyBody} /> : children}
    </div>
  );
}

function TableHead({ cols, grid }: { cols: string[]; grid: string }) {
  return (
    <div className={`grid ${grid} gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint`}>
      {cols.map((c) => (
        <span key={c}>{c}</span>
      ))}
    </div>
  );
}
