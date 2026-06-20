"use client";

import * as React from "react";
import { endImpersonation } from "@/lib/api/stepup";

const KEY = "aivo_impersonate";
const EVT = "aivo-impersonate";

export function startImpersonation(name: string) {
  sessionStorage.setItem(KEY, name);
  window.dispatchEvent(new CustomEvent(EVT));
}
export function stopImpersonation() {
  // Restore the admin's own session server-side (best-effort), then clear the banner. The cookie is
  // always restored by the stop route even if identity-svc is unreachable, so the admin is never
  // stranded "as" another user.
  void endImpersonation();
  sessionStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent(EVT));
}

/** Reactive read of the current impersonation target (null when none). */
export function useImpersonation(): string | null {
  const [name, setName] = React.useState<string | null>(null);
  React.useEffect(() => {
    const read = () => setName(sessionStorage.getItem(KEY));
    read();
    window.addEventListener(EVT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(EVT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return name;
}
