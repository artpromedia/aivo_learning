/**
 * C2 test helper: what a stubbed ai-svc returns for one homework chat turn.
 *
 * ai-svc serves the validated text projection of a homework-coaching-action/1
 * object and reports that action beside it. tutor-svc serves a reply only
 * when it comes with a coaching block that passes its own check, so a test's
 * ai-svc stub answers with one — built from the trusted `coaching` context
 * of the request tutor-svc sent, the way ai-svc does.
 */

/** The coaching block for a reply whose whole text is the action's question. */
export function aiCoachingBlock(
  requestBody: any,
  text: string,
  over: { action?: Record<string, unknown>; block?: Record<string, unknown> } = {},
): Record<string, unknown> {
  return {
    schema_version: "homework-coaching-action/1",
    adapter_version: "homework-coaching-adapter/1",
    outcome: "pass",
    source: "model",
    action: {
      action: "ask",
      item_id: requestBody?.coaching?.item_id ?? null,
      work_ref: null,
      feedback: "",
      question: text,
      example_ref: null,
      ...over.action,
    },
    codes: [],
    retried: false,
    ...over.block,
  };
}

/** A whole stubbed ai-svc homework chat body: the text and its coaching block. */
export function aiCoachingReply(
  requestBody: any,
  text: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { response: text, model: "aivo-tutor", coaching: aiCoachingBlock(requestBody, text), ...extra };
}
