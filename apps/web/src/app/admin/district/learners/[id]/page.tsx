"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import * as api from "@/lib/api";
import type { DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { DistrictLearnerBrainStatusLine } from "@/components/brain-clone/DistrictBrainStatus";
import { DistrictSchoolProctoringCard } from "@/components/admin/school-proctoring/DistrictSchoolProctoringCard";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminEmptyPanel, AdminNotConfiguredPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";

const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fmtDate(s: string | null, missingValue: string): string {
  if (!s) return missingValue;
  const d = new Date(s);
  return isNaN(d.getTime()) ? missingValue : d.toLocaleDateString();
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
  const breadcrumbs = [
    { label: t("districtBreadcrumb"), href: "/admin/district/overview" },
    { label: t("learnersTitle"), href: "/admin/district/learners" },
  ];
  const settingsRes = useResult(() => api.getDistrictSettings(), []);

  if (settingsRes.status === "loading")
    return <div><AdminPageHeader title={t("learnersTitle")} breadcrumbs={breadcrumbs} /><AdminDataGrid<{ id: string }> heading={t("learnersTitle")} columns={[]} state={{ status: "loading" }} rowName={() => t("learnersTitle")} emptyTitle={t("learnersTitle")} /></div>;
  if (settingsRes.status === "error")
    return (
      <div>
        <AdminPageHeader title={t("learnersTitle")} breadcrumbs={breadcrumbs} />
        <AdminUnavailablePanel onRetry={settingsRes.reload} />
      </div>
    );
  if (!settingsRes.data || !perLearnerDrilldownEnabled(settingsRes.data)) {
    return (
      <div>
        <AdminPageHeader title={t("learnersTitle")} breadcrumbs={breadcrumbs} />
        <AdminNotConfiguredPanel
          title={t("drilldownOffTitle")}
          body={t("drilldownOffBody")}
          action={{ label: t("drilldownOpenSettings"), href: "/admin/district/settings" }}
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

  const breadcrumbs = [
    { label: t("districtBreadcrumb"), href: "/admin/district/overview" },
    { label: t("learnersTitle"), href: "/admin/district/learners" },
  ];

  if (res.status === "loading") return <div><AdminPageHeader title={t("learnersTitle")} breadcrumbs={breadcrumbs} /><AdminDataGrid<{ id: string }> heading={t("learnersTitle")} columns={[]} state={{ status: "loading" }} rowName={() => t("learnersTitle")} emptyTitle={t("learnersTitle")} /></div>;
  if (res.status === "error")
    return (
      <div>
        <AdminPageHeader title={t("learnersTitle")} breadcrumbs={breadcrumbs} />
        <AdminUnavailablePanel onRetry={res.reload} />
      </div>
    );
  const d = res.data;
  if (!d) return <div><AdminPageHeader title={t("learnersTitle")} breadcrumbs={breadcrumbs} /><AdminEmptyPanel title={t("learnerNotFound")} /></div>;
  const iepColumns: AdminGridColumn<(typeof d.ieps)[number]>[] = [
    { key: "status", label: tcol("status"), cell: (row) => row.status ? roleLabel(row.status) : t("notRecorded") },
    { key: "disabilityCategory", label: t("disability"), cell: (row) => row.disabilityCategory ?? t("notRecorded") },
    { key: "placement", label: t("placement"), cell: (row) => row.placement ?? t("notRecorded") },
    { key: "reviewDate", label: t("reviewDate"), cell: (row) => fmtDate(row.reviewDate, t("notRecorded")) },
  ];
  const interventionColumns: AdminGridColumn<(typeof d.interventions)[number]>[] = [
    { key: "type", label: t("type"), cell: (row) => row.type ?? t("notRecorded"), cardRole: "title" },
    { key: "tier", label: t("tier"), cell: (row) => row.tier ?? t("notRecorded") },
    { key: "status", label: tcol("status"), cell: (row) => row.status ? roleLabel(row.status) : t("notRecorded") },
    { key: "startDate", label: t("start"), cell: (row) => fmtDate(row.startDate, t("notRecorded")) },
    { key: "endDate", label: t("end"), cell: (row) => fmtDate(row.endDate, t("notRecorded")) },
  ];

  return (
    <div>
      <AdminPageHeader
        title={d.learner.name}
        description={[d.learner.gradeLevel, d.learner.functioningLevel].filter(Boolean).join(" · ") || t("notRecorded")}
        breadcrumbs={[...breadcrumbs, { label: d.learner.name }]}
      />

      {/* profile */}
      <div className="mb-5 rounded-lg border border-default bg-card p-5 ">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={tcol("school")} value={d.school?.name ?? null} href={d.school ? `/admin/district/schools/${d.school.id}` : undefined} emptyValue={t("notRecorded")} />
          <Field label={t("parent")} value={d.parent?.name ?? null} sub={d.parent?.email} emptyValue={t("notRecorded")} />
          <Field label={t("grade")} value={d.learner.gradeLevel} emptyValue={t("notRecorded")} />
          <Field label={tcol("level")} value={d.learner.functioningLevel} emptyValue={t("notRecorded")} />
        </div>
      </div>

      {/* Discovery school proctoring — per-learner district policy control (BD-2 §1.1) */}
      <div className="mb-5">
        <DistrictSchoolProctoringCard learnerId={d.learner.id} learnerName={d.learner.name} />
      </div>

      {/* R3 — Learning Brain status line (audited drill-down; status only, never insight contents) */}
      <div className="mb-5 rounded-lg border border-default bg-card p-5 ">
        <div className="mb-2 font-heading text-base font-bold text-ink">Learning Brain</div>
        <DistrictLearnerBrainStatusLine learnerId={d.learner.id} />
      </div>

      {/* curriculum + manual override */}
      <div className="mb-5">
        <CurriculumOverride learnerId={d.learner.id} current={d.learner} onSaved={res.reload} />
      </div>

      {/* IEP */}
      <AdminDataGrid
        heading={t("iep")}
        columns={iepColumns}
        state={{ status: "ready", rows: d.ieps }}
        rowName={(row) => row.id}
        sourceId="district-learner-detail"
        emptyTitle={t("iep")}
        emptyBody={t("noneRecorded")}
      />

      {/* interventions */}
      <AdminDataGrid
        heading={t("interventions")}
        columns={interventionColumns}
        state={{ status: "ready", rows: d.interventions }}
        rowName={(row) => row.id}
        sourceId="district-learner-detail"
        emptyTitle={t("interventions")}
        emptyBody={t("noneRecorded")}
      />

      {/* sensory */}
      <div className="rounded-lg border border-default bg-card p-5 ">
        <div className="mb-2 font-heading text-base font-bold text-ink">{t("sensory")}</div>
        <p className="text-sm text-muted-strong">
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
  const [country, setCountry] = React.useState(current.country ?? "");
  const [zipCode, setZipCode] = React.useState("");
  const [districtId, setDistrictId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    setCountry(current.country ?? "");
  }, [current.country]);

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
    <div className="rounded-lg border border-default bg-card p-5 ">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="font-heading text-base font-bold text-ink">{t("curriculum")}</div>
        {!open && (
          <Button variant="dark" size="sm" onClick={() => { setOpen(true); setMsg(null); }}>
            {t("overrideCurriculum")}
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label={t("curriculumFramework")} value={current.curriculumFramework ?? null} emptyValue={t("notRecorded")} />
        <Field label={t("districtLabel")} value={current.districtName ?? null} emptyValue={t("notRecorded")} />
        <Field label={t("overrideCountry")} value={current.country ?? null} emptyValue={t("notRecorded")} />
        <Field
          label={t("curriculumSourceLabel")}
          value={current.curriculumSource ? (sourceManual ? t("sourceManual") : current.curriculumSource) : null}
          emptyValue={t("notRecorded")}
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
              <Input
                id="ov-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder={t("notRecorded")}
              />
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
        <p className={`mt-3 text-sm font-bold ${msg.ok ? "text-emerald-600" : "text-red-600"}`} role="status">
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
  emptyValue,
}: {
  label: string;
  value: string | null;
  sub?: string | null;
  href?: string;
  emptyValue: string;
}) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      {href && value ? (
        <Link href={href} className="text-sm font-bold text-primary hover:underline">
          {value}
        </Link>
      ) : (
        <div className="text-sm font-bold text-ink">{value || emptyValue}</div>
      )}
      {sub && <div className="text-xs text-muted-faint">{sub}</div>}
    </div>
  );
}
