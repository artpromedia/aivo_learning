"use client";

/**
 * Admin 3 teacher objective pin (design handoff §16, closure P6): the
 * durable teacher pin on a learner domain's current target objective.
 * The server enforces the D04 projection (curriculum.pin === edit /
 * district authority) and audits the write; a district-managed lock is a
 * server-refused 403 surfaced to the teacher, never a hidden write.
 *
 * B03: district and platform admins (the district authority) reach these
 * child-level routes only with a support reason, collected once per learner
 * per session before anything is read.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Pin, PinOff } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { useResult } from "@/lib/api/useResult";
import { getAdaptiveDomain, listObjectivePins, pinTeacherObjective, unpinTeacherObjective, type SupportAccessOptions } from "@/lib/api/adaptive-learning";
import { useSupportReason } from "@/components/admin/SupportReasonDialog";

function DomainPinRow({ learnerId, tutorSlug, initialPinnedId, districtManaged, adminAccess, access }: {
  learnerId: string;
  tutorSlug: string;
  initialPinnedId: string | null;
  districtManaged: boolean;
  /** The viewer is a district/platform admin: the district authority itself. */
  adminAccess: boolean;
  access: SupportAccessOptions;
}) {
  const t = useTranslations("adaptive.objectivePin");
  const d = useResult(() => getAdaptiveDomain(learnerId, tutorSlug, access), [learnerId, tutorSlug, access.supportReason]);
  const [pinnedId, setPinnedId] = React.useState<string | null>(initialPinnedId);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const detail = d.status === "success" ? d.data : null;
  const objectiveId = detail?.target?.boundSkill?.standardCode ?? detail?.target?.objectiveText ?? null;
  const domainLabel = detail?.subject ?? tutorSlug;

  async function pin() {
    if (!objectiveId) return;
    setBusy(true); setErr(null);
    const res = await pinTeacherObjective(learnerId, tutorSlug, {
      objectiveId,
      objectiveSnapshot: detail?.target ? { objectiveText: detail.target.objectiveText, targetGrade: detail.target.targetGrade } : null,
      districtManaged,
    }, access);
    setBusy(false);
    if (res.status === "success" && res.data) setPinnedId(objectiveId);
    else setErr(res.error?.code === "district_managed_lock" ? t("districtLock") : t("pinFailed"));
  }
  async function unpin() {
    setBusy(true); setErr(null);
    const res = await unpinTeacherObjective(learnerId, tutorSlug, access);
    setBusy(false);
    if (res.status === "success") setPinnedId(null);
    else setErr(t("pinFailed"));
  }

  const pinned = pinnedId !== null;
  const locked = districtManaged && !adminAccess;
  return (
    <div data-testid={`objective-pin-${tutorSlug}`} className="flex items-center justify-between gap-3 rounded-lg border border-warm-100 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-ink">{domainLabel}</p>
        <p className="truncate text-[11.5px] text-muted">
          {pinned ? t("pinned", { objective: pinnedId }) : (objectiveId ? t("unpinned", { objective: objectiveId }) : t("noObjective"))}
        </p>
        {locked ? <p className="text-[11px] font-semibold text-warn">{t("districtLock")}</p> : null}
        {err ? <p role="alert" className="text-[11px] font-semibold text-danger">{err}</p> : null}
      </div>
      {locked ? null : objectiveId ? (
        <Button size="sm" variant={pinned ? "ghost" : "secondary"} disabled={busy} onClick={() => { void (pinned ? unpin() : pin()); }}>
          {pinned ? <PinOff size={13} className="mr-1" /> : <Pin size={13} className="mr-1" />}
          {pinned ? t("unpin") : t("pin")}
        </Button>
      ) : null}
    </div>
  );
}

export function ObjectivePinSection({ learnerId, tutorSlugs, districtManaged, supportReasonRequired = false }: {
  learnerId: string;
  tutorSlugs: string[];
  districtManaged?: boolean;
  /** B03: the viewer is a district/platform admin and must give an access reason first. */
  supportReasonRequired?: boolean;
}) {
  const t = useTranslations("adaptive.objectivePin");
  const tr = useTranslations("supportReason");
  const access = useSupportReason(learnerId, supportReasonRequired);
  if (tutorSlugs.length === 0) return null;
  if (access.blocked) {
    return (
      <Card padding="md" data-testid="objective-pin-section" data-state="support-reason-required">
        <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
        <p className="mb-3 text-[13px] text-muted">{tr("required")}</p>
        <Button size="sm" variant="secondary" data-testid="support-reason-open" onClick={() => { void access.ensureReason(); }}>
          {tr("add")}
        </Button>
        {access.dialog}
      </Card>
    );
  }
  return (
    <PinList
      learnerId={learnerId}
      tutorSlugs={tutorSlugs}
      districtManaged={districtManaged === true}
      adminAccess={supportReasonRequired}
      access={access.options}
    />
  );
}

function PinList({ learnerId, tutorSlugs, districtManaged, adminAccess, access }: {
  learnerId: string;
  tutorSlugs: string[];
  districtManaged: boolean;
  adminAccess: boolean;
  access: SupportAccessOptions;
}) {
  const t = useTranslations("adaptive.objectivePin");
  const pins = useResult(() => listObjectivePins(learnerId, access), [learnerId, access.supportReason]);
  const byTutor = new Map((pins.status === "success" ? pins.data?.pins ?? [] : []).map((p) => [p.tutorSlug, p.objectiveId]));
  return (
    <Card padding="md" data-testid="objective-pin-section">
      <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      <div className="space-y-2">
        {tutorSlugs.map((slug) => (
          <DomainPinRow
            key={slug}
            learnerId={learnerId}
            tutorSlug={slug}
            initialPinnedId={byTutor.get(slug) ?? null}
            districtManaged={districtManaged}
            adminAccess={adminAccess}
            access={access}
          />
        ))}
      </div>
    </Card>
  );
}
