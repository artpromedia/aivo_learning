import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test, type Page } from "@playwright/test";

const question = "How can I tell what this problem is asking me to find?";
const evaluatePath = "/api/responsible-ai/evaluate";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The isolated Homework Helper journey requires ${name}`);
  return value;
}

// tutor-svc and this runner share loopback in the disposable test topology.
// The proxy returns one error only for the selected learner and question.
// Every other evaluation, including the retry, goes to responsible-ai-svc.
async function startFaultProxy(learnerId: string) {
  const target = new URL(evaluatePath, required("E2E_HOMEWORK_EVALUATOR_UPSTREAM"));
  if (target.protocol !== "http:" || target.hostname !== "127.0.0.1") {
    throw new Error("Use an isolated evaluator on http://127.0.0.1 (or a local port forward)");
  }
  const port = Number(process.env.E2E_HOMEWORK_EVALUATOR_PROXY_PORT ?? 14371);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || Number(target.port || 80) === port) {
    throw new Error("Use a valid proxy port distinct from the upstream evaluator port");
  }
  let matchingCalls = 0;
  const server = createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== evaluatePath) {
      res.writeHead(404).end();
      return;
    }
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString("utf8");
      const input = JSON.parse(raw);
      if (input.learnerId === learnerId && input.inputSummary === question) {
        matchingCalls += 1;
        if (matchingCalls === 1) {
          res.writeHead(503).end();
          return;
        }
      }
      const headers = new Headers({ "content-type": "application/json" });
      for (const name of ["x-internal-service", "x-service-token"]) {
        const value = req.headers[name];
        if (typeof value === "string") headers.set(name, value);
      }
      const upstream = await fetch(target, {
        method: "POST", headers, body: raw, redirect: "error", signal: AbortSignal.timeout(10_000),
      });
      res.writeHead(upstream.status, { "content-type": "application/json" }).end(await upstream.text());
    } catch {
      res.writeHead(502).end();
    }
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    matchingCalls: () => matchingCalls,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

function nextChatResponse(page: Page) {
  return page.waitForResponse((response) =>
    response.request().method() === "POST" &&
    /\/api\/tutors\/homework\/session\/[^/]+\/message$/.test(new URL(response.url()).pathname),
  );
}

test("S6: the learner can retry the same question after an evaluator outage", async ({ page }) => {
  required("E2E_BASE_URL");
  required("E2E_HOMEWORK_LEARNER_STORAGE_STATE");
  const assignment = required("E2E_HOMEWORK_ASSIGNMENT_ID");
  const proxy = await startFaultProxy(required("E2E_STAGING_LEARNER_ID"));
  try {
    await page.goto(`/learner/homework/${encodeURIComponent(assignment)}`);
    const workspace = page.getByTestId("homework-workspace");
    await expect(workspace).toBeVisible();
    const panel = workspace.getByTestId("homework-chat-panel");
    if (!await panel.isVisible()) await workspace.getByTestId("homework-ask").click();
    const composer = panel.getByRole("textbox");
    await composer.fill(question);
    const [refusal] = await Promise.all([nextChatResponse(page), composer.press("Enter")]);
    expect(proxy.matchingCalls()).toBe(1);
    expect(refusal.status()).toBe(503);
    expect(await refusal.json()).toMatchObject({
      code: "homework_chat_unavailable", policyOutcome: "unavailable", retryable: true,
    });
    await expect(panel.getByTestId("homework-chat-recovery")).toBeVisible();
    await expect(composer).toHaveValue(question);

    const [recovery] = await Promise.all([
      nextChatResponse(page), panel.getByTestId("homework-chat-retry").click(),
    ]);
    expect(proxy.matchingCalls()).toBe(2);
    expect(recovery.status()).toBe(200);
    const result = await recovery.json();
    expect(result.policyOutcome).toBe("pass");
    expect(typeof result.response).toBe("string");
    expect(result.response.trim().length).toBeGreaterThan(0);
    await expect(panel).toContainText(result.response);
    await expect(composer).toHaveValue("");
    await expect(panel.getByTestId("homework-chat-recovery")).toBeHidden();
  } finally {
    await proxy.close();
  }
});
