/** Open only a server-classified, relative destination. A learner sees only their own
 * neutral discovery route; an adult opens their own request or authorized collection.
 * `labelKey` is a catalog key under the `assessmentEcosystem` namespace, so each
 * host renders the row's label in the viewer's locale. */
export function preparationInboxTarget(
  destination:
    | { v: number; kind: string; path: string | null; learnerId: string | null }
    | null
    | undefined,
  learnerAccount?: string,
) {
  if (!destination || destination.v !== 1 || !destination.path) return null;
  const { path, kind, learnerId } = destination;
  if (
    !learnerAccount &&
    kind === "assessment_request" &&
    /^\/assessment-request\/[A-Za-z0-9_-]{43}$/.test(path)
  )
    return { path, labelKey: "preparation.inbox.openAssessment" };
  if (kind !== "learner") return null;
  if (learnerAccount && path === "/learner/baseline")
    return { path, labelKey: "preparation.inbox.openDiscovery" };
  const match =
    /^\/discovery-preparation\/([A-Za-z0-9-]+)\?source=(family|district)$/.exec(
      path,
    );
  if (
    !match ||
    (learnerAccount && match[1] !== learnerAccount) ||
    (learnerId && learnerId !== match[1])
  )
    return null;
  return {
    path,
    labelKey: learnerAccount
      ? "preparation.inbox.openDiscovery"
      : "preparation.inbox.openBoard",
  };
}
