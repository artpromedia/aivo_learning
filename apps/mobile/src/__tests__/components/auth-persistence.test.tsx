import * as SecureStore from "expo-secure-store";
import { restoreSession, consumePersistenceCleared, signOut } from "@mobile/auth";

const store = new Map<string, string>();
const read = SecureStore.getItemAsync as jest.Mock;
const remove = SecureStore.deleteItemAsync as jest.Mock;

beforeEach(async () => {
  read.mockImplementation(async (key: string) => store.get(key) ?? null);
  remove.mockImplementation(async (key: string) => { store.delete(key); });
  await signOut();
  store.clear();
  consumePersistenceCleared();
});

it("first launch with empty storage does not claim a saved sign-in was reset", async () => {
  expect(await restoreSession()).toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
});

it("first-launch read failures are not evidence of an existing saved sign-in", async () => {
  read.mockRejectedValue(new Error("storage locked"));
  expect(await restoreSession()).toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
});

it("a partially failed empty read does not claim a reset", async () => {
  read.mockImplementation(async (key: string) => {
    if (key === "aivo.user") throw new Error("locked");
    return null;
  });
  expect(await restoreSession()).toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
});

it("a confirmed corrupt saved sign-in is cleared and reported once", async () => {
  store.set("aivo.accessToken", "saved-token");
  store.set("aivo.user", "{corrupt-json");
  expect(await restoreSession()).toBeNull();
  expect(store.has("aivo.accessToken")).toBe(false);
  expect(store.has("aivo.user")).toBe(false);
  expect(consumePersistenceCleared()).toBe(true);
  expect(consumePersistenceCleared()).toBe(false);
  expect(await restoreSession()).toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
});

it("incomplete persisted sign-ins are reset rather than left behind", async () => {
  store.set("aivo.refreshToken", "orphaned-refresh");
  expect(await restoreSession()).toBeNull();
  expect(store.size).toBe(0);
  expect(consumePersistenceCleared()).toBe(true);
});

it("a failed reset never displays a successful reset message", async () => {
  store.set("aivo.user", "{broken");
  remove.mockRejectedValue(new Error("storage unavailable"));
  expect(await restoreSession()).toBeNull();
  expect(consumePersistenceCleared()).toBe(false);
});
