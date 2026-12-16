import * as React from "react";
import { z } from "zod";
import { authHeaders } from "@/lib/api/wire/base";
import type { KeyValueStore } from "@/lib/offline/storage";
import {
  makeConfirmationOperation, makeSurfaceOperation, bindScoringTarget,
  sendSurfaceOperation, surfaceScopeKey, surfaceConfirmationPolicy,
  type RawSurfaceResponse, type SurfaceOperation, type SurfaceOutcome,
  type SurfaceReceipt, type SurfaceScope,
} from "./surfaceScoring";

type ReviewState = { status: "idle" | "pending" | SurfaceOutcome["status"]; receipt?: SurfaceReceipt; artifact?: RawSurfaceResponse };
export interface SurfaceSubmission extends ReviewState {
  canRecover: boolean;
  canConfirm: boolean;
  confirmationPolicy: ReturnType<typeof surfaceConfirmationPolicy>;
  submit: (artifact: RawSurfaceResponse | null) => Promise<void>;
  confirm: (text: string) => Promise<void>;
  recover: () => Promise<void>;
}
const newId = () => globalThis.crypto?.randomUUID?.() ?? `surface-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const markerSchema = z.object({ version: z.literal(1), scopeKey: z.string(), id: z.string().regex(/^[^\s:]{1,128}$/), originalReceiptId: z.string().min(1).optional() }).strict();
const webMetadataStore: KeyValueStore = {
  async getItem(key) { return localStorage.getItem(key); },
  async setItem(key, value) { localStorage.setItem(key, value); },
  async removeItem(key) { localStorage.removeItem(key); },
};

/** Only scoped operation metadata is durable. Artifacts, body and credentials stay in memory. */
export function useSurfaceSubmission(rawBinding: unknown, scope?: SurfaceScope, tutorKey?: string, metadataStore: KeyValueStore = webMetadataStore): SurfaceSubmission {
  const target = bindScoringTarget(rawBinding, scope);
  const valid = target?.actorId && target.tenantId ? target : undefined;
  const key = JSON.stringify([valid ? surfaceScopeKey(valid) : null, scope]);
  const principal = authHeaders().Authorization;
  const createGeneration = () => ({ key, principal, metadataStore, binding: valid, hydrated: false, blocked: false, busy: false, operation: null as SurfaceOperation | null });
  const generation = React.useRef(createGeneration());
  if (generation.current.key !== key || generation.current.principal !== principal || generation.current.metadataStore !== metadataStore) generation.current = createGeneration();
  const guard = generation.current;
  const [stored, setStored] = React.useState<{ guard: typeof guard; value: ReviewState }>({ guard, value: { status: valid ? "pending" : "unavailable" } });
  const value: ReviewState = stored.guard === guard ? stored.value : { status: valid ? "pending" : "unavailable" };
  const valueRef = React.useRef(value);
  valueRef.current = value;
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const active = (g: typeof guard) => mounted.current && generation.current === g && authHeaders().Authorization === g.principal;
  const storageKey = (g: typeof guard) => `aivo:surface-operation:${surfaceScopeKey(g.binding!)}`;

  const hydrate = React.useCallback(async (g: typeof guard) => {
    if (!g.binding || g.busy) return;
    g.busy = true;
    try {
      const raw = await g.metadataStore.getItem(`aivo:surface-operation:${surfaceScopeKey(g.binding)}`);
      const marker = raw === null ? null : markerSchema.parse(JSON.parse(raw));
      if (marker && marker.scopeKey !== surfaceScopeKey(g.binding)) throw new Error("Operation scope mismatch");
      if (!mounted.current || generation.current !== g || authHeaders().Authorization !== g.principal) return;
      g.operation = marker ? { id: marker.id, originalReceiptId: marker.originalReceiptId, binding: g.binding, path: "/api/tutor/surface-submit", body: "" } : null;
      g.hydrated = true;
      g.blocked = false;
      setStored({ guard: g, value: { status: marker ? "unknown" : "idle" } });
    } catch {
      if (mounted.current && generation.current === g && authHeaders().Authorization === g.principal) {
        g.blocked = true;
        setStored({ guard: g, value: { status: "unknown" } });
      }
    } finally { g.busy = false; }
  }, []);
  React.useEffect(() => { void hydrate(guard); }, [guard, hydrate]);

  const run = async (op: SurfaceOperation, recover: boolean, artifact?: RawSurfaceResponse) => {
    if (!active(guard) || guard.busy || !guard.hydrated || guard.blocked) return;
    guard.busy = true;
    const previous = valueRef.current;
    const retained = artifact ?? previous.artifact;
    setStored({ guard, value: { ...previous, artifact: retained, status: "pending" } });
    if (!recover) {
      guard.operation = op;
      try {
        await metadataStore.setItem(storageKey(guard), JSON.stringify({ version: 1, scopeKey: surfaceScopeKey(op.binding), id: op.id, originalReceiptId: op.originalReceiptId }));
      } catch {
        if (active(guard)) setStored({ guard, value: { ...previous, artifact: retained, status: "unknown" } });
        guard.busy = false;
        return;
      }
      if (!active(guard)) { guard.busy = false; return; }
    }
    const outcome = await sendSurfaceOperation(op, recover).catch(() => ({ status: "unknown" as const }));
    if (
      active(guard) &&
      outcome.status === "receipt" &&
      outcome.receipt.outcome === "unreadable" &&
      outcome.receipt.receiptId === null
    ) {
      guard.operation = null;
      await metadataStore.removeItem(storageKey(guard)).catch(() => {});
    }
    guard.busy = false;
    if (!active(guard)) return;
    const next = { ...previous, artifact: retained, ...outcome };
    valueRef.current = next;
    setStored({ guard, value: next });
  };
  return {
    ...value,
    confirmationPolicy: surfaceConfirmationPolicy(valid, value.receipt, !!value.artifact),
    canRecover: guard.blocked || (!!guard.operation && ["unknown", "queued", "unavailable", "profile_outage"].includes(value.status)),
    canConfirm: !!valid && surfaceConfirmationPolicy(valid, value.receipt, !!value.artifact) === "text" && value.status === "receipt" && guard.hydrated && !guard.blocked && !guard.busy && value.receipt?.verdict === "needs_confirmation" && !!value.receipt.receiptId && !guard.operation?.originalReceiptId,
    submit: async (artifact) => {
      if (!active(guard) || !valid || !artifact || !guard.hydrated || guard.blocked || guard.operation || guard.busy) return;
      const op = makeSurfaceOperation(valid, artifact, newId(), tutorKey);
      if (!op) { setStored({ guard, value: { status: "unavailable" } }); return; }
      await run(op, false, JSON.parse(op.body).response as RawSurfaceResponse);
    },
    confirm: async (text) => {
      if (!active(guard) || !valid || !valueRef.current.receipt || !valueRef.current.artifact || !guard.hydrated || guard.blocked || guard.busy || guard.operation?.originalReceiptId) return;
      const op = makeConfirmationOperation(valid, valueRef.current.receipt, text, newId());
      if (op) await run(op, false);
    },
    recover: async () => {
      if (!active(guard)) return;
      if (guard.blocked) await hydrate(guard);
      else if (guard.operation) await run(guard.operation, true);
    },
  };
}
