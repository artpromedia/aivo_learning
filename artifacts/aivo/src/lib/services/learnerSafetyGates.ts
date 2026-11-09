/**
 * Learner-message safety gates (Profile Visibility & Recap pack §1). The
 * service-side learner chats (tutor-svc homework helper and tutor chat)
 * screen the learner's words with the shared safety route and answer with
 * the deterministic safe line — but the durable adult notification is owned
 * HERE (the web safety notifier). This declarative table names the proxied
 * learner-message paths whose safety-routed replies the BFF must escalate,
 * and for which it serves the safe line itself if the service cannot be
 * reached. Lives outside the route file because Next.js route modules may
 * only export handlers.
 */
const LEARNER_MESSAGE_GATES: Array<{ svc: string; pattern: RegExp; channel: "homework_helper" | "tutor_chat" }> = [
  { svc: "tutor", pattern: /^api\/tutors\/homework\/session\/[^/]+\/message$/, channel: "homework_helper" },
  { svc: "tutor", pattern: /^api\/tutor\/session\/[^/]+\/message$/, channel: "tutor_chat" },
];

/** The learner-message channel a proxied POST addresses, or null. */
export function learnerMessageGate(svc: string, segments: string[]): { channel: "homework_helper" | "tutor_chat" } | null {
  const joined = segments.join("/");
  for (const gate of LEARNER_MESSAGE_GATES) {
    if (gate.svc === svc && gate.pattern.test(joined)) return { channel: gate.channel };
  }
  return null;
}

/** The learner's typed message from a proxied JSON body (never throws). */
export function learnerMessageOf(body: ArrayBuffer | undefined): string | null {
  if (!body || body.byteLength === 0 || body.byteLength > 64 * 1024) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body).toString("utf8")) as { message?: unknown };
    return typeof parsed?.message === "string" ? parsed.message : null;
  } catch {
    return null;
  }
}
