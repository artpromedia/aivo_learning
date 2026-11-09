/**
 * Device enrollment identity for the AIVO Pad.
 *
 * The device-facing backend endpoints (/api/devices/sync,
 * /api/devices/lock-sessions) authenticate as the ENROLLED DEVICE: deviceId +
 * a raw enrollment token whose sha256 the server stores. On the AIVO Pad,
 * AivoOS provisioning (or the MDM enrollment step) writes these two values;
 * on ordinary phones/tablets they are absent, so everything device-scoped —
 * including Lesson Lock — stays honestly OFF.
 */
import * as SecureStore from "expo-secure-store";

const DEVICE_ID_KEY = "aivo.device.id";
const DEVICE_TOKEN_KEY = "aivo.device.enrollToken";

export interface DeviceCredentials {
  deviceId: string;
  enrollToken: string;
}

/** The enrolled-device credentials, or null on an unenrolled device. */
export async function loadDeviceCredentials(): Promise<DeviceCredentials | null> {
  try {
    const [deviceId, enrollToken] = await Promise.all([
      SecureStore.getItemAsync(DEVICE_ID_KEY),
      SecureStore.getItemAsync(DEVICE_TOKEN_KEY),
    ]);
    if (!deviceId || !enrollToken) return null;
    return { deviceId, enrollToken };
  } catch {
    return null;
  }
}

/** Provision this device (AivoOS setup / MDM enrollment / dev tooling). */
export async function saveDeviceCredentials(creds: DeviceCredentials): Promise<void> {
  await SecureStore.setItemAsync(DEVICE_ID_KEY, creds.deviceId);
  await SecureStore.setItemAsync(DEVICE_TOKEN_KEY, creds.enrollToken);
}

/** Remove the enrollment (device wipe / un-enroll). */
export async function clearDeviceCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(DEVICE_ID_KEY);
  await SecureStore.deleteItemAsync(DEVICE_TOKEN_KEY);
}

const INSTALLATION_ID_KEY = "aivo.device.installationId";

/** RFC-4122-shaped id; crypto.randomUUID with the house guarded fallback. */
function mintInstallationId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) {
    try {
      return c.randomUUID();
    } catch {
      /* fall through */
    }
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Durable opaque INSTALLATION identity for BYOD focus pairing (audit F02):
 * personal devices cannot read a hardware serial (Android 10+ restricts it,
 * iOS never exposes one), so the pairing contract identifies this app
 * installation instead — minted once, kept in SecureStore, and meaning
 * nothing outside AIVO.
 *
 * Reset/reinstall semantics: the value survives app updates and (on iOS,
 * where SecureStore is keychain-backed) usually survives reinstalls; an
 * Android uninstall clears it, so a reinstalled app pairs as a NEW device
 * and the parent removes the stale row explicitly. Returns null only when
 * secure storage is unavailable — such a device cannot hold enrollment
 * credentials either, so pairing honestly cannot proceed.
 */
export async function loadOrCreateInstallationId(): Promise<string | null> {
  try {
    const existing = await SecureStore.getItemAsync(INSTALLATION_ID_KEY);
    if (existing) return existing;
    const minted = mintInstallationId();
    await SecureStore.setItemAsync(INSTALLATION_ID_KEY, minted);
    return minted;
  } catch {
    return null;
  }
}
