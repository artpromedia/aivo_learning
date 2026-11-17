import { createNativeMediaPort, type NativeRecorder } from "@mobile/components/learner-stage/nativeMediaPort";
import { requestMicrophonePermission } from "@mobile/lib/microphonePermission";

jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { extra: { speechCaptureBuild: true } } } }));
jest.mock("expo-speech", () => ({ stop: jest.fn(), speak: jest.fn() }));
jest.mock("expo-audio", () => ({ setAudioModeAsync: jest.fn(async () => undefined) }));
jest.mock("@mobile/lib/microphonePermission", () => ({ requestMicrophonePermission: jest.fn() }));
jest.mock("@/lib/api/stage-speech", () => ({ uploadStageSpeechAttempt: jest.fn() }));
jest.mock("@/lib/api/wire/base", () => ({ apiUrl: (url: string) => url, authHeaders: () => ({}) }));
jest.mock("@mobile/speak", () => ({ setStageSpeakRoute: jest.fn() }));
jest.mock("@mobile/components/stage/stageSpeech", () => ({ setStageSpeechRoute: jest.fn() }));

const stage = { sessionId: "s", problemId: "p", revision: 1 };
const policy = { kind: "enabled" as const, purpose: "assessed-speech" as const, locale: "en", policyVersion: "v1" };
const recorder = (): NativeRecorder => ({ prepareToRecordAsync: jest.fn(async () => undefined), record: jest.fn(), stop: jest.fn(async () => undefined), uri: null });

beforeEach(() => { jest.clearAllMocks(); });
test("cancel while permission is pending never prepares or records after permission resolves", async () => {
  let grant!: (value: "granted") => void;
  jest.mocked(requestMicrophonePermission).mockImplementation(() => new Promise((resolve) => { grant = resolve; }));
  const rec = recorder(), port = createNativeMediaPort({ recorder: () => rec }), signal = jest.fn();
  port.subscribe(signal);
  const pending = port.beginCapture(stage, "cancelled", policy);
  port.cancelCapture("cancelled");
  grant("granted"); await pending;
  expect(rec.prepareToRecordAsync).not.toHaveBeenCalled();
  expect(rec.record).not.toHaveBeenCalled();
  expect(signal).toHaveBeenLastCalledWith(expect.objectContaining({ state: "cancelled" }));
});

test("cancel during preparation releases the prepared recorder without starting it", async () => {
  jest.mocked(requestMicrophonePermission).mockResolvedValue("granted");
  let prepare!: () => void;
  const rec = recorder();
  jest.mocked(rec.prepareToRecordAsync).mockImplementation(() => new Promise((resolve) => { prepare = resolve; }));
  const port = createNativeMediaPort({ recorder: () => rec });
  const pending = port.beginCapture(stage, "preparing", policy);
  await Promise.resolve(); await Promise.resolve();
  port.cancelCapture("preparing"); prepare(); await pending;
  expect(rec.record).not.toHaveBeenCalled();
  expect(rec.stop).toHaveBeenCalled();
});

test("granted capture records normally, denial and preparation errors do not", async () => {
  for (const permission of ["granted", "denied"] as const) {
    jest.mocked(requestMicrophonePermission).mockResolvedValue(permission);
    const rec = recorder(), port = createNativeMediaPort({ recorder: () => rec });
    await port.beginCapture(stage, permission, policy);
    expect(rec.record).toHaveBeenCalledTimes(permission === "granted" ? 1 : 0);
    port.cancelCapture(permission);
  }
  jest.mocked(requestMicrophonePermission).mockResolvedValue("granted");
  const rec = recorder(), signal = jest.fn(), port = createNativeMediaPort({ recorder: () => rec });
  jest.mocked(rec.prepareToRecordAsync).mockRejectedValue(new Error("interrupted"));
  port.subscribe(signal); await port.beginCapture(stage, "error", policy);
  expect(rec.record).not.toHaveBeenCalled();
  expect(rec.stop).toHaveBeenCalled();
  expect(signal).toHaveBeenLastCalledWith(expect.objectContaining({ state: "unavailable", reason: "interrupted" }));
});
