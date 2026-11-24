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

/**
 * What the stub answers to a SOLUTION call (CR-F: the solution, the method
 * explanation and the independent check of a solution reveal). It is as
 * scripted as everything else here and shows nothing about any model.
 */
export type StubSolutionBehaviour =
  /** A valid solution. Its final answer is the trusted answer the prompt carries when there is one, else a fixed placeholder. */
  | { kind: "clean" }
  /** A valid solution whose final answer is this text (to script a wrong or a disagreeing answer). The independent check answers `checkAnswer` when given. */
  | { kind: "answer"; finalAnswer: string; checkAnswer?: string }
  /** Not JSON, on every solution call. */
  | { kind: "malformed" }
  /** The plane's honest unavailable envelope. */
  | { kind: "unavailable" };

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
  /** CR-F: sets what the next solution calls answer (default: `clean`). */
  scriptSolution(behaviour: StubSolutionBehaviour): void;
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

/** Every string of a plane prompt (one rendered string, or structured messages), as one text. */
const promptText = (value: unknown): string =>
  typeof value === "string"
    ? value
    : Array.isArray(value)
      ? value.map(promptText).join("\n")
      : value && typeof value === "object"
        ? Object.values(value).map(promptText).join("\n")
        : "";

export async function startStubModel(): Promise<StubModel> {
  let behaviour: StubBehaviour = { kind: "clean_ask" };
  let solution: StubSolutionBehaviour = { kind: "clean" };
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
    // CR-F: the three structured calls of a solution reveal, told apart by their schema.
    const schemaText = schema ? JSON.stringify(schema) : "";
    const solutionCall = !isCoaching && schemaText.includes('"answer_kind"') ? "solution" : !isCoaching && schemaText.includes('"steps"') ? "method" : !isCoaching && schemaText.includes('"final_answer"') ? "check" : null;
    if (solutionCall) {
      if (solution.kind === "unavailable") return send(503, { unavailable: { state: "unavailable", reasonCodes: ["stub:not-served"], fallback: "hosted" } });
      if (solution.kind === "malformed") return send(200, { ...attribution, output: "this is not a solution" });
      const prompt = promptText(body.prompt ?? body.messages ?? "");
      const itemId = ITEM_ID_RE.exec(prompt)?.[0] ?? "hw:unknown:1:000000000000";
      const trusted =
        /Correct final answer \(server-held, trusted\): ("(?:[^"\\]|\\.)*")/.exec(prompt)?.[1] ?? /The correct final answer is ("(?:[^"\\]|\\.)*")/.exec(prompt)?.[1];
      let known: string | null = null;
      try {
        known = trusted ? (JSON.parse(trusted) as string) : null;
      } catch {
        known = null;
      }
      const open = prompt.includes('answer_kind: "example_approach"');
      const steps = [{ say: "Stub step. This is not a model's solution.", work: null }];
      if (solutionCall === "method") return send(200, { ...attribution, output: JSON.stringify({ item_id: itemId, steps }) });
      if (solutionCall === "check") {
        const answer = solution.kind === "answer" ? (solution.checkAnswer ?? solution.finalAnswer) : "stub placeholder answer";
        return send(200, { ...attribution, output: JSON.stringify({ item_id: itemId, final_answer: answer }) });
      }
      const finalAnswer = open ? null : solution.kind === "answer" ? solution.finalAnswer : (known ?? "stub placeholder answer");
      return send(200, { ...attribution, output: JSON.stringify({ item_id: itemId, answer_kind: open ? "example_approach" : "single_answer", steps, final_answer: finalAnswer }) });
    }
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
    scriptSolution: (next) => {
      solution = next;
    },
    registerImage: (imageBase64, transcription) => {
      transcriptions.set(sha(imageBase64), transcription);
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
