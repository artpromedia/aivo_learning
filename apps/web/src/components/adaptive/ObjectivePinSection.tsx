"use client";

/**
 * Admin 3 teacher objective pin (design handoff §16, closure P6): the
 * durable teacher pin on a learner domain's current target objective.
 * The server enforces the D04 projection (curriculum.pin === edit /
 * district authority) and audits the write; a district-managed lock is a
 * server-refused 403 surfaced to the teacher, never a hidden write.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Pin, PinOff } from "lucide-react";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { useResult } from "@/lib/api/useResult";
import { getAdaptiveDomain, listObjectivePins, pinTeacherObjective, unpinTeacherObjective } from "@/lib/api/adaptive-learning";

function DomainPinRow({ learnerId, tutorSlug, initialPinnedId, districtManaged }: {
  learnerId: string;
  tutorSlug: string;
  initialPinnedId: string | null;
  districtManaged: boolean;
}) {
  const t = useTranslations("adaptive.objectivePin");
  const d = useResult(() => getAdaptiveDomain(learnerId, tutorSlug), [learnerId, tutorSlug]);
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
    });
    setBusy(false);
    if (res.status === "success" && res.data) setPinnedId(objectiveId);
    else setErr(res.error?.code === "district_managed_lock" ? t("districtLock") : t("pinFailed"));
  }
  async function unpin() {
    setBusy(true); setErr(null);
    const res = await unpinTeacherObjective(learnerId, tutorSlug);
    setBusy(false);
    if (res.status === "success") setPinnedId(null);
    else setErr(t("pinFailed"));
  }

  const pinned = pinnedId !== null;
  return (
    <div data-testid={`objective-pin-${tutorSlug}`} className="flex items-center justify-between gap-3 rounded-lg border border-warm-100 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-ink">{domainLabel}</p>
        <p className="truncate text-[11.5px] text-muted">
          {pinned ? t("pinned", { objective: pinnedId }) : (objectiveId ? t("unpinned", { objective: objectiveId }) : t("noObjective"))}
        </p>
        {districtManaged ? <p className="text-[11px] font-semibold text-warn">{t("districtLock")}</p> : null}
        {err ? <p role="alert" className="text-[11px] font-semibold text-danger">{err}</p> : null}
      </div>
      {districtManaged ? null : objectiveId ? (
        <Button size="sm" variant={pinned ? "ghost" : "secondary"} disabled={busy} onClick={() => { void (pinned ? unpin() : pin()); }}>
          {pinned ? <PinOff size={13} className="mr-1" /> : <Pin size={13} className="mr-1" />}
          {pinned ? t("unpin") : t("pin")}
        </Button>
      ) : null}
    </div>
  );
}

export function ObjectivePinSection({ learnerId, tutorSlugs, districtManaged }: {
  learnerId: string;
  tutorSlugs: string[];
  districtManaged?: boolean;
}) {
  const t = useTranslations("adaptive.objectivePin");
  const pins = useResult(() => listObjectivePins(learnerId), [learnerId]);
  const byTutor = new Map((pins.status === "success" ? pins.data?.pins ?? [] : []).map((p) => [p.tutorSlug, p.objectiveId]));
  if (tutorSlugs.length === 0) return null;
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
            districtManaged={districtManaged === true}
          />
        ))}
      </div>
    </Card>
  );
}
