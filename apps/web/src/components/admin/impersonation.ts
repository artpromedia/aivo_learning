"use client";

import * as React from "react";

const KEY = "aivo_impersonate";
const EVT = "aivo-impersonate";

export function startImpersonation(name: string) {
  sessionStorage.setItem(KEY, name);
  window.dispatchEvent(new CustomEvent(EVT));
}
export function stopImpersonation() {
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
