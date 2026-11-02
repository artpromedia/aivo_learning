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
