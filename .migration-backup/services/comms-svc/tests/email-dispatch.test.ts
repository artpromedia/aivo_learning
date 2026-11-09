import test from "node:test";
import assert from "node:assert/strict";

import {
  configuredEmailProviders,
  isPermanentError,
  primaryEmailProvider,
  sendRawWithFailover,
  type ProviderAvailability,
} from "../src/lib/email-dispatch.js";
import type { EmailOptions, SendResult } from "../src/lib/postmark.js";

const BOTH: ProviderAvailability = {
  postmark: () => true,
  sendgrid: () => true,
};
const NONE: ProviderAvailability = {
  postmark: () => false,
  sendgrid: () => false,
};
const OPTIONS: EmailOptions = {
  to: "parent@example.com",
  subject: "s",
  textBody: "b",
};

function providerError(
  fields: { code?: number; statusCode?: number },
  message = "boom",
): Error {
  const err = new Error(message) as Error & {
    code?: number;
    statusCode?: number;
  };
  if (fields.code !== undefined) err.code = fields.code;
  if (fields.statusCode !== undefined) err.statusCode = fields.statusCode;
  return err;
}

test("provider order follows EMAIL_PROVIDER_PRIMARY and skips unconfigured providers", () => {
  assert.equal(primaryEmailProvider({} as NodeJS.ProcessEnv), "postmark");
  assert.equal(
    primaryEmailProvider({
      EMAIL_PROVIDER_PRIMARY: "SendGrid",
    } as NodeJS.ProcessEnv),
    "sendgrid",
  );
  assert.deepEqual(configuredEmailProviders({} as NodeJS.ProcessEnv, BOTH), [
    "postmark",
    "sendgrid",
  ]);
  assert.deepEqual(
    configuredEmailProviders(
      { EMAIL_PROVIDER_PRIMARY: "sendgrid" } as NodeJS.ProcessEnv,
      BOTH,
    ),
    ["sendgrid", "postmark"],
  );
  assert.deepEqual(
    configuredEmailProviders({} as NodeJS.ProcessEnv, {
      postmark: () => false,
      sendgrid: () => true,
    }),
    ["sendgrid"],
  );
  assert.deepEqual(configuredEmailProviders({} as NodeJS.ProcessEnv, NONE), []);
});

test("permanent-error classification: message-level yes; auth/account/rate-limit no", () => {
  // Message-level provider verdicts are permanent.
  assert.equal(isPermanentError(providerError({ code: 406 })), true); // inactive recipient
  assert.equal(isPermanentError(providerError({ code: 300 })), true); // invalid email request
  assert.equal(isPermanentError(providerError({ statusCode: 400 })), true); // bad payload
  // Credential/account problems are fixed by rotation/approval — retry + failover.
  assert.equal(
    isPermanentError(providerError({ code: 10, statusCode: 422 })),
    false,
  ); // bad token
  assert.equal(
    isPermanentError(providerError({ code: 405, statusCode: 422 })),
    false,
  ); // pending review
  assert.equal(
    isPermanentError(providerError({ code: 412, statusCode: 422 })),
    false,
  ); // account inactive
  assert.equal(isPermanentError(providerError({ statusCode: 401 })), false);
  assert.equal(isPermanentError(providerError({ statusCode: 403 })), false);
  assert.equal(isPermanentError(providerError({ statusCode: 429 })), false);
  // Transient infrastructure trouble is never permanent.
  assert.equal(isPermanentError(providerError({ statusCode: 500 })), false);
  assert.equal(isPermanentError(providerError({})), false);
});

test("failover: a retryable primary failure is retried on the fallback provider", async () => {
  const calls: string[] = [];
  const result = await sendRawWithFailover(
    OPTIONS,
    {
      postmark: async () => {
        calls.push("postmark");
        throw providerError({ statusCode: 500 }, "postmark 500");
      },
      sendgrid: async () => {
        calls.push("sendgrid");
        return { messageId: "sg-1", status: "sent" } as SendResult;
      },
    },
    {} as NodeJS.ProcessEnv,
    BOTH,
  );

  assert.deepEqual(calls, ["postmark", "sendgrid"]);
  // SendGrid acceptance is attributed in the stored id; Postmark ids stay bare.
  assert.deepEqual(result, { messageId: "sendgrid:sg-1", status: "sent" });
});

test("failover: primary success never touches the fallback and keeps a bare Postmark id", async () => {
  const calls: string[] = [];
  const result = await sendRawWithFailover(
    OPTIONS,
    {
      postmark: async () => {
        calls.push("postmark");
        return { messageId: "pm-1", status: "sent" } as SendResult;
      },
      sendgrid: async () => {
        calls.push("sendgrid");
        return { messageId: "sg-never", status: "sent" } as SendResult;
      },
    },
    {} as NodeJS.ProcessEnv,
    BOTH,
  );

  assert.deepEqual(calls, ["postmark"]);
  assert.deepEqual(result, { messageId: "pm-1", status: "sent" });
});

test("no failover on a permanent (message-level) error — the envelope is the problem", async () => {
  const calls: string[] = [];
  await assert.rejects(
    () =>
      sendRawWithFailover(
        OPTIONS,
        {
          postmark: async () => {
            calls.push("postmark");
            throw providerError({ code: 406 }, "Inactive recipient");
          },
          sendgrid: async () => {
            calls.push("sendgrid");
            return { messageId: "sg-never", status: "sent" } as SendResult;
          },
        },
        {} as NodeJS.ProcessEnv,
        BOTH,
      ),
    (err: Error & { code?: number }) => {
      assert.equal(err.code, 406); // classification fields intact for the worker
      assert.match(err.message, /Inactive recipient/);
      return true;
    },
  );
  assert.deepEqual(calls, ["postmark"]);
});

test("both providers failing surfaces every attempt and keeps the last error's classification", async () => {
  await assert.rejects(
    () =>
      sendRawWithFailover(
        OPTIONS,
        {
          postmark: async () => {
            throw providerError({ statusCode: 401 }, "postmark says bad token");
          },
          sendgrid: async () => {
            throw providerError({ statusCode: 500 }, "sendgrid says 500");
          },
        },
        {} as NodeJS.ProcessEnv,
        BOTH,
      ),
    (err: Error & { statusCode?: number }) => {
      assert.match(err.message, /postmark: postmark says bad token/);
      assert.match(err.message, /sendgrid: sendgrid says 500/);
      assert.equal(err.statusCode, 500);
      assert.equal(isPermanentError(err), false); // worker will schedule a retry
      return true;
    },
  );
});

test("sendgrid-primary ordering tries SendGrid before Postmark", async () => {
  const calls: string[] = [];
  const result = await sendRawWithFailover(
    OPTIONS,
    {
      postmark: async () => {
        calls.push("postmark");
        return { messageId: "pm-2", status: "sent" } as SendResult;
      },
      sendgrid: async () => {
        calls.push("sendgrid");
        throw providerError({ statusCode: 503 }, "sendgrid maintenance");
      },
    },
    { EMAIL_PROVIDER_PRIMARY: "sendgrid" } as NodeJS.ProcessEnv,
    BOTH,
  );

  assert.deepEqual(calls, ["sendgrid", "postmark"]);
  assert.deepEqual(result, { messageId: "pm-2", status: "sent" });
});

test("no configured provider is an explicit error, not a silent no-op", async () => {
  await assert.rejects(
    () => sendRawWithFailover(OPTIONS, {}, {} as NodeJS.ProcessEnv, NONE),
    /no transactional email provider is configured/i,
  );
});
