"use client";

import * as React from "react";
import type { RosterStudent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { threadLearnersFromNamed, threadLearnersFromRoster, type ThreadLearner } from "@/lib/messaging/threadLearners";
import { useOptionalCaregiverScope } from "@/components/caregiver/CaregiverScope";

/** The role apps that mount the shared `RoleMessages` inbox. */
export type RoleInboxRole = "teacher" | "therapist" | "caregiver";

/**
 * The reader's authorized learners for the role inbox (D01 §2 — the current
 * child stays explicit), from the list the SAME role app already renders its
 * roster from, relationship-scoped server-side:
 *   teacher   → `listStudentsForTeacher()` (family-svc: the teacher's ACCEPTED
 *               class links);
 *   therapist → `listCaseload()` (the therapist's caseload);
 *   caregiver → `CaregiverScope` (ACCEPTED grants, each name resolved by a
 *               re-authorized profile read; a name the caregiver may not read
 *               stays unresolved and the thread then says so).
 * Nothing is fetched for a role that has no such list. The empty list while a
 * read is in flight yields the truthful `scope.unresolvedChild` caption, the
 * same transient the parent inbox shows until its roster resolves.
 */
export function useRoleThreadLearners(role: RoleInboxRole): readonly ThreadLearner[] {
  const roster = useResult<RosterStudent[]>(
    () =>
      role === "teacher"
        ? api.listStudentsForTeacher()
        : role === "therapist"
          ? api.listCaseload()
          : Promise.resolve({ status: "success" as const, data: [] }),
    [role],
    { identity: role, enabled: role !== "caregiver" },
  );
  const caregiver = useOptionalCaregiverScope();
  const caregiverIds = caregiver?.learners.map((l) => l.learnerId).join(",") ?? "";
  const nameFor = caregiver?.nameFor;
  return React.useMemo(() => {
    if (role === "caregiver") {
      return nameFor ? threadLearnersFromNamed(caregiverIds ? caregiverIds.split(",") : [], nameFor) : [];
    }
    return threadLearnersFromRoster(roster.data);
  }, [role, roster.data, caregiverIds, nameFor]);
}
