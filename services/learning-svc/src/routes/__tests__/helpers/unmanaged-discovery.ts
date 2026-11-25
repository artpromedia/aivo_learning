/**
 * Test-only: answers learning-svc's discovery gate read (discovery_brain_gate)
 * as an UNMANAGED learner in fake-database suites, so suites written before
 * the discovery hold keep exercising their own behaviour. It lives under src
 * so the suites under src/routes/__tests__ stay inside the service rootDir;
 * tests/helpers/discovery-release.ts re-exports it.
 */


/** `discovery_brain_gate` for a learner with no discovery registry row (an existing learner): not managed, never held. */
export const UNMANAGED_RELEASE = { managed: false, active_revision_id: null, active_profile_version: null, brain_id: null } as const;

/** True for the gate read (src/services/discovery-release.ts): a drizzle `sql` naming discovery_brain_gate. */
export function isDiscoveryGateQuery(query: unknown): boolean {
  const chunks = (query as { queryChunks?: unknown[] } | null)?.queryChunks;
  return Array.isArray(chunks) && chunks.some((c) => Array.isArray((c as { value?: unknown })?.value) && (c as { value: string[] }).value.join("").includes("discovery_brain_gate"));
}

/**
 * A fake database's `execute` that answers the discovery gate read as an
 * unmanaged learner (in the result shape the fake uses: `{ rows }` or a bare
 * array) and passes every other query to the fake's own `execute`.
 */
export function withUnmanagedDiscovery(execute: (query: any) => unknown, shape: "rows" | "array" = "rows") {
  return async (query: any): Promise<any> => {
    if (isDiscoveryGateQuery(query)) return shape === "array" ? [{ ...UNMANAGED_RELEASE }] : { rows: [{ ...UNMANAGED_RELEASE }] };
    return execute(query);
  };
}
