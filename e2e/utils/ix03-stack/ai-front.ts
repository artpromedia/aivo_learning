/**
 * IX03 — the AI front: the one AI_SVC_URL every TypeScript service in the
 * lane is given (contract §C.2).
 *
 *   POST /api/ai/generate → IX02's fake lesson generator
 *     (services/learning-svc/evals/fake-generator.ts makeFakeGenerator, model
 *     "aivo-educore"), with exactly the response shape the baseline-stack
 *     double serves (e2e/utils/baseline-stack/launcher.ts) — so lesson
 *     CONTENT for journeys a/b is the deterministic eval fixture;
 *   everything else → reverse-proxied unchanged to the REAL ai-svc, which
 *     runs its production self-hosted path against the fake gateway (term
 *     parse, objective mapping, homework help, tutor chat).
 *
 * Calls are recorded (method, path, status, upstream) — never bodies.
 */
import { createServer, request as httpRequest, type Server } from "node:http";

export type FakeGenerate = (input: {
  subject?: string;
  topic?: string;
  gradeTarget?: string;
  deliveryLevel?: string;
  functioningLevel?: string;
  brainContext?: Record<string, unknown>;
  contentType?: string;
  /** C9: the generated-activity plan the lesson must realize (the stub builds its steps from it). */
  activityPlan?: object;
  /** C9: the de-identified learner context the request carries. */
  learnerContext?: object;
}) => Promise<{
  content: unknown;
  promptTokens: number;
  completionTokens: number;
  qualityScore: number | null;
  qualityGatePassed: boolean;
  qualityGateLog: unknown;
}>;

export interface AiFrontCall {
  at: string;
  method: string;
  path: string;
  upstream: "fake-generator" | "ai-svc";
  status: number;
}

export interface AiFront {
  url: string;
  port: number;
  calls: AiFrontCall[];
  close(): Promise<void>;
}

export async function startAiFront(opts: { aiSvcUrl: string; generate: FakeGenerate }): Promise<AiFront> {
  const upstream = new URL(opts.aiSvcUrl);
  const calls: AiFrontCall[] = [];
  const server: Server = createServer((req, res) => {
    const path = String(req.url ?? "/");
    const at = new Date().toISOString();
    if (req.method === "POST" && path.split("?")[0] === "/api/ai/generate") {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", async () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
          const result = await opts.generate({
            subject: parsed.subject,
            topic: parsed.topic,
            gradeTarget: parsed.grade_target,
            deliveryLevel: parsed.delivery_level,
            functioningLevel: parsed.functioning_level,
            brainContext: parsed.brain_context ?? {},
            contentType: parsed.content_type,
            // C9: learning-svc validates the result against the plan it sent;
            // a double that drops the plan makes every seeded non-default cell
            // fail schema and fall back to an authored (unbound) template.
            ...(parsed.activity_plan ? { activityPlan: parsed.activity_plan } : {}),
            ...(parsed.learner_context ? { learnerContext: parsed.learner_context } : {}),
          });
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              content: result.content,
              model: "aivo-educore",
              prompt_tokens: result.promptTokens,
              completion_tokens: result.completionTokens,
              quality_score: result.qualityScore,
              quality_gate_passed: result.qualityGatePassed,
              quality_gate_log: result.qualityGateLog,
            }),
          );
          calls.push({ at, method: "POST", path, upstream: "fake-generator", status: 200 });
        } catch (err: any) {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: err?.message ?? String(err) }));
          calls.push({ at, method: "POST", path, upstream: "fake-generator", status: 500 });
        }
      });
      return;
    }
    // Everything else: the real ai-svc, byte for byte.
    const headers = { ...req.headers, host: upstream.host };
    const proxied = httpRequest(
      { hostname: upstream.hostname, port: upstream.port, method: req.method, path, headers },
      (up) => {
        calls.push({ at, method: String(req.method), path: path.split("?")[0]!, upstream: "ai-svc", status: up.statusCode ?? 0 });
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    proxied.on("error", (err) => {
      calls.push({ at, method: String(req.method), path: path.split("?")[0]!, upstream: "ai-svc", status: 502 });
      if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "ai_svc_unreachable", detail: err.message }));
    });
    req.pipe(proxied);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    calls,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
