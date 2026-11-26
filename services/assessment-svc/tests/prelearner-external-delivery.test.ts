import { test } from "node:test";
import assert from "node:assert/strict";
import { preparationPorts } from "../src/services/prelearner-authority.js";

test("CMP9: preparationPorts.externalDelivery enqueues durable email_outbox row for verified active recipient", async () => {
  assert.ok(preparationPorts.externalDelivery, "externalDelivery port must be wired");
  const executed: unknown[] = [];
  const fakeTx = {
    select() {
      return {
        from() {
          return {
            where() {
              return {
                limit: async () => [
                  { email: "cmp-teacher@example.com", verified: true, off: null },
                ],
              };
            },
          };
        },
      };
    },
    async execute(query: unknown) {
      executed.push(query);
      return [];
    },
  };

  await preparationPorts.externalDelivery.enqueue(fakeTx, {
    kind: "request",
    recipientId: "00000000-0000-4000-8000-000000000001",
    token: "tok-abc-123",
    requestId: "req-1",
    source: "family",
  });
  assert.equal(executed.length, 1, "should execute durable email_outbox insert");
});

test("CMP9: preparationPorts.externalDelivery skips unverified or deactivated recipients", async () => {
  const executed: unknown[] = [];
  const fakeTx = {
    select() {
      return {
        from() {
          return {
            where() {
              return {
                limit: async () => [
                  { email: "unverified@example.com", verified: false, off: null },
                ],
              };
            },
          };
        },
      };
    },
    async execute(query: unknown) {
      executed.push(query);
      return [];
    },
  };

  await preparationPorts.externalDelivery!.enqueue(fakeTx, {
    kind: "reminder",
    recipientId: "00000000-0000-4000-8000-000000000002",
    token: "tok-xyz",
    requestId: "req-2",
    source: "district",
  });
  assert.equal(executed.length, 0, "must not enqueue email for unverified recipient");
});
