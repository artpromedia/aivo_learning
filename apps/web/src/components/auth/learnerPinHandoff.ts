/**
 * This is a tab-local selection hint, never an authentication credential. It
 * can only pick a row in a separately authorized roster. The existing guardian
 * PIN endpoint independently checks the session, tenant and grant at save.
 * Only a salted digest crosses sign-in. No URL, log or storage contains a PIN,
 * learner identifier or name. Missing or stale hints never select a sibling.
 */
type Intent = "reset" | "return";
type Hint = { salt: string; digest: string; expires: number };
const STORAGE_KEY = "aivo.pin.selection.";
const TTL = 10 * 60 * 1000;

async function fingerprint(salt: string, id: string) {
  const bytes = new TextEncoder().encode(salt + ":" + id);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

export async function rememberPinSelection(id: string): Promise<boolean> {
  try {
    sessionStorage.removeItem(STORAGE_KEY + "reset");
    sessionStorage.removeItem(STORAGE_KEY + "return");
    if (!id) return false;
    const salt = crypto.randomUUID();
    const hint = { salt, digest: await fingerprint(salt, id), expires: Date.now() + TTL };
    sessionStorage.setItem(STORAGE_KEY + "reset", JSON.stringify(hint));
    return true;
  } catch {
    return false;
  }
}

export function takePinSelection(intent: Intent): Hint | null {
  try {
    const key = STORAGE_KEY + intent;
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!raw) return null;
    const value: Hint = JSON.parse(raw);
    const remaining = value.expires - Date.now();
    if (typeof value.salt !== "string" || typeof value.digest !== "string" ||
        !Number.isSafeInteger(value.expires) || remaining <= 0 || remaining > TTL) return null;
    return value;
  } catch {
    return null;
  }
}

export async function matchPinSelection<T extends { id: string }>(
  hint: Hint, roster: readonly T[],
): Promise<T | null> {
  for (const row of roster) {
    if (await fingerprint(hint.salt, row.id) === hint.digest) {
      return Date.now() < hint.expires ? row : null;
    }
  }
  return null;
}

/** A fresh, one-shot selection for the locked gate after the adult signs out. */
export function prepareLearnerReturn(hint: Hint) {
  try {
    sessionStorage.setItem(STORAGE_KEY + "return", JSON.stringify({ ...hint, expires: Date.now() + TTL }));
  } catch {
    // Sign-out must still proceed. The device will return to the normal picker.
  }
}
