import test from "node:test";
import assert from "node:assert/strict";

import { deliverOne } from "../src/lib/email-worker.js";
import type { ReservedEmailRow } from "../src/lib/email-outbox.js";

function rawRow(): ReservedEmailRow {
  return {
    id: "row-provider-acceptance",
    send_kind: "raw",
    to_email: "learner-parent@example.com",
    subject: "Your AIVO verification link",
    html_body: "<p>Verify</p>",
    text_body: "Verify",
    template_alias: null,
    template_model: null,
    tag: "verify_email",
    reply_to: null,
    metadata: null,
    attempt: 0,
    max_attempts: 6,
  } as ReservedEmailRow;
}

test("deliverOne rejects a provider response that resolved without accepting the message", async () => {
  await assert.rejects(
    () =>
      deliverOne(rawRow(), {
        sendRaw: async () => ({ messageId: "pm-rejected", status: "failed" as const }),
      }),
    /did not accept the message/i,
  );
});

test("deliverOne returns the provider id only for an explicit sent response", async () => {
  const result = await deliverOne(rawRow(), {
    sendRaw: async () => ({ messageId: "pm-accepted", status: "sent" as const }),
  });

  assert.deepEqual(result, { messageId: "pm-accepted" });
});
