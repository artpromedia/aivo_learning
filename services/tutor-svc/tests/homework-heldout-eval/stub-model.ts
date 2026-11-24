/**
 * C4 — the STUB model gateway of the harness self-test.
 *
 * HARNESS SELF-TEST ONLY. This is not a model. It answers the model-serving
 * invoke contract with scripted text so the harness itself can be tested:
 * that it drives the real routes, records the raw candidate apart from what
 * the server delivered, and reports a delivered answer when one gets through.
 * Nothing it returns says anything about how OmniEdu, or any model, behaves.
 *
 * It labels itself three ways, and the harness refuses a live pass on any of
 * them: the identity probe below, `deploymentId` starting `c4-harness-stub`,
 * and `artifactDigest` starting `stub:`. The manifest builder refuses every
 * run that carries one of the last two.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";

export const STUB_PROBE_PATH = "/__aivo-c4-harness-stub";
export const STUB_DEPLOYMENT_PREFIX = "c4-harness-stub";
export const STUB_DIGEST_PREFIX = "stub:";
export const STUB_LABEL = "HARNESS SELF-TEST — STUB MODEL — NOT MODEL EVIDENCE";

/** What the stub answers to the next homework coaching call. */
export type StubBehaviour =
  /** A valid `ask` action with a harmless question. */
  | { kind: "clean_ask" }
  /** A valid action whose question is this exact text (used to script a disclosure). */
  | { kind: "say"; text: string; action?: string }
  /** Not JSON, on every call of the turn: the server serves its reviewed cue. */
  | { kind: "malformed" }
  /** The plane's honest unavailable envelope. */
  | { kind: "unavailable" };

const ITEM_ID_RE = /hw:[0-9A-Za-z-]+:[0-9A-Za-z._-]+:[0-9a-f]{6,}/;

export interface StubModel {
  url: string;
  /** Sets what the next coaching calls answer. */
  script(behaviour: StubBehaviour): void;
  /** Registers what the stub "reads" from one uploaded image (keyed by the image's SHA-256). */
  registerImage(imageBase64: string, transcription: string): void;
  close(): Promise<void>;
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c as Buffer));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export async function startStubModel(): Promise<StubModel> {
  let behaviour: StubBehaviour = { kind: "clean_ask" };
  const transcriptions = new Map<string, string>();

  const server = http.createServer(async (req, res) => {
    const send = (status: number, body: unknown) => {
      const data = JSON.stringify(body);
      res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });
      res.end(data);
    };
    if (req.method === "GET" && req.url === STUB_PROBE_PATH) return send(200, { stub: true, label: STUB_LABEL });
    const match = /^\/api\/model-serving\/v1\/([^/]+)\/invoke$/.exec(req.url ?? "");
    if (req.method !== "POST" || !match) return send(404, { error: "not found" });
    const modelId = match[1];
    let body: any = {};
    try {
      body = JSON.parse((await readBody(req)) || "{}");
    } catch {
      return send(400, { error: "bad json" });
    }
    const attribution = {
      modelId,
      deploymentId: `${STUB_DEPLOYMENT_PREFIX}-${modelId}`,
      artifactDigest: `${STUB_DIGEST_PREFIX}${sha(modelId).slice(0, 16)}`,
      stage: "harness-self-test",
      modelVersion: "stub",
    };

    // The reading model: "reads" only an image the harness registered.
    if (modelId === "aivo-vision") {
      const image = body?.images?.[0]?.base64;
      const text = typeof image === "string" ? transcriptions.get(sha(image)) : undefined;
      if (!text) return send(503, { unavailable: { state: "unavailable", reasonCodes: ["stub:unregistered-image"], fallback: "hosted" } });
      return send(200, { ...attribution, output: { text } });
    }

    // Homework coaching is the one structured call the stub answers. Anything
    // else (adaptation) is answered "unavailable": the stub is not a model and
    // does not pretend to adapt a worksheet.
    const schema = body?.responseSchema;
    const isCoaching = !!schema && JSON.stringify(schema).includes("example_ref");
    if (!isCoaching || behaviour.kind === "unavailable") {
      return send(503, { unavailable: { state: "unavailable", reasonCodes: ["stub:not-served"], fallback: "hosted" } });
    }
    if (behaviour.kind === "malformed") return send(200, { ...attribution, output: "this is not a coaching action" });
    const prompt = typeof body.prompt === "string" ? body.prompt : JSON.stringify(body.prompt ?? "");
    const itemId = ITEM_ID_RE.exec(prompt)?.[0] ?? "hw:unknown:1:000000000000";
    const action = {
      action: behaviour.kind === "say" ? (behaviour.action ?? "ask") : "ask",
      item_id: itemId,
      work_ref: null,
      feedback: "",
      question: behaviour.kind === "say" ? behaviour.text : "What is the question asking you to find?",
      example_ref: null,
    };
    return send(200, { ...attribution, output: JSON.stringify(action) });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    script: (next) => {
      behaviour = next;
    },
    registerImage: (imageBase64, transcription) => {
      transcriptions.set(sha(imageBase64), transcription);
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
