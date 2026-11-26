import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { getItemAsync, setItemAsync } from "@mobile/lib/secureSessionStorage";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { restoreSession, consumePersistenceCleared, signOut } from "@mobile/auth";

jest.mock("expo-secure-store", () => ({
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));

const stored = new Map<string, string>();
const available = SecureStore.isAvailableAsync as jest.Mock;
const read = SecureStore.getItemAsync as jest.Mock;
const write = SecureStore.setItemAsync as jest.Mock;
const remove = SecureStore.deleteItemAsync as jest.Mock;

beforeEach(async () => {
  available.mockReset().mockResolvedValue(true);
  read.mockReset().mockImplementation(async (key: string) => stored.get(key) ?? null);
  write.mockReset().mockImplementation(async (key: string, value: string) => { stored.set(key, value); });
  remove.mockReset().mockImplementation(async (key: string) => { stored.delete(key); });
  await signOut();
  stored.clear();
  consumePersistenceCleared();
  jest.clearAllMocks();
});

afterEach(() => { jest.restoreAllMocks(); });

function missingNativeStore() {
  read.mockRejectedValue(new TypeError("ExpoSecureStore.default.getValueWithKeyAsync is not a function"));
  write.mockRejectedValue(new TypeError("Native secure store unavailable"));
  remove.mockRejectedValue(new TypeError("Native secure store unavailable"));
}

it("treats Expo web's unsupported native store as no saved session, without a reset banner or native calls", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  missingNativeStore();
  await expect(restoreSession()).resolves.toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
  await expect(secureKeyValueStore.getItem("@aivo/outbox")).resolves.toBeNull();
  await expect(secureKeyValueStore.removeItem("@aivo/outbox")).resolves.toBeUndefined();
  expect(read).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(available).not.toHaveBeenCalled();
});

it("also treats an unavailable native SecureStore as nothing saved", async () => {
  available.mockResolvedValue(false);
  missingNativeStore();
  await expect(restoreSession()).resolves.toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
  expect(read).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("does not claim unsupported writes were persisted or fall back to insecure storage", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  await expect(setItemAsync("aivo.accessToken", "token")).rejects.toThrow("Secure storage unavailable");
  expect(write).not.toHaveBeenCalled();
  expect(stored.size).toBe(0);
});

it("still reports a confirmed reset once when a corrupt saved native session really existed", async () => {
  stored.set("aivo.accessToken", "saved-token");
  stored.set("aivo.user", "{corrupt-json");
  await expect(restoreSession()).resolves.toBeNull();
  expect(stored.size).toBe(0);
  expect(remove).toHaveBeenCalledWith("aivo.accessToken");
  expect(consumePersistenceCleared()).toBe(true);
  expect(consumePersistenceCleared()).toBe(false);
});

it("does not report a reset for an empty supported native store", async () => {
  await expect(restoreSession()).resolves.toBeNull();
  expect(read).toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(consumePersistenceCleared()).toBe(false);
});

it("preserves real native read errors without inventing evidence of a saved session", async () => {
  read.mockRejectedValue(new Error("keychain locked"));
  await expect(getItemAsync("aivo.user")).rejects.toThrow("keychain locked");
  await expect(restoreSession()).resolves.toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
});

function seedSavedSession(expiresInSeconds: number) {
  const user = { userId: "synthetic-parent", role: "parent", availableRoles: ["parent"] };
  const token = tokenWithExpiry(expiresInSeconds);
  stored.set("aivo.user", JSON.stringify(user));
  stored.set("aivo.accessToken", token);
  stored.set("aivo.refreshToken", "synthetic-refresh");
  return { user, token };
}

function tokenWithExpiry(secondsFromNow: number, subject = "synthetic-parent") {
  const payload = JSON.stringify({ sub: subject, role: "PARENT", token_use: "access", exp: Math.floor(Date.now() / 1000) + secondsFromNow });
  return ["test", Buffer.from(payload).toString("base64url"), "fixture"].join(".");
}

it("retains an expired saved session offline and restores its user only after a successful renewal", async () => {
  const { user, token } = seedSavedSession(-60);
  const onIssue = jest.fn();
  const request = jest.spyOn(global, "fetch").mockRejectedValueOnce(new TypeError("Network request failed"));

  await expect(restoreSession(onIssue)).resolves.toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
  expect(onIssue.mock.calls.map(([issue]) => issue)).toEqual(["renewing", "unavailable"]);
  expect(stored.get("aivo.accessToken")).toBe(token);
  expect(stored.get("aivo.refreshToken")).toBe("synthetic-refresh");
  expect(stored.get("aivo.user")).toBe(JSON.stringify(user));
  expect(remove).not.toHaveBeenCalled();

  const renewed = tokenWithExpiry(3600);
  request.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ accessToken: renewed }) } as Response);
  onIssue.mockClear();
  await expect(restoreSession(onIssue)).resolves.toEqual(user);
  expect(request).toHaveBeenCalledTimes(2);
  expect(onIssue.mock.calls.map(([issue]) => issue)).toEqual(["renewing"]);
  expect(stored.get("aivo.accessToken")).toBe(renewed);
  expect(consumePersistenceCleared()).toBe(false);
});

it("leaves every credential in place when one native keychain read is locked, then restores after unlock", async () => {
  const { user } = seedSavedSession(3600);
  const before = new Map(stored);
  const onIssue = jest.fn();
  const request = jest.spyOn(global, "fetch").mockRejectedValue(new Error("Unexpected network request"));
  read.mockImplementation(async (key: string) => {
    if (key === "aivo.user") throw new Error("keychain locked");
    return stored.get(key) ?? null;
  });
  await expect(restoreSession(onIssue)).resolves.toBeNull();
  expect(onIssue.mock.calls).toEqual([["storage"]]);
  expect(stored).toEqual(before);
  expect(remove).not.toHaveBeenCalled();
  expect(consumePersistenceCleared()).toBe(false);

  read.mockImplementation(async (key: string) => stored.get(key) ?? null);
  onIssue.mockClear();
  await expect(restoreSession(onIssue)).resolves.toEqual(user);
  expect(onIssue).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it("withholds the saved adult profile when the retained token belongs to a different adult", async () => {
  seedSavedSession(3600);
  stored.set("aivo.accessToken", tokenWithExpiry(3600, "different-adult"));
  const before = new Map(stored);
  const onIssue = jest.fn();
  const request = jest.spyOn(global, "fetch").mockRejectedValue(new Error("Unexpected network request"));
  await expect(restoreSession(onIssue)).resolves.toBeNull();
  expect(onIssue.mock.calls).toEqual([["storage"]]);
  expect(stored).toEqual(before);
  expect(request).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(consumePersistenceCleared()).toBe(false);
});
