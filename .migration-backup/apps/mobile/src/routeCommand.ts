/**
 * Consumed-once route-COMMAND ledger (rule R1/R2, handoff §01.2).
 *
 * The lifecycle contract splits an intent's two jobs:
 *   • ADDRESS — which record/subview this history entry shows. Addresses ride
 *     `useRouteIntent` and are re-readable forever: Back restoring an entry
 *     re-renders the same record (ADR 0021 context restoration).
 *   • COMMAND — the one-shot "apply this now" aspect (open the take view,
 *     enter the requested tab, re-address a mounted session). Commands ride
 *     `useRouteCommand` and are handed to a screen EXACTLY ONCE per delivery:
 *     re-render, refresh, and Back never re-apply a stale command; a genuine
 *     re-delivery (new receivedAt) issues a fresh one.
 *
 * This module is the pure half — key derivation + the ledger — so the node
 * test runner can pin the consumption semantics without React or RN, and the
 * jest component harness can drive the SAME ledger through a mocked provider.
 *
 * The ledger is deliberately app-lifetime module state: it is sized by
 * distinct deliveries (screen|identity|receipt-time), and a process restart —
 * the one moment re-issuing every command is correct again — is exactly what
 * clears it.
 */
// Imported relatively with extension so the node test runner (which does not
// resolve tsconfig path aliases) can load this module.
import { routeIntentKey, type RouteIntent } from "./routeParity.ts";

/**
 * One key per (screen, delivery). `routeIntentKey` carries the intent's
 * identity (path/params/query/subview/mode); `receivedAt` distinguishes a
 * fresh delivery of the same link from a re-render of the old one.
 */
export function routeCommandKey(screenId: string, intent: RouteIntent): string {
  return `${screenId}|${routeIntentKey(intent)}|${intent.receivedAt}`;
}

export class CommandLedger {
  private consumed = new Set<string>();

  /** True while this delivery has NOT yet been handed to this screen. */
  isFresh(screenId: string, intent: RouteIntent | null): boolean {
    return !!intent && !this.consumed.has(routeCommandKey(screenId, intent));
  }

  consume(screenId: string, intent: RouteIntent): void {
    this.consumed.add(routeCommandKey(screenId, intent));
  }

  reset(): void {
    this.consumed.clear();
  }
}

/** The app-singleton ledger `useRouteCommand` records deliveries in. */
export const commandLedger = new CommandLedger();
