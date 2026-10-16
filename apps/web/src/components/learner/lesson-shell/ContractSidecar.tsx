"use client";

/**
 * WS8 E dev/QA overlay — renders the LessonInstructionContract the session
 * was served under (the same object the parent's "Why this lesson?" explains
 * in plain words). NEVER learner UI: it mounts only when
 * NEXT_PUBLIC_AIVO_CONTRACT_SIDECAR=true, which no production build sets.
 */
import * as React from "react";
import { useResult } from "@/lib/api/useResult";
import { getSessionAdaptiveSummary } from "@/lib/api/adaptive-learning";

export function contractSidecarEnabled(env: Record<string, string | undefined> = process.env as Record<string, string | undefined>): boolean {
  return String(env.NEXT_PUBLIC_AIVO_CONTRACT_SIDECAR ?? "").toLowerCase() === "true";
}

export function ContractSidecar({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const r = useResult(() => getSessionAdaptiveSummary(learnerId, sessionId), [learnerId, sessionId]);
  if (r.status !== "success" || !r.data?.contract) return null;
  const c = r.data.contract;
  const conf = r.data.conformance;
  const rows: Array<[string, string]> = [
    ["target", `${c.standardCodes.join(", ") || "—"} · grade ${c.targetGrade} · ${c.authority ?? "aivo_default"} · ${c.curriculumVersionId ?? "no version pin"} · ${c.targetStatus}`],
    ["bridge", c.bridgeSkills.length ? c.bridgeSkills.map((b) => `${b.id} (${b.title})`).join("; ") : "none"],
    ["reading demand", `grade-${c.readingDemand} text (independent of the target grade)`],
    ["language", `instruction ${c.instructionLanguage}`],
    ["accommodations", c.requiredAccommodations.length ? `${c.requiredAccommodations.join(", ")} · required · never faded` : "none required"],
    ["served role", conf ? `${conf.servedRole} · ${conf.fullyVerified ? "fully verified" : conf.hardFailure ? "HARD FAILURE" : "unresolved checks"}` : "no conformance record"],
    ["checks", conf ? conf.checks.map((k) => `${k.check}=${k.verdict}`).join(" · ") : "—"],
    ["source", `${r.data.contentSource ?? "unknown"}${r.data.fallbackReason ? ` · ${r.data.fallbackReason}` : ""}`],
    ["contract", `${c.digest.slice(0, 19)}…`],
  ];
  return (
    <aside aria-label="Instruction contract (dev overlay)" className="mt-4 rounded-xl border border-dashed border-slate-400 bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
      <div className="mb-1 font-bold text-amber-300">DEV · not shown to the learner · instruction contract behind this screen</div>
      <dl className="grid grid-cols-[120px_1fr] gap-x-2 gap-y-0.5">
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-slate-400">{k}</dt>
            <dd className="break-words">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </aside>
  );
}
