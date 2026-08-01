// SELF-TEST FIXTURE (never shipped): a plain .ts module using a raw
// capability literal WITHOUT importing @aivo/focus-contract (or the mobile
// contract mirror). Nothing drift-locks the string, so this is P1.
export function isPinned(capability: string): boolean {
  return capability === "android_screen_pinning";
}
