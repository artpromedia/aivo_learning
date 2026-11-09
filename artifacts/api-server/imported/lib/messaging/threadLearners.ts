/**
 * The reader's AUTHORIZED learners, in the one shape every messaging surface
 * resolves a thread's child from (D01 §2: "current child … remain explicit").
 *
 * comms-svc names the learner a thread is about by id only
 * (`ThreadsWire.threads[].learnerId`). Which NAME that id has is something
 * each reader already holds, by relationship, on the client:
 *   - a parent has their own roster (`api.listLearnersForParent` → `Learner`);
 *   - a caregiver has the learners behind their ACCEPTED grants (web
 *     `useCaregiverScope().learners` + `nameFor`; mobile `listCaregiverLearners`
 *     + `api.getLearner`, re-authorized per read);
 *   - a teacher has their class (`api.listStudentsForTeacher` → `RosterStudent`);
 *   - a therapist has their caseload (`api.listCaseload` → `RosterStudent`).
 * Each of those is the list the same role app renders its own roster from —
 * relationship-scoped server-side — so a name resolved against it is one the
 * reader is authorized to see. Nothing here fetches; the two helpers only
 * reshape what a surface already read.
 *
 * `threadSubject(convo, learners)` (messages/threadScope.ts) then answers
 * "about {child}" when the thread's id is in this list, "not about one child"
 * when the thread names no learner, and the truthful "about a learner not in
 * your list" when the id is not here — never a guessed name.
 *
 * Dependency-free on purpose: the Expo app's node suite imports the shared
 * messaging modules by relative path.
 */

export interface ThreadLearner {
  id: string;
  /**
   * The name the reader's own roster gives the learner: a parent's roster
   * carries first names; a teacher's / therapist's / caregiver's carries the
   * display name the roster read returned. Rendered verbatim in
   * `parent.messages.about` ("about {child}").
   */
  firstName: string;
}

/** A teacher's class or a therapist's caseload (`RosterStudent { id, name }`). */
export function threadLearnersFromRoster(
  rows: readonly { id: string; name: string }[] | null | undefined,
): ThreadLearner[] {
  return (rows ?? []).flatMap((r) => (r.name.trim() ? [{ id: r.id, firstName: r.name.trim() }] : []));
}

/**
 * The caregiver's granted learners, named by a resolver that returns null for
 * a learner whose profile the caregiver may not read (web `CaregiverScope`'s
 * `nameFor`). An unnamed learner is LEFT OUT rather than shown as an id, so
 * the thread then reads as "about a learner not in your list" — a name is
 * never invented from a key.
 */
export function threadLearnersFromNamed(
  ids: readonly string[],
  nameFor: (id: string) => string | null | undefined,
): ThreadLearner[] {
  return ids.flatMap((id) => {
    const name = nameFor(id)?.trim();
    return name ? [{ id, firstName: name }] : [];
  });
}
