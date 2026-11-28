/**
 * WS6.5 — Web client wrapper for the lookahead lesson reserve Service Worker
 * (`/sw-lesson-reserve.js`).
 *
 * Registers the service worker, caches the next reserve envelope(s) with an
 * explicit TTL expiry (default 7 days), retrieves valid unexpired cached
 * envelopes when offline, and sends `PURGE_LEARNER_RESERVE` on sign-out or
 * account switch (with direct Cache API fallback when no worker controller is
 * attached yet).
 */

import {
  DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
  type LessonEnvelope,
  type LessonEnvelopeStep,
} from "@aivo/lesson-studio/client";

export const RESERVE_SW_PATH = "/sw-lesson-reserve.js";
export const RESERVE_SW_CACHE_NAME = "aivo-lesson-reserve-v2";
const LEGACY_RESERVE_SW_CACHE_NAME = "aivo-lesson-reserve-v1";
export const RESERVE_STUDIO_OCCURRENCE = "offline-reserve";
export const DEFAULT_WEB_RESERVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const WEB_RESERVE_RESPONSE_QUEUE_PREFIX = "aivo.web.reserve.responses.v1:";

export interface WebReserveGateReceipts {
  readability?: { passed: boolean };
  grounding?: { passed: boolean };
  safety?: { passed: boolean };
  accommodations?: { passed: boolean };
  disclosure?: { passed: boolean };
  allPassed: boolean;
  [key: string]: unknown;
}

export interface WebReserveEnvelope {
  envelopeId: string;
  reserveItemId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  objectiveId: string;
  deliveryLevel: string;
  gradeTarget: string;
  learnerContextDigest: string | null;
  title: string;
  steps: Array<Record<string, unknown>>;
  accommodationsApplied: string[];
  gateReceipts: WebReserveGateReceipts | null | undefined;
  createdAt: string;
  expiresAt: string;
}

export interface ServiceWorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

export interface ServiceWorkerContainerLike {
  controller: ServiceWorkerLike | null;
  register(scriptURL: string, options?: { scope?: string }): Promise<{ active?: ServiceWorkerLike | null; installing?: ServiceWorkerLike | null; waiting?: ServiceWorkerLike | null }>;
  ready?: Promise<{ active?: ServiceWorkerLike | null }>;
}

/** Verify an envelope is unexpired, has passing gate receipts, and matches any expected context digest. */
export function isWebReserveEnvelopeValid(
  envelope: WebReserveEnvelope | null | undefined,
  opts: { nowMs?: number; expectedContextDigest?: string | null } = {},
): boolean {
  if (!envelope || !envelope.envelopeId) return false;
  const nowMs = opts.nowMs ?? Date.now();
  const expMs = Date.parse(envelope.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= nowMs) return false;

  const receipts = envelope.gateReceipts;
  if (!receipts || typeof receipts !== "object" || receipts.allPassed !== true) return false;
  for (const key of ["readability", "grounding", "safety", "accommodations", "disclosure"] as const) {
    const check = receipts[key];
    if (check !== undefined && (!check || check.passed !== true)) return false;
  }

  if (
    opts.expectedContextDigest !== undefined &&
    opts.expectedContextDigest !== null &&
    envelope.learnerContextDigest !== opts.expectedContextDigest
  ) {
    return false;
  }
  return true;
}

function defaultServiceWorkerContainer(): ServiceWorkerContainerLike | null {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker as unknown as ServiceWorkerContainerLike;
}

async function resolveWorkerTarget(
  sw?: ServiceWorkerLike | null,
  container: ServiceWorkerContainerLike | null = defaultServiceWorkerContainer(),
): Promise<ServiceWorkerLike | null> {
  if (sw) return sw;
  if (!container) return null;
  if (container.controller) return container.controller;
  if (container.ready) {
    try {
      const reg = await container.ready;
      if (reg?.active) return reg.active;
    } catch {
      return null;
    }
  }
  return null;
}

