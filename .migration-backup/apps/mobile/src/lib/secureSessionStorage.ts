import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

async function supported(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  return typeof SecureStore.isAvailableAsync === "function" ? SecureStore.isAvailableAsync()
    : typeof SecureStore.getItemAsync === "function" && typeof SecureStore.setItemAsync === "function" && typeof SecureStore.deleteItemAsync === "function";
}

export async function getItemAsync(key: string): Promise<string | null> {
  return await supported() ? SecureStore.getItemAsync(key) : null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  if (!await supported()) throw new Error("Secure storage unavailable");
  await SecureStore.setItemAsync(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  if (await supported()) await SecureStore.deleteItemAsync(key);
}
