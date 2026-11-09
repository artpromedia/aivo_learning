/**
 * Masked-identifier helpers (design contract §6): visual strings use bullet
 * runs ("m•••@gmail.com"); screen-reader strings avoid bullet chars and read
 * naturally ("email ending in @gmail.com") — pages pass the SR string through
 * localized templates.
 */

export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.includes("@")) return "•••";
  const [local, domain] = email.split("@");
  const head = local.slice(0, 1);
  return `${head}•••@${domain}`;
}

/** The "@domain" tail used by SR-friendly copy. */
export function emailDomainTail(email: string | null | undefined): string {
  if (!email || !email.includes("@")) return "";
  return `@${email.split("@")[1]}`;
}

export function maskPhone(e164: string | null | undefined): string {
  if (!e164) return "•••";
  const digits = e164.replace(/\D/g, "");
  if (digits.length < 4) return "•••";
  return `+${digits.slice(0, 1)} ••• ${digits.slice(-4)}`;
}

/** Last digits used by SR-friendly copy ("phone ending in 4821"). */
export function phoneTail(e164: string | null | undefined): string {
  const digits = (e164 ?? "").replace(/\D/g, "");
  return digits.slice(-4);
}
