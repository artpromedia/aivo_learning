import { describe, it, expect, vi, afterEach } from "vitest";
import {
  requestSeats,
  listSeatRequests,
  updateDistrictSettings,
  getDistrictSettings,
} from "./index";

/**
 * WS-3 (F-35) coverage for the district seat-request + settings mutations.
 *
 * These prove the client wiring is REAL — it awaits a persisted mutation on the
 * identity-svc endpoints through the BFF proxy, never a silent/blank success —
 * by standing up a STATEFUL mock identity upstream. The mock keeps an in-memory
 * store keyed exactly like the real `seat_requests` + `district_settings` rows,
 * so a POST persists and a subsequent GET reflects it: the same
 * create → persist → read round-trip the console relies on for pending state and
 * "reflected on reload".
 */

afterEach(() => {
  vi.restoreAllMocks();
});

/** A tenant-scoped in-memory identity-svc stand-in behind the BFF proxy. */
function mockIdentity() {
  const store = {
    // subscription limit the seat-request endpoint validates against
    currentSeats: 500,
    seatRequests: [] as Array<Record<string, unknown>>,
    settingsRow: {
      notificationPrefs: {} as Record<string, unknown>,
      branding: {} as Record<string, unknown>,
      featureOverrides: {} as Record<string, unknown>,
    },
  };
  const calls: Array<{ method: string; path: string; body: unknown }> = [];

  function json(status: number, data: unknown): Response {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => data,
    } as unknown as Response;
  }

  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    // Everything is proxied via /api/bff/identity/<path>
    const marker = "/api/bff/identity";
    const idx = url.indexOf(marker);
    if (idx === -1) throw new Error(`unexpected fetch ${url}`);
    const path = url.slice(idx + marker.length);
    calls.push({ method, path, body });

    // POST /api/district/seats/request → validate + persist a seat_requests row
    if (method === "POST" && path === "/api/district/seats/request") {
      const requested = Number(body?.requestedSeats);
      if (!Number.isInteger(requested) || requested < 1 || requested > 100000) {
        return json(400, { error: "requestedSeats must be an integer between 1 and 100000" });
      }
      if (requested <= store.currentSeats) {
        return json(400, {
          error: `Requested seats (${requested}) must exceed current allocation (${store.currentSeats})`,
        });
      }
      const row = {
        id: `req-${store.seatRequests.length + 1}`,
        tenantId: "tenant-1",
        requestedBy: "user-1",
        currentSeats: store.currentSeats,
        requestedSeats: requested,
        justification: (body?.justification ?? null) || null,
        status: "pending",
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      store.seatRequests.unshift(row);
      return json(200, { ok: true, request: row });
    }

    // GET /api/district/seats/requests → the persisted rows
    if (method === "GET" && path === "/api/district/seats/requests") {
      return json(200, { requests: store.seatRequests });
    }

    // PUT /api/district/settings → upsert the district_settings jsonb row
    if (method === "PUT" && path === "/api/district/settings") {
      if (body?.ssoConfig !== undefined) {
        return json(400, { error: "ssoConfig must be updated via PUT /api/district/sso" });
      }
      if (body?.notificationPrefs !== undefined) store.settingsRow.notificationPrefs = body.notificationPrefs;
      if (body?.featureOverrides !== undefined) store.settingsRow.featureOverrides = body.featureOverrides;
      if (body?.branding !== undefined) {
        store.settingsRow.branding = { ...store.settingsRow.branding, ...body.branding };
      }
      return json(200, { tenantId: "tenant-1", ...store.settingsRow });
    }

    // GET /api/district/settings → the read model built from the persisted row
    if (method === "GET" && path === "/api/district/settings") {
      const np = store.settingsRow.notificationPrefs as Record<string, boolean>;
      const fo = store.settingsRow.featureOverrides as Record<string, boolean>;
      const br = store.settingsRow.branding as Record<string, string>;
      return json(200, {
        notifications: Object.entries(np).map(([key, enabled]) => ({
          key,
          label: key,
          enabled,
          source: "configured",
        })),
        features: Object.entries(fo).map(([key, enabled]) => ({ key, enabled, source: "district" })),
        brandingSummary: {
          displayName: br.displayName ?? null,
          primaryColor: br.primaryColor ?? null,
          hasLogo: false,
          source: br.displayName || br.primaryColor ? "custom" : "default",
        },
      });
    }

    throw new Error(`unhandled ${method} ${path}`);
  });

  vi.stubGlobal("fetch", fetchMock);
  return { store, calls };
}

