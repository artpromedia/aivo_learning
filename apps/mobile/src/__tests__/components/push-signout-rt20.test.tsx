let mockToken: string | null = "adult-token";
jest.mock("@/lib/api/wire/base", () => ({
  apiUrl: (p: string) => `https://api.test${p}`,
  authHeaders: () => (mockToken ? { Authorization: `Bearer ${mockToken}` } : {}),
}));
jest.mock(
  "expo-notifications",
  () => ({
    getPermissionsAsync: async () => ({ granted: true }),
    getDevicePushTokenAsync: async () => ({ data: "device-1", type: "ios" }),
  }),
  { virtual: true },
);

import { registerForPush, resetPushRegistration } from "@mobile/push";

test("RT-20: sign-out de-registers with the signing-out account's Authorization even when the token clears right after", async () => {
  const fetchMock = jest.fn(async () => ({ ok: true }) as Response);
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  await registerForPush();
  const pending = resetPushRegistration();
  mockToken = null; // authSignOut nulls the token synchronously
  await pending;
  const del = fetchMock.mock.calls.find((c) => (c as unknown[])[1] && ((c as unknown[])[1] as RequestInit).method === "DELETE") as unknown[] | undefined;
  expect(del).toBeTruthy();
  expect(((del![1] as RequestInit).headers as Record<string, string>).Authorization).toBe("Bearer adult-token");
});

test("RT-20: a hung DELETE never blocks sign-out past the bound", async () => {
  mockToken = "adult-token";
  (globalThis as { fetch: unknown }).fetch = jest.fn((url: string, init?: RequestInit) =>
    init?.method === "DELETE" ? new Promise(() => {}) : Promise.resolve({ ok: true } as Response));
  await registerForPush();
  const started = Date.now();
  await resetPushRegistration(50);
  expect(Date.now() - started).toBeLessThan(1000);
});
