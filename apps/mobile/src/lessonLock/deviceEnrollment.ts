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
