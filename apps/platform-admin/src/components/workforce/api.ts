import { trustedVerificationUrl } from "./identity-window";
export type Row = Record<string, any>;
export interface Me {
  mfaAt: number;
  staffId: string;
  activeRole: string;
  permissions: string[];
  scopeKeys: string[];
  assignments: { id: string; role: string; endsAt: string | null }[];
  assignment: { id: string; kind: string };
  principal: {
    epoch: number;
    expiresAtMs: number;
    lastActiveAtMs: number;
    authenticatedAtMs: number;
  };
}
export class StaffError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(
      status === 401
        ? "Your staff session has ended. Sign in again."
        : status === 403
          ? "Your current assignment does not permit this action, or its authorization has changed."
          : status === 409 || status === 412
            ? "This record changed. Refresh and review the current version."
            : status === 410
              ? "This authorization has expired."
              : status >= 500
                ? "The owning service is unavailable. Try again."
                : "The service could not complete this request.",
    );
  }
}
export async function api<T = Row>(
  path: string,
  method = "GET",
  data?: unknown,
  headers?: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/staff/v1/" + path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
    signal,
    headers: {
      ...(data === undefined ? {} : { "content-type": "application/json" }),
      ...headers,
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    if (response.status === 401)
      window.dispatchEvent(new Event("workforce-expired"));
    throw new StaffError(
      response.status,
      String(result.code ?? result.error ?? ""),
    );
  }
  if (response.headers.get("content-type")?.includes("application/json"))
    return response.json();
  if (!/^exports\/[a-f0-9-]+\/download$/i.test(path))
    throw new StaffError(502, "unexpected_format");
  return (await response.blob()) as T;
}
export const textError = (e: unknown) =>
  e instanceof StaffError
    ? e.message + (e.reason ? " (" + e.reason.replaceAll("_", " ") + ")" : "")
    : e instanceof Error && e.message === "Verification cancelled."
      ? e.message
      : "The request did not finish. Refresh to check the current state.";
export function download(data: Blob, format: string) {
  const url = URL.createObjectURL(data),
    link = document.createElement("a");
  link.href = url;
  link.download = "aivo-evidence." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function hash(value: unknown, sort = false): Promise<string> {
  function normalize(x: unknown): unknown {
    if (Array.isArray(x)) return x.map(normalize);
    if (x && typeof x === "object")
      return Object.fromEntries(
        Object.entries(x)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, v]) => [k, normalize(v)]),
      );
    return x;
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(sort ? normalize(value) : value)),
  );
  return Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function verifyAction(
  hashOrPromise: string | Promise<string>,
): Promise<string> {
  const popup = window.open(
    "about:blank",
    "_blank",
    "popup,width=560,height=660",
  );
  if (!popup) throw new StaffError(400, "allow_verification_window");
  try {
    const actionHash = await hashOrPromise;
    const challenge = await api("auth/action-verification", "POST", {
      actionHash,
    });
    const url = trustedVerificationUrl(challenge.authorizationUrl);
    // An external IdP must never obtain a live reference to the staff console.
    popup.opener = null;
    return await new Promise<string>((resolve, reject) => {
      const channel = new BroadcastChannel(
        "workforce-action-" + challenge.state,
      );
      const finish = (handle?: string) => {
        clearInterval(timer);
        channel.close();
        popup.close();
        if (handle) resolve(handle);
        else reject(new Error("Verification cancelled."));
      };
      const end = Date.now() + 240000;
      const timer = setInterval(() => {
        if (popup.closed || Date.now() > end) finish();
      }, 500);
      channel.onmessage = (e) => {
        if (e.data?.hash === actionHash && typeof e.data.handle === "string")
          finish(e.data.handle);
        else finish();
      };
      popup.location.href = url.href;
    });
  } catch (e) {
    popup.close();
    throw e;
  }
}

export async function ensureRecentFactor(me: Me, terms: unknown) {
  if (!Number.isFinite(me.mfaAt) || Date.now() - me.mfaAt >= 4 * 60_000)
    await verifyAction(hash(terms, true));
}