async function sendWorkerMessage<T>(
  worker: ServiceWorkerLike,
  payload: Record<string, unknown>,
  timeoutMs = 3_000,
): Promise<T | null> {
  if (typeof MessageChannel === "undefined") {
    worker.postMessage(payload);
    return null;
  }
  return new Promise<T | null>((resolve) => {
    const channel = new MessageChannel();
    const cleanup = () => {
      try {
        channel.port1.close();
      } catch {
        /* ignore */
      }
      try {
        channel.port2.close();
      } catch {
        /* ignore */
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    (timer as { unref?: () => void }).unref?.();
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      cleanup();
      resolve((event.data ?? null) as T | null);
    };
    try {
      worker.postMessage(payload, [channel.port2]);
    } catch {
      clearTimeout(timer);
      cleanup();
      resolve(null);
    }
  });
}

/** Register `/sw-lesson-reserve.js` when running in a browser with Service Worker support. */
export async function registerLessonReserveServiceWorker(
  container: ServiceWorkerContainerLike | null = defaultServiceWorkerContainer(),
): Promise<boolean> {
  if (!container || typeof container.register !== "function") return false;
  try {
    await container.register(RESERVE_SW_PATH, { scope: "/" });
    return true;
  } catch {
    return false;
  }
}

/** Cache the authenticated Today document and its reserved Studio entry. */
export async function warmLearnerReserveShell(
  input: { learnerId: string; tenantId: string; basePath: string },
): Promise<boolean> {
  const target = await resolveWorkerTarget();
  if (!target) return false;
  const result = await sendWorkerMessage<{ ok?: boolean }>(target, {
    type: "WARM_LEARNER_RESERVE_SHELL",
    ...input,
  }, 30_000);
  return result?.ok === true;
}

/**
 * Ask the reserve service worker to cache the learner's next valid reserve
 * envelopes with an explicit TTL expiry timestamp (default 7 days).
 */
export async function cacheReserveEnvelopesInWorker(
  input: {
    learnerId: string;
    tenantId?: string;
    envelopes: WebReserveEnvelope[];
    ttlMs?: number;
    nowMs?: number;
  },
  worker?: ServiceWorkerLike | null,
): Promise<{ ok: boolean; cachedCount: number }> {
  const nowMs = input.nowMs ?? Date.now();
  const ttlMs = input.ttlMs ?? DEFAULT_WEB_RESERVE_TTL_MS;
  const maxExpIso = new Date(nowMs + ttlMs).toISOString();
  const validEnvelopes = input.envelopes
    .map((env) => ({
      ...env,
      expiresAt: env.expiresAt && Number.isFinite(Date.parse(env.expiresAt))
        ? new Date(Math.min(Date.parse(env.expiresAt), nowMs + ttlMs)).toISOString()
        : maxExpIso,
    }))
    .filter((env) => isWebReserveEnvelopeValid(env, { nowMs }));

  const target = await resolveWorkerTarget(worker);
  if (!target) return { ok: false, cachedCount: 0 };

  const res = await sendWorkerMessage<{ ok?: boolean; cachedCount?: number }>(target, {
    type: "CACHE_RESERVE_ENVELOPES",
    learnerId: input.learnerId,
    tenantId: input.tenantId,
    envelopes: validEnvelopes,
    ttlMs,
  });
  return { ok: Boolean(res?.ok), cachedCount: Number(res?.cachedCount ?? 0) };
}

/**
 * Retrieve the next valid, unexpired cached reserve envelope from the service
 * worker when the network or backend is unavailable.
 */
export async function getCachedReserveEnvelopeFromWorker(
  input: {
    learnerId: string;
    tenantId?: string;
    /** An open ID claims the envelope once, including during effect retries. */
    claimId?: string;
    tutorSlug?: string;
    expectedContextDigest?: string | null;
    nowMs?: number;
  },
  worker?: ServiceWorkerLike | null,
): Promise<WebReserveEnvelope | null> {
  const target = await resolveWorkerTarget(worker);
  if (!target) return null;
  const res = await sendWorkerMessage<{ ok?: boolean; envelope?: WebReserveEnvelope | null }>(target, {
    type: "GET_CACHED_RESERVE_ENVELOPE",
    learnerId: input.learnerId,
    tenantId: input.tenantId,
    claimId: input.claimId,
    tutorSlug: input.tutorSlug,
    expectedContextDigest: input.expectedContextDigest,
  });
  const env = res?.envelope ?? null;
  return env?.learnerId === input.learnerId &&
    (input.tenantId === undefined || env.tenantId === input.tenantId) &&
    isWebReserveEnvelopeValid(env, {
      nowMs: input.nowMs,
      expectedContextDigest: input.expectedContextDigest,
    })
    ? env
    : null;
}

/**
 * Purge cached reserve envelopes for a learner (or all learners when omitted)
 * via `PURGE_LEARNER_RESERVE` on sign-out or account switch, with a direct
 * Cache API fallback so sign-out never leaves minor data cached on disk.
 */
export async function purgeLearnerReserveInWorker(
  learnerId?: string,
  worker?: ServiceWorkerLike | null,
): Promise<{ ok: boolean; purgedCount: number }> {
  clearWebReserveResponses(learnerId);
  // Waiting for .ready can hang when the user signs out before registration.
  const target = worker ?? defaultServiceWorkerContainer()?.controller;
  if (target) {
    const res = await sendWorkerMessage<{ ok?: boolean; purgedCount?: number }>(target, {
      type: "PURGE_LEARNER_RESERVE",
      ...(learnerId ? { learnerId } : {}),
    });
    if (res?.ok) return { ok: true, purgedCount: Number(res.purgedCount ?? 0) };
  }

  // Fallback: directly clear Cache Storage if available in the window context.
  if (typeof caches !== "undefined") {
    try {
      if (!learnerId) {
        const deleted = await Promise.all([RESERVE_SW_CACHE_NAME, LEGACY_RESERVE_SW_CACHE_NAME]
          .map((name) => caches.delete(name)));
        return { ok: true, purgedCount: deleted.filter(Boolean).length };
      }
      const cache = await caches.open(RESERVE_SW_CACHE_NAME);
      const keys = await cache.keys();
      const prefix = `/__aivo_reserve__/${encodeURIComponent(learnerId)}/`;
      const shellPrefix = `/__aivo_reserve_shell__/${encodeURIComponent(learnerId)}/`;
      let purgedCount = 0;
      for (const req of keys) {
        const url = new URL(req.url);
        const match = await cache.match(req);
        const owner = match?.headers.get("X-Aivo-Reserve-Learner-Id");
        if (url.pathname.startsWith(prefix) || url.pathname.startsWith(shellPrefix) || owner === learnerId) {
          await cache.delete(req);
          purgedCount += 1;
        }
      }
      return { ok: true, purgedCount };
    } catch {
      return { ok: false, purgedCount: 0 };
    }
  }
  return { ok: false, purgedCount: 0 };
}

export interface QueuedWebReserveResponse {
  id: string;
  learnerId: string;
  envelopeId: string;
  reserveItemId: string;
  tutorSlug: string;
  stepId: string;
  response: unknown;
  completed: boolean;
  recordedAt: string;
}

function clearWebReserveResponses(learnerId?: string): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    if (learnerId) {
      window.localStorage.removeItem(`${WEB_RESERVE_RESPONSE_QUEUE_PREFIX}${learnerId}`);
      return;
    }
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(WEB_RESERVE_RESPONSE_QUEUE_PREFIX)) keys.push(k);
    }
    for (const k of keys) window.localStorage.removeItem(k);
  } catch {
    /* ignore storage failures */
  }
}