describe("F-35a requestSeats", () => {
  it("persists a seat request and reflects it in the pending list", async () => {
    const { store, calls } = mockIdentity();

    const created = await requestSeats({ requestedSeats: 600, justification: "two new schools" });
    expect(created.status).toBe("success");
    expect(created.data?.requestedSeats).toBe(600);
    expect(created.data?.currentSeats).toBe(500);
    expect(created.data?.status).toBe("pending");

    // The mutation actually hit the persist endpoint with the right method/body.
    const post = calls.find((c) => c.path === "/api/district/seats/request");
    expect(post?.method).toBe("POST");
    expect(post?.body).toMatchObject({ requestedSeats: 600, justification: "two new schools" });

    // Persisted: a fresh read of the list returns the row.
    expect(store.seatRequests).toHaveLength(1);
    const listed = await listSeatRequests();
    expect(listed.status).toBe("success");
    expect(listed.data).toHaveLength(1);
    expect(listed.data?.[0].requestedSeats).toBe(600);
    expect(listed.data?.[0].status).toBe("pending");
  });

  it("surfaces the service error (LOUD) when requested seats don't exceed the allocation", async () => {
    mockIdentity();
    const res = await requestSeats({ requestedSeats: 400 });
    expect(res.status).toBe("error");
    if (res.status === "error") {
      expect(res.error?.message).toMatch(/must exceed current allocation/i);
    }
  });
});

describe("F-35b updateDistrictSettings", () => {
  it("persists notification prefs and reflects them on a subsequent read", async () => {
    const { store, calls } = mockIdentity();

    const saved = await updateDistrictSettings({
      notificationPrefs: { emailNotifications: false, weeklyDigest: true },
    });
    expect(saved.status).toBe("success");

    const put = calls.find((c) => c.path === "/api/district/settings" && c.method === "PUT");
    expect(put).toBeDefined();
    expect(put?.body).toMatchObject({ notificationPrefs: { emailNotifications: false, weeklyDigest: true } });
    // Must NOT clobber unrelated sections with a partial edit.
    expect((put?.body as Record<string, unknown>).branding).toBeUndefined();
    expect((put?.body as Record<string, unknown>).featureOverrides).toBeUndefined();

    expect(store.settingsRow.notificationPrefs).toEqual({ emailNotifications: false, weeklyDigest: true });

    // Reflected on reload straight from the persisted row.
    const reloaded = await getDistrictSettings();
    expect(reloaded.status).toBe("success");
    const email = reloaded.data?.notifications.find((n) => n.key === "emailNotifications");
    expect(email?.enabled).toBe(false);
    expect(reloaded.data?.notifications.find((n) => n.key === "weeklyDigest")?.enabled).toBe(true);
  });

  it("persists branding display name + primary colour and reflects them on reload", async () => {
    const { store } = mockIdentity();

    const saved = await updateDistrictSettings({
      branding: { displayName: "Westside Unified", primaryColor: "#123456" },
    });
    expect(saved.status).toBe("success");
    expect(store.settingsRow.branding).toMatchObject({
      displayName: "Westside Unified",
      primaryColor: "#123456",
    });

    const reloaded = await getDistrictSettings();
    expect(reloaded.data?.brandingSummary.displayName).toBe("Westside Unified");
    expect(reloaded.data?.brandingSummary.primaryColor).toBe("#123456");
    expect(reloaded.data?.brandingSummary.source).toBe("custom");
  });

  it("persists a new feature override and reflects it on reload", async () => {
    const { store } = mockIdentity();

    const saved = await updateDistrictSettings({
      featureOverrides: { advancedAnalytics: true, betaTutor: false },
    });
    expect(saved.status).toBe("success");
    expect(store.settingsRow.featureOverrides).toEqual({ advancedAnalytics: true, betaTutor: false });

    const reloaded = await getDistrictSettings();
    const feat = reloaded.data?.features.find((f) => f.key === "advancedAnalytics");
    expect(feat?.enabled).toBe(true);
    expect(reloaded.data?.features.find((f) => f.key === "betaTutor")?.enabled).toBe(false);
  });

  it("does not send an ssoConfig payload on the generic settings write", async () => {
    const { calls } = mockIdentity();
    await updateDistrictSettings({ notificationPrefs: { emailNotifications: true } });
    const put = calls.find((c) => c.path === "/api/district/settings" && c.method === "PUT");
    expect((put?.body as Record<string, unknown>).ssoConfig).toBeUndefined();
  });
});
