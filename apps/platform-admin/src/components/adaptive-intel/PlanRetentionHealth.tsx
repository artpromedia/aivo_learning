// Server-renderable, stateless. The honest cross-plane unavailable console
// for Today-Plan / Retention health — itself the deliverable until the
// aggregate telemetry feed exists (backend dependency 9).
import { MonoCode } from "@/components/intel/IntelChrome";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { PlanRetentionHealthPlane } from "@/lib/adaptive-intel/readers";

export function PlanRetentionHealth({ planes }: { planes: PlanRetentionHealthPlane[] }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {planes.map((plane) => (
          <section key={plane.key} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-sm font-semibold text-ink">{plane.label}</h2>
              <FreshnessBadge freshness={freshnessOf(plane.read.state)} />
            </div>
            <p className="mt-2 font-heading text-[15px] font-semibold text-freshness-unavailable">
              Web-local plane telemetry not yet exported
            </p>
            <p className="mt-1.5 text-[12.5px] font-semibold leading-relaxed text-slate-500">
              The real store for this plane is the web app&apos;s local database
              (<MonoCode>{plane.backingStore}</MonoCode>) and the control plane has no web-app DB
              access by architecture. No figure here is zero — every figure is unknown from this
              console until an aggregate feed serves it.
            </p>
            <p className="mt-2 text-[11.5px] font-semibold text-slate-400">
              Reason: <MonoCode className="text-red-600">{(plane.read.reasonCode ?? "").toUpperCase()}</MonoCode>
            </p>
            <div className="mt-3 border-t border-plane-100 pt-2">
              <SourceLine source={plane.read.source} updated={`read ${utcTime(plane.read.readAt)} UTC`} />
            </div>
          </section>
        ))}
      </div>

      <section className="rounded-[20px] border border-plane-200 bg-plane-50/60 p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">Runbook</h2>
        <ul className="mt-2 space-y-1 text-[12.5px] font-semibold leading-relaxed text-slate-500">
          <li>
            · These planes ARE live for learners: plans and retention checks are composed and
            scored inside apps/web (the self-contained-topology seam). This console being
            unavailable says nothing about the learner experience.
          </li>
          <li>
            · The missing piece is backend dependency 9 — &quot;Aggregate ops telemetry&quot;
            (28-CLAUDE-CODE-BACKEND-DEPENDENCIES.md): an aggregate-only, tenant-scope-enforced
            plan-health / retention-ops feed served by a platform service this console may reach.
          </li>
          <li>
            · When that feed lands, replace <MonoCode>readPlanRetentionHealth</MonoCode>
            {" "}(lib/adaptive-intel/readers.ts) with a real reader — the unavailable state here is
            typed, not hard-coded copy, so the swap is one function.
          </li>
          <li>· Do not proxy the web app&apos;s DB from here — the no-web-DB boundary is deliberate.</li>
        </ul>
      </section>
    </div>
  );
}
