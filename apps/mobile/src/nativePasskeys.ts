import { accountEntryEnabled } from "./accountEntry";

export function nativePasskeys() {
  if (!accountEntryEnabled() || !process.env.EXPO_PUBLIC_CLERK_PASSKEY_DOMAIN) return undefined;
  try {
    // Expo Go and pre-feature native builds lack the module. Keep their other sign-in methods usable.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- the Clerk provider needs the optional native adapter synchronously
    const { passkeys } = require("@clerk/expo-passkeys") as typeof import("@clerk/expo-passkeys");
    return passkeys.isSupported() ? passkeys : undefined;
  } catch { return undefined; }
}
