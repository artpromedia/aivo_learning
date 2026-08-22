/**
 * The bound-fetch idiom (WS-R4): native `fetch` must never be stored bare on
 * an object property — invoking it method-style detaches the receiver and
 * throws "Illegal invocation" in browser-like runtimes (the 2026-08-21 Clerk
 * exchange outage class). The rest-spread arrow keeps the receiver correct.
 *
 * The `as typeof fetch` cast restores fetch's FULL overloaded type: when more
 * than one lib declaration of fetch merges (DOM + undici in the mobile
 * typecheck env), `Parameters<typeof fetch>` collapses to the LAST overload's
 * narrower `RequestInfo` — which is not assignable to a `typeof fetch`
 * parameter and broke the Mobile CI typecheck at every call site that
 * annotated the arrow inline. The cast is sound: the wrapper forwards
 * whatever it is given to the real fetch, unchanged.
 */
export const boundFetch = ((...args: Parameters<typeof fetch>) =>
  fetch(...args)) as typeof fetch;
