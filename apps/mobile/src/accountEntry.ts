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

/** Preserve a leading international dialing prefix; strip common display separators only. */
export function recoveryPhoneNumber(input: string): string | null {
  const number = input.trim().replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : null;
}