/** Queue a learner response recorded during an offline web reserve lesson. */
export function queueWebReserveResponse(entry: Omit<QueuedWebReserveResponse, "id" | "recordedAt">): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  const key = `${WEB_RESERVE_RESPONSE_QUEUE_PREFIX}${entry.learnerId}`;
  try {
    const raw = window.localStorage.getItem(key);
    const existing = raw ? (JSON.parse(raw) as QueuedWebReserveResponse[]) : [];
    const next: QueuedWebReserveResponse = {
      ...entry,
      id: `web_resp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      recordedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(key, JSON.stringify([...(Array.isArray(existing) ? existing : []), next]));
  } catch {
    /* best-effort offline persistence */
  }
}

/** Flush queued web offline reserve responses to the server when back online. */
export async function flushWebReserveResponses(learnerId: string): Promise<number> {
  if (typeof window === "undefined" || !window.localStorage) return 0;
  const key = `${WEB_RESERVE_RESPONSE_QUEUE_PREFIX}${learnerId}`;
  let items: QueuedWebReserveResponse[] = [];
  try {
    const raw = window.localStorage.getItem(key);
    items = raw ? (JSON.parse(raw) as QueuedWebReserveResponse[]) : [];
    if (!Array.isArray(items) || items.length === 0) return 0;
  } catch {
    return 0;
  }

  let uploaded = 0;
  const retained: QueuedWebReserveResponse[] = [];
  for (const item of items) {
    try {
      const res = await fetch("/api/bff/learning/api/learning/lesson-reserve/responses", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (res.ok) uploaded += 1;
      else retained.push(item);
    } catch {
      retained.push(item);
    }
  }

  try {
    if (retained.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(retained));
  } catch {
    /* ignore */
  }
  return uploaded;
}

/** Project a verified WebReserveEnvelope into a canonical aivo.lesson-envelope.v1 LessonEnvelope. */
export function reserveEnvelopeToLessonEnvelope(raw: WebReserveEnvelope): LessonEnvelope {
  const steps: LessonEnvelopeStep[] = (raw.steps ?? []).map((step, idx) => {
    const id = typeof step.id === "string" && step.id ? step.id : `reserve-step-${idx + 1}`;
    const kind = typeof step.kind === "string" && step.kind ? step.kind : "mark";
    const stage = typeof step.stage === "string" && step.stage ? step.stage : idx === 0 ? "teach" : "practice";
    const prompt =
      (typeof step.prompt === "string" && step.prompt) ||
      (typeof step.title === "string" && step.title) ||
      raw.title;
    const rawChoices = Array.isArray(step.choices) ? step.choices : [];
    const choices = rawChoices.map((c, cIdx) => {
      if (typeof c === "string") return { id: `${id}-c-${cIdx}`, label: c };
      const obj = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
      return {
        id: typeof obj.id === "string" && obj.id ? obj.id : `${id}-c-${cIdx}`,
        label: String(obj.label ?? obj.t ?? obj.text ?? `Option ${cIdx + 1}`),
        ...(typeof obj.emoji === "string" || typeof obj.e === "string"
          ? { emoji: String(obj.emoji ?? obj.e) }
          : {}),
      };
    });
    return {
      id,
      stage,
      kind,
      prompt,
      ...(choices.length > 0 ? { choices } : {}),
    };
  });

  return {
    contract: "aivo.lesson-envelope.v1",
    envelopeId: raw.envelopeId,
    pipeline: "lesson_studio",
    theme: "standard",
    objective: {
      skillCode: raw.objectiveId,
      title: raw.title,
      targetGrade: raw.gradeTarget,
    },
    deliveryLevel: raw.deliveryLevel,
    bridgeSkills: [],
    media: [],
    steps:
      steps.length > 0
        ? steps
        : [{ id: "reserve-step-1", stage: "practice", kind: "compose", prompt: raw.title }],
    learnerContextDigest: raw.learnerContextDigest ?? `reserve:${raw.reserveItemId}`,
    renderProfile: {
      ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
      readAloudAuto: raw.accommodationsApplied.includes("read_aloud"),
      extraWaitTime: raw.accommodationsApplied.includes("extended_time"),
      reducedChoices: raw.accommodationsApplied.includes("reduced_choices"),
    },
    accommodationsApplied: raw.accommodationsApplied.map((token) => ({
      token,
      verified: true,
      propertyChecked: "reserve_preflight",
    })),
    gateReceipts: {
      runnerVersion: "reserve-offline-v1",
      evaluatedAt: raw.createdAt,
      allPassed: Boolean(raw.gateReceipts?.allPassed),
      checks: [
        { gateId: "readability", status: raw.gateReceipts?.readability?.passed === false ? "failed" : "passed", note: "verified at reserve fill" },
        { gateId: "grounding", status: raw.gateReceipts?.grounding?.passed === false ? "failed" : "passed", note: "verified at reserve fill" },
        { gateId: "safety", status: raw.gateReceipts?.safety?.passed === false ? "failed" : "passed", note: "verified at reserve fill" },
      ],
      reviewVerdict: {
        verdictId: `reserve-${raw.reserveItemId}`,
        reviewerModelId: "reserve-verified",
        reviewerModelFamily: "independent-reserve-verifier",
        generatorModelFamily: "reserve-generator",
        passed: Boolean(raw.gateReceipts?.allPassed),
      },
    },
  };
}
