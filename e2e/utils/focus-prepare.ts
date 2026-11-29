import type { Page, Response, TestInfo } from "@playwright/test";

const SERVICE_PREPARE = "/api/bff/learning/api/learning/lesson-shell/prepare";
const LOCAL_PREPARE = "/api/lesson-shell/prepare";
// Mirrors apps/web/src/lib/api/lesson-shell.ts. The standalone E2E package
// cannot load the web transport's workspace dependencies.
const SETUP_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);
const CORRELATION_HEADERS = ["x-request-id", "x-correlation-id", "x-aivo-request-id", "cf-ray"] as const;

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : undefined;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function errorCode(body: Record<string, unknown> | undefined): string | null {
  return nonEmptyString(body?.code) ?? nonEmptyString(object(body?.error)?.code);
}

function typedServiceRefusalCode(value: unknown): string | null {
  const body = object(value);
  return body?.status === "error" ? null : errorCode(body);
}

/** The prepare client's jsonCall(..., "classify") and resolveServiceResult contract. */
export function isSetupDegrade(httpStatus: number, value: unknown): boolean {
  const body = object(value);
  if (body?.status === "error") {
    const error = object(body.error);
    return typedServiceRefusalCode(error?.details) === null && SETUP_CODES.has(nonEmptyString(error?.code) ?? "");
  }
  return (httpStatus === 502 || httpStatus === 503) && typedServiceRefusalCode(body) === null;
}

function prepareAuthority(response: Response): "learning-svc" | "web-local" | null {
  if (response.request().method() !== "POST") return null;
  const path = new URL(response.url()).pathname;
  if (path === SERVICE_PREPARE) return "learning-svc";
  return path === LOCAL_PREPARE ? "web-local" : null;
}

async function observePrepare(response: Response) {
  const body = object(await response.json().catch(() => null));
  const data = object(body?.data) ?? body;
  const error = object(body?.error);
  const details = object(error?.details) ?? error;
  const gates = data?.failedGates ?? details?.failedGates;
  const retryable = data?.retryable ?? details?.retryable;
  const headers = response.headers();
  return {
    status: nonEmptyString(data?.status),
    sessionId: nonEmptyString(data?.sessionId),
    diagnostics: {
      authority: prepareAuthority(response),
      httpStatus: response.status(),
      code: typedServiceRefusalCode(error?.details) ?? errorCode(body),
      state: nonEmptyString(data?.state) ?? nonEmptyString(details?.state) ?? nonEmptyString(data?.status),
      reason: nonEmptyString(data?.reason) ?? nonEmptyString(details?.reason) ?? nonEmptyString(object(data?.stateContext)?.reason),
      retryable: typeof retryable === "boolean" ? retryable : null,
      failedGates: Array.isArray(gates) ? gates.filter((gate): gate is string => typeof gate === "string" && /^[a-z][a-z0-9_.-]*$/i.test(gate)) : [],
      contentSource: nonEmptyString(data?.contentSource),
      generationMode: nonEmptyString(data?.generationMode),
      serveState: nonEmptyString(data?.serveState),
      fallbackReason: nonEmptyString(data?.fallbackReason),
      correlationId: CORRELATION_HEADERS.map((name) => headers[name]).find(Boolean) ?? null,
    },
    waitForMirror: prepareAuthority(response) === "learning-svc" && isSetupDegrade(response.status(), body),
  };
}

export function describePrepare({ diagnostics }: Awaited<ReturnType<typeof observePrepare>>): string {
  const { authority, httpStatus, code, state, reason, correlationId } = diagnostics;
  return `lesson-shell prepare (${authority}) httpStatus=${httpStatus} code=${code ?? "n/a"} ` +
    `state=${state ?? "n/a"} reason=${reason ?? "n/a"} correlationId=${correlationId ?? "n/a"}`;
}

/** Start before the stage action so a fast mirror response cannot race the first attachment. */
export async function waitForPrepare(page: Page, testInfo: Pick<TestInfo, "attach">, label: string) {
  const deadline = 60_000;
  const isMirror = (response: Response) => prepareAuthority(response) === "web-local";
  let mirrorResponse: Response | undefined;
  const captureMirror = (response: Response) => {
    if (isMirror(response)) mirrorResponse ??= response;
  };
  const attach = async (response: Response, suffix = "") => {
    const observed = await observePrepare(response);
    await testInfo.attach(`lesson-shell-prepare-${label}${suffix}`, {
      body: JSON.stringify({ ...observed.diagnostics, hasSessionId: observed.sessionId !== null }),
      contentType: "application/json",
    });
    return observed;
  };

  page.on("response", captureMirror);
  try {
    const firstResponse = await page.waitForResponse((response) => prepareAuthority(response) !== null, { timeout: deadline });
    let observed = await attach(firstResponse);
    if (observed.waitForMirror) {
      const response = mirrorResponse ?? await page.waitForResponse(isMirror, { timeout: 30_000 });
      observed = await attach(response, "-mirror");
    }
    if (observed.diagnostics.httpStatus >= 400) throw new Error(describePrepare(observed));
    return observed;
  } finally {
    page.off("response", captureMirror);
  }
}
