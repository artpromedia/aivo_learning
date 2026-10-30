import * as React from "react";
import { authHeaders } from "@/lib/api/wire/base";
import {
  makeConfirmationOperation, makeSurfaceOperation, parseServedSurface,
  sendSurfaceOperation, surfaceMatchesScope, surfaceScopeKey,
  type RawSurfaceResponse, type SurfaceOperation, type SurfaceOutcome,
  type SurfaceReceipt, type SurfaceScope,
} from "./surfaceScoring";

type ReviewState = { status: "idle" | "pending" | SurfaceOutcome["status"]; receipt?: SurfaceReceipt; artifact?: RawSurfaceResponse };
export interface SurfaceSubmission extends ReviewState {
  canRecover: boolean;
  canConfirm: boolean;
  submit: (artifact: RawSurfaceResponse | null) => Promise<void>;
  confirm: (text: string) => Promise<void>;
  recover: () => Promise<void>;
}
const newId = () => globalThis.crypto?.randomUUID?.() ?? `surface-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Per mounted authenticated work surface, memory only. Unknown POSTs are GET-recovered, never replayed. */
export function useSurfaceSubmission(rawBinding: unknown, scope?: SurfaceScope, tutorKey?: string): SurfaceSubmission {
  const binding = parseServedSurface(rawBinding);
  const valid = binding && surfaceMatchesScope(binding, scope) ? binding : undefined;
  const key = JSON.stringify([valid ? surfaceScopeKey(valid) : null, scope]);
  // The token is compared only in memory, never persisted or put in a cache key.
  const principal = authHeaders().Authorization;
  const generation = React.useRef({ key, principal });
  const operation = React.useRef<SurfaceOperation | null>(null);
  const busy = React.useRef(false);
  const [stored, setStored] = React.useState<{ key: string; principal: string | undefined; value: ReviewState }>({ key, principal, value: { status: valid ? "idle" : "unavailable" } });
  if (generation.current.key !== key || generation.current.principal !== principal) {
    generation.current = { key, principal };
    operation.current = null;
    busy.current = false;
  }
  const value = stored.key === key && stored.principal === principal ? stored.value : { status: valid ? "idle" as const : "unavailable" as const };
  const valueRef = React.useRef(value);
  valueRef.current = value;
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const run = async (op: SurfaceOperation, recover = false, artifact?: RawSurfaceResponse) => {
    if (busy.current || generation.current.key !== key || generation.current.principal !== principal) return;
    busy.current = true;
    const guard = generation.current;
    const previous = valueRef.current;
    setStored({ key, principal, value: { ...previous, artifact: artifact ?? previous.artifact, status: "pending" } });
    const outcome = await sendSurfaceOperation(op, recover).catch(() => ({ status: "unknown" as const }));
    if (!mounted.current || generation.current !== guard || authHeaders().Authorization !== principal) return;
    busy.current = false;
    const next = { ...previous, artifact: artifact ?? previous.artifact, ...outcome };
    valueRef.current = next;
    setStored({ key, principal, value: next });
  };
  return {
    ...value,
    canRecover: !!operation.current && ["unknown", "queued", "unavailable", "profile_outage"].includes(value.status),
    canConfirm: !!valid && !busy.current && value.receipt?.verdict === "needs_confirmation" && !!value.receipt.receiptId && !operation.current?.originalReceiptId,
    submit: async (artifact) => {
      if (generation.current.key !== key || generation.current.principal !== principal) return;
      if (!valid || !artifact) {
        setStored({ key, principal, value: { ...valueRef.current, status: "unavailable" } });
        return;
      }
      // One immutable operation per served revision; edits never rewrite a lost request.
      if (operation.current || busy.current) return;
      const op = makeSurfaceOperation(valid, artifact, newId(), tutorKey);
      if (!op) { setStored({ key, principal, value: { status: "unavailable" } }); return; }
      operation.current = op;
      // Detached snapshot: caller edits cannot mutate the captured artifact.
      await run(op, false, JSON.parse(op.body).response as RawSurfaceResponse);
    },
    confirm: async (text) => {
      if (generation.current.key !== key || generation.current.principal !== principal) return;
      if (!valid || !valueRef.current.receipt || busy.current || operation.current?.originalReceiptId) return;
      const op = makeConfirmationOperation(valid, valueRef.current.receipt, text, newId());
      if (!op) return;
      operation.current = op;
      await run(op);
    },
    recover: async () => { if (operation.current && !busy.current) await run(operation.current, true); },
  };
}
