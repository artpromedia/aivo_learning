/**
 * The owner's L-1 literacy choice, client-safe (finding E2E-13).
 *
 * Option A: reading, writing and speech lessons keep English learning text
 * (`targetLanguage: "en"`). The interface and support layer are localized
 * separately. The server policy (`./server` DEFAULT_POLICY) and
 * data/policy.json are built from and tested against this constant, so the
 * web and mobile apps can state which language literacy lessons use without
 * reading server data, and the statement cannot drift from the policy.
 *
 * No imports: the mobile app aliases this file directly.
 */
export const LITERACY_POLICY = {
  decision: "L-1",
  option: "A",
  /** Canonical subject ids taught as English literacy under option A. */
  subjects: ["reading", "writing", "speech"],
  targetLanguage: "en",
} as const;

export type LiteracyPolicy = typeof LITERACY_POLICY;
