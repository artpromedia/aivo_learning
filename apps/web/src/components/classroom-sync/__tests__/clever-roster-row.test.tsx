// @vitest-environment jsdom
import * as React from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import type { RosterConnection } from "@/lib/contracts/types";
import {
  CleverRosterRow,
  classifyCleverError,
  resolveCleverState,
  type CleverActionOutcome,
} from "../CleverRosterRow";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function baseRow(overrides: Partial<RosterConnection> = {}): RosterConnection {
  return {
    id: "clever",
    provider: "clever",
    name: "Clever",
    mark: "C",
    brand: "#2563EB",
    detail: "District SIS rostering",
    connected: false,
    phase: "disconnected",
    ...overrides,
  };
}

function renderRow(
  row: RosterConnection,
  handlers: {
    onConnect?: (r: RosterConnection) => Promise<CleverActionOutcome>;
    onSync?: (r: RosterConnection) => Promise<CleverActionOutcome>;
    onNavigate?: (url: string) => void;
    onReload?: () => void;
  } = {},
) {
  const onConnect = handlers.onConnect ?? vi.fn(async () => ({ ok: true, authorizationUrl: "https://clever.test/oauth/authorize" }));
  const onSync = handlers.onSync ?? vi.fn(async () => ({ ok: true, accepted: true }));
  const onNavigate = handlers.onNavigate ?? vi.fn();
  const onReload = handlers.onReload ?? vi.fn();
  const view = render(
    <NextIntlClientProvider locale="en" messages={en as unknown as AbstractIntlMessages}>
      <CleverRosterRow
        row={row}
        onConnect={onConnect}
        onSync={onSync}
        onNavigate={onNavigate}
        onReload={onReload}
      />
    </NextIntlClientProvider>,
  );
  return { ...view, onConnect, onSync, onNavigate, onReload };
}

describe("CleverRosterRow (D20 N7)", () => {
  it("classifies missing credentials, reauth, and sync errors distinctly", () => {
    expect(classifyCleverError("CLEVER_CLIENT_ID is not configured")).toBe("not_configured");
    expect(classifyCleverError("oauth_not_configured")).toBe("not_configured");
    expect(classifyCleverError("invalid_grant: token expired")).toBe("needs_reauth");
    expect(classifyCleverError("Clever returned HTTP 502")).toBe("sync_failed");
  });

  it("renders all 7 states accurately", async () => {
    // 1. Not configured
    const s1 = renderRow(baseRow({ configured: false }));
    expect(s1.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("not_configured");
    expect(s1.getByTestId("clever-status-badge").textContent).toContain("Not configured");
    expect((s1.getByTestId("clever-connect-button") as HTMLButtonElement).disabled).toBe(true);
    expect(s1.getByTestId("clever-state-reason").textContent).toMatch(/credentials are not configured/i);
    s1.unmount();

    // 2. Not connected -> 3. Connecting -> redirect
    let resolveConnect!: (value: CleverActionOutcome) => void;
    const pendingConnect = new Promise<CleverActionOutcome>((resolve) => {
      resolveConnect = resolve;
    });
    const onNavigate = vi.fn();
    const s2 = renderRow(baseRow({ configured: true, connected: false }), {
      onConnect: () => pendingConnect,
      onNavigate,
    });
    expect(s2.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("not_connected");
    fireEvent.click(s2.getByTestId("clever-connect-button"));
    expect(s2.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("connecting");
    expect(s2.getByTestId("clever-live-status").textContent).toContain("Connecting to Clever");
    expect((s2.getByTestId("clever-connect-button") as HTMLButtonElement).disabled).toBe(true);
    resolveConnect({ ok: true, authorizationUrl: "https://clever.test/oauth/authorize?state=abc" });
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith("https://clever.test/oauth/authorize?state=abc"));
    s2.unmount();

    // 4. Connected -> 5. Sync running
    const s4 = renderRow(
      baseRow({ connected: true, phase: "connected", records: "412", lastSync: "5 min ago", remoteConnectionId: "conn-1" }),
      { onSync: async () => ({ ok: true, accepted: true }) },
    );
    expect(s4.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("connected");
    expect(s4.getByTestId("clever-sync-button")).toBeTruthy();
    expect(s4.getByTestId("clever-reconnect-button")).toBeTruthy();
    fireEvent.click(s4.getByTestId("clever-sync-button"));
    await waitFor(() =>
      expect(s4.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("sync_running"),
    );
    expect(s4.getByTestId("clever-live-status").textContent).toContain("sync is running");
    expect((s4.getByTestId("clever-sync-button") as HTMLButtonElement).disabled).toBe(true);
    s4.unmount();

    // 6. Sync failed with reason
    const s6 = renderRow(
      baseRow({
        connected: true,
        phase: "connected",
        remoteStatus: "error",
        lastSyncError: "Clever API rate limit exceeded (HTTP 429)",
      }),
    );
    expect(s6.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("sync_failed");
    expect(s6.getByTestId("clever-state-reason").textContent).toContain("rate limit exceeded");
    expect(s6.getByTestId("clever-sync-button")).toBeTruthy();
    expect(s6.getByTestId("clever-reconnect-button")).toBeTruthy();
    s6.unmount();

    // 7. Needs re-authorization
    const s7 = renderRow(
      baseRow({
        connected: true,
        phase: "connected",
        needsReauth: true,
        remoteStatus: "needs_reauth",
        lastSyncError: "District token revoked by Clever admin",
      }),
    );
    expect(s7.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("needs_reauth");
    expect(s7.getByTestId("clever-state-reason").textContent).toContain("revoked");
    expect(s7.getByTestId("clever-reconnect-button")).toBeTruthy();
    expect(screen.queryByTestId("clever-sync-button")).toBeNull();
  });

  it("transitions from connected to sync_failed with server reason when sync fails", async () => {
    const view = renderRow(baseRow({ connected: true, phase: "connected", remoteConnectionId: "conn-1" }), {
      onSync: async () => ({ ok: false, errorMessage: "Clever returned HTTP 503 during roster export" }),
    });
    fireEvent.click(view.getByTestId("clever-sync-button"));
    await waitFor(() =>
      expect(view.getByTestId("clever-roster-row").getAttribute("data-clever-state")).toBe("sync_failed"),
    );
    expect(view.getByTestId("clever-state-reason").textContent).toContain("HTTP 503 during roster export");
    expect(resolveCleverState(baseRow({ remoteStatus: "syncing" }), { connecting: false, syncing: false, overrideState: null, reason: null }).state).toBe("sync_running");
  });
});
