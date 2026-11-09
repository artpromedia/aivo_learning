"use client";

import * as React from "react";

/**
 * Real connectivity signal for the W5 §6.15 offline banner — the same
 * `navigator.onLine` + online/offline listener pattern the W1 learner home
 * uses (components/learner/LearnerHomeV2.tsx). Nothing is simulated: the
 * banner appears only when the browser itself reports the connection lost.
 */
export function useOnline(): boolean {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
