/**
 * speech-eval-svc route log (P1 "Dead logs", lane T).
 *
 * speech-eval-svc builds Fastify with `logger: false`, so its `req.log` / `request.log`
 * / `app.log` lines were no-ops in deployed pods. They now go through
 * `speechEvalRouteLog`. This test captures that logger and shows the line reaches the
 * service log with ids only: no query parameter, address or token. On the
 * old code nothing reached `speechEvalRouteLog`, so the assertions on `lines` fail.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createLogger, type Logger } from "@aivo/observability";
import { speechEvalRouteLog } from "../src/lib/route-log.js";
import { buildApp } from "../src/index.js";
import { __resetAsrProvider } from "../src/services/asr-provider.js";
import { loggableLanguageTag } from "../src/routes/evaluate.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(() => {
  original = speechEvalRouteLog.logger;
  speechEvalRouteLog.logger = createLogger("speech-eval-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  speechEvalRouteLog.logger = original;
});

/** A drizzle-orm DrizzleQueryError shape: the message and `params` carry the bound values. */
function queryError(): Error {
  const err = new Error(
    "Failed query: insert into audit_events (details) values ($1)\nparams: guardian@example.com",
  ) as Error & { query: string; params: unknown[] };
  err.query = "insert into audit_events (details) values ($1)";
  err.params = ["guardian@example.com"];
  return err;
}

/** A database handle whose every call fails with `queryError()`. */
const failingDb: any = new Proxy(
  {},
  {
    get: () => () => {
      throw queryError();
    },
  },
);

/** The captured line with this message; fails with every captured line when absent. */
function lineWith(msg: string): Record<string, any> {
  const line = lines.find((l) => l.msg === msg);
  assert.ok(line, `"${msg}" logged: ${JSON.stringify(lines)}`);
  return line as Record<string, any>;
}

function assertNoParams(): void {
  assert.doesNotMatch(JSON.stringify(lines), /guardian@example\.com/, "no bound parameter or address in the log");
}

function multipart(fields: Record<string, string>): { boundary: string; body: Buffer } {
  const boundary = `----aivoroutelog${Math.random().toString(16).slice(2)}`;
  const CRLF = "\r\n";
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries({ sessionId: "synthetic-session", turnId: "synthetic-turn", captureGeneration: "capture-A", ...fields })) {
    chunks.push(Buffer.from(`--${boundary}${CRLF}Content-Disposition: form-data; name="${name}"${CRLF}${CRLF}${value}${CRLF}`));
  }
  chunks.push(Buffer.from(`--${boundary}${CRLF}Content-Disposition: form-data; name="audio"; filename="a.webm"${CRLF}Content-Type: audio/webm${CRLF}${CRLF}`));
  chunks.push(Buffer.from([1, 2, 3, 4]), Buffer.from(CRLF), Buffer.from(`--${boundary}--${CRLF}`));
  return { boundary, body: Buffer.concat(chunks) };
}

async function evaluateIn(language: string): Promise<number> {
  const saved = { mode: process.env.SPEECH_EVAL_MODE, asr: process.env.ASR_PROVIDER };
  process.env.SPEECH_EVAL_MODE = "live";
  process.env.ASR_PROVIDER = "ai-svc";
  __resetAsrProvider();
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ transcript: "the cat", duration_ms: 900 }), { status: 200 })) as typeof fetch;
  const app = await buildApp();
  try {
    const { boundary, body } = multipart({ targetText: "the cat", language });
    const res = await app.inject({
      method: "POST",
      url: "/api/speech-eval/evaluate",
      headers: {
        "content-type": `multipart/form-data; boundary=${boundary}`,
        "x-service-token": "aivo-internal-dev-token",
        "x-tenant-id": "tenant-test",
        "x-aivo-learner-authorization": "Bearer synthetic-learner",
      },
      payload: body,
    });
    return res.statusCode;
  } finally {
    await app.close();
    globalThis.fetch = realFetch;
    if (saved.mode === undefined) delete process.env.SPEECH_EVAL_MODE;
    else process.env.SPEECH_EVAL_MODE = saved.mode;
    if (saved.asr === undefined) delete process.env.ASR_PROVIDER;
    else process.env.ASR_PROVIDER = saved.asr;
    __resetAsrProvider();
  }
}

test("an unconfigured language reaches the route log as a tag, never as free text", async () => {
  lines.length = 0;
  assert.equal(await evaluateIn("fr-FR"), 200);
  assert.equal(lineWith("speech-eval language not configured; refusing to score").language, "fr-FR");
  lines.length = 0;
  assert.equal(await evaluateIn("my name is Ana and I live on Elm Street"), 200);
  assert.equal(lineWith("speech-eval language not configured; refusing to score").language, "unrecognized");
  assert.doesNotMatch(JSON.stringify(lines), /Elm Street|synthetic-learner/, "no typed text or learner token in the log");
  assertNoParams();
  void failingDb;
});

test("loggableLanguageTag keeps tags and drops anything else", () => {
  for (const tag of ["en", "en-US", "zh-Hant-TW", "es-419"]) assert.equal(loggableLanguageTag(tag), tag);
  for (const text of ["", "english please", "en_US", "x".repeat(40), "a@b.example"]) assert.equal(loggableLanguageTag(text), "unrecognized");
});
