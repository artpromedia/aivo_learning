/**
 * The default build keeps app.json's audio-capture block (Android RECORD_AUDIO blocked, expo-audio
 * microphone settings off). Only the approved capture-enabled variant (`AIVO_SPEECH_CAPTURE_BUILD=1`)
 * declares the microphone, with purpose strings, and exposes `extra.speechCaptureBuild` to the app.
 */
const MICROPHONE_PURPOSE =
  "Aivo uses the microphone only when you press Record on a speaking question, so your spoken answer can be checked. Recordings are sent for that answer only and are not kept on this device.";

module.exports = ({ config }) => {
  // Account entry v2 and activation v2 ship only in a new store binary (docs/auth/account-entry-v2-release.md
  // step 5). The fingerprint runtime version hashes `extra` but not environment variables, so recording both
  // flags here keeps an update built with them on from reaching a binary built with them off, and the reverse.
  config = {
    ...config,
    extra: {
      ...config.extra,
      accountEntryV2: process.env.EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2 === "true",
      activationV2: process.env.EXPO_PUBLIC_ACTIVATION_V2 === "true",
    },
  };
  if (process.env.EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2 === "true") {
    const authDomain = process.env.EXPO_PUBLIC_CLERK_PASSKEY_DOMAIN?.trim().toLowerCase();
    if (authDomain && !/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/.test(authDomain)) {
      throw new Error("EXPO_PUBLIC_CLERK_PASSKEY_DOMAIN must contain a hostname.");
    }
    config = {
      ...config,
      ...(authDomain ? {
        ios: { ...config.ios, associatedDomains: [...new Set([...(config.ios?.associatedDomains || []), "webcredentials:" + authDomain])] },
        android: { ...config.android, intentFilters: [...(config.android?.intentFilters || []), {
          action: "VIEW", autoVerify: true, category: ["BROWSABLE", "DEFAULT"],
          data: [{ scheme: "https", host: authDomain, pathPrefix: "/.well-known/assetlinks.json" }],
        }] },
      } : {}),
    };
  }
  if (process.env.AIVO_SPEECH_CAPTURE_BUILD !== "1") return { ...config, extra: { ...config.extra, speechCaptureBuild: false } };
  return {
    ...config,
    ios: { ...config.ios, infoPlist: { ...(config.ios && config.ios.infoPlist), NSMicrophoneUsageDescription: MICROPHONE_PURPOSE } },
    android: {
      ...config.android,
      permissions: [...new Set([...((config.android && config.android.permissions) || []), "android.permission.RECORD_AUDIO"])],
      blockedPermissions: ((config.android && config.android.blockedPermissions) || []).filter((permission) => permission !== "android.permission.RECORD_AUDIO"),
    },
    plugins: (config.plugins || []).map((plugin) =>
      Array.isArray(plugin) && plugin[0] === "expo-audio" ? ["expo-audio", { ...plugin[1], microphonePermission: MICROPHONE_PURPOSE, recordAudioAndroid: true }] : plugin,
    ),
    extra: { ...config.extra, speechCaptureBuild: true },
  };
};
