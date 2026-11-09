"use client";

import * as React from "react";

/**
 * SSR/test-safe media-query flag: returns `fallback` until a real
 * `window.matchMedia` answers (jsdom test environments have none).
 */
export function useMediaFlag(query: string, fallback: boolean): boolean {
  const [value, setValue] = React.useState(fallback);
  React.useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(query);
    const update = () => setValue(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return value;
}
