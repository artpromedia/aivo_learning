/** A build can opt into the redesigned entry independently of activation and splash. */
export function accountEntryEnabled(): boolean {
  return process.env.EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2 === "true";
}

export function validAdultEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function validDevicePin(value: string): boolean {
  return /^\d{4,6}$/.test(value);
}
