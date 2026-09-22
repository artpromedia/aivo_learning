import { api } from "@mobile/shared";
import type { Learner, Result, Role, RosterStudent } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { listCaregiverLearners } from "@mobile/caregiverScope";
import { threadLearnersFromRoster, type ThreadLearner } from "@/lib/messaging/threadLearners";

/**
 * The signed-in reader's authorized learners for the Messages screen (D01 §2
 * — the current child stays explicit in every state), resolved by
 * RELATIONSHIP, exactly as `LearnerPicker.useGuardianLearners` and the role
 * home screens resolve their own rosters:
 *   parent    → the parent's own roster (`api.listLearnersForParent`);
 *   caregiver → the caregiver's ACCEPTED grants (`listCaregiverLearners`),
 *               each learner read through `api.getLearner`, which the server
 *               re-authorizes — a grant just revoked resolves to nothing
 *               rather than leaking a name (never the parent roster, CGV-01);
 *   teacher   → the class (`api.listStudentsForTeacher`);
 *   therapist → the caseload (`api.listCaseload`);
 *   any other role → nothing (no such list exists for it).
 * One request per role, keyed on the session user, so a teacher never calls
 * the parent-roster endpoint and a caregiver never calls the class one.
 * `threadSubject` then names the thread's child from this list, or says
 * truthfully that it cannot.
 */
export function useThreadLearners(): { list: readonly ThreadLearner[]; loading: boolean } {
  const { role } = useApp();
  const userId = useSessionUserId();
  const r = useData<ThreadLearner[]>(() => fetchThreadLearners(role, userId), [role, userId], []);
  return { list: r.data ?? [], loading: r.status === "loading" };
}

async function fetchThreadLearners(role: Role, userId: string): Promise<Result<ThreadLearner[]>> {
  switch (role) {
    case "parent":
      return mapResult(await api.listLearnersForParent(userId), fromLearners);
    case "caregiver": {
      const grants = await listCaregiverLearners();
      if (grants.status !== "success") return grants as unknown as Result<ThreadLearner[]>;
      const reads = await Promise.all((grants.data ?? []).map((g) => api.getLearner(g.learnerId)));
      return { status: "success", data: fromLearners(reads.flatMap((x) => (x.status === "success" && x.data ? [x.data] : []))) };
    }
    case "teacher":
      return mapResult(await api.listStudentsForTeacher(), threadLearnersFromRoster);
    case "therapist":
      return mapResult(await api.listCaseload(), threadLearnersFromRoster);
    default:
      return present<ThreadLearner[]>([]);
  }
}

function fromLearners(rows: readonly Learner[] | undefined): ThreadLearner[] {
  return (rows ?? []).map((l) => ({ id: l.id, firstName: l.firstName }));
}

function mapResult<W extends readonly (Learner | RosterStudent)[]>(
  r: Result<W>,
  adapt: (rows: W | undefined) => ThreadLearner[],
): Result<ThreadLearner[]> {
  return r.status === "success" ? { status: "success", data: adapt(r.data) } : (r as unknown as Result<ThreadLearner[]>);
}
