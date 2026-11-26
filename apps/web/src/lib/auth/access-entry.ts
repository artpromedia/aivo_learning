import { clerkWebEnabled } from "./provider-mode";

/** Opt in on the server only, after verifying this Clerk instance's Strict enumeration setting. */
export function accessEntryEnabled(): boolean {
  return process.env.AIVO_AUTH_ENTRY_V2 === "true" && clerkWebEnabled();
}
