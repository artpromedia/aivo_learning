"use client";

import * as React from "react";
import { ClipboardList } from "lucide-react";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import { useTherapistScope } from "@/components/therapist/TherapistScope";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";

export default function TherapistCaseloadPage() {
  const { status, learners, activeLearnerId, setActiveLearnerId, contexts, activeContextIdx } =
    useTherapistScope();
  const ctx = contexts[activeContextIdx];

  if (status === "loading") return <Loading label="…" card />;
  if (status === "no-access")
    return (
      <EmptyState
        title="No caseload yet"
        body="A district admin or parent must assign learners to you before they appear here."
      />
    );

  return (
    <div>
      <TherapistContextSwitcher />
      <h1 className="font-heading text-[28px] font-bold text-ink">My caseload</h1>
      <p className="mt-1 text-[14px] text-muted">
        {ctx?.kind === "district"
          ? "Learners assigned to you in this district."
          : "Learners whose parents invited you directly."}
      </p>

      {learners.length === 0 ? (
        <EmptyState title="No learners in this workspace yet" body="" />
      ) : (
        <ul className="mt-5 space-y-3">
          {learners.map((l) => (
            <li key={l.learnerId}>
              <button
                type="button"
                onClick={() => setActiveLearnerId(l.learnerId)}
                className={
                  "flex w-full items-center gap-3 rounded-[14px] border px-4 py-3 text-left transition " +
                  (l.learnerId === activeLearnerId
                    ? "border-primary bg-primary/5"
                    : "border-default bg-card hover:bg-surface")
                }
              >
                <ClipboardList className="size-5 text-muted" aria-hidden />
                <div className="flex-1">
                  <div className="text-[13.5px] font-bold text-ink">
                    Learner {l.learnerId.slice(0, 8)}…
                  </div>
                  <div className="text-[12.5px] text-muted">
                    {l.relationship.replace(/_/g, " ")} ·{" "}
                    {l.organizationId ? `org ${l.organizationId.slice(0, 6)}…` : "no org"}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
