/**
 * Device microphone permission (B14).
 *
 * The server can know whether speech capture is READY (speech-eval-svc
 * reachable, consent recorded); only the device can grant the microphone.
 * The baseline access check asks here, then attests the answer on the
 * preferences write and on start (`microphonePermission`). A denial is an
 * explicit state the screen shows — never a silent fall back to typing
 * labelled "speech".
 *
 * Thin wrapper over expo-audio so screens (and tests) depend on one
 * three-valued answer rather than the native PermissionResponse shape. The
 * native module is loaded lazily and guarded (same pattern as
 * src/crashReport.ts): a runtime without it — web, a bare test renderer —
 * reads as "undetermined", which the screen treats as "not granted".
 */
export type MicrophonePermission = "granted" | "denied" | "undetermined";

type PermissionResponseLike = { granted?: boolean; status?: string; canAskAgain?: boolean } | null | undefined;
type ExpoAudioLike = {
  getRecordingPermissionsAsync?: () => Promise<PermissionResponseLike>;
  requestRecordingPermissionsAsync?: () => Promise<PermissionResponseLike>;
};

function expoAudio(): ExpoAudioLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-audio") as ExpoAudioLike;
  } catch {
    return null;
  }
}

function normalize(response: PermissionResponseLike): MicrophonePermission {
  if (!response) return "undetermined";
  if (response.granted === true || response.status === "granted") return "granted";
  if (response.status === "denied") return "denied";
  return "undetermined";
}

export async function getMicrophonePermission(): Promise<MicrophonePermission> {
  try {
    const mod = expoAudio();
    if (!mod?.getRecordingPermissionsAsync) return "undetermined";
    return normalize(await mod.getRecordingPermissionsAsync());
  } catch {
    return "undetermined";
  }
}

export async function requestMicrophonePermission(): Promise<MicrophonePermission> {
  try {
    const mod = expoAudio();
    if (!mod?.requestRecordingPermissionsAsync) return "undetermined";
    return normalize(await mod.requestRecordingPermissionsAsync());
  } catch {
    return "undetermined";
  }
}
