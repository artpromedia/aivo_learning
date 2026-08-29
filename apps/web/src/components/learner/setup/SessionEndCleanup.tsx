"use client";

/**
 * End of session: drop every session-only choice (design handoff D4).
 *
 * "Just for today" promises the chips on My Learning Setup reset. This is the
 * component that keeps the promise at the moment a learner session actually
 * ends: it renders nothing and clears the session-only preference record as
 * soon as it mounts.
 *
 * It lives on /learner/exit, which is BOTH the adult-release screen and the
 * learner sign-out screen (the shell's sign-out link goes there, contract
 * H3), so one mount covers both exits. Clearing on ARRIVAL rather than on
 * submit is deliberate: a learner who lands on the exit screen and then goes
 * back has still ended the part of the session those choices belonged to, and
 * nothing here can be skipped by closing the tab instead of pressing the
 * button.
 *
 * Safe to mount anywhere and safe to mount twice: clearing is idempotent, and
 * sessionPrefs guards every storage touch. The stored profile is untouched,
 * so nothing a learner saved for good is affected.
 */

import * as React from "react";
import { clearSessionPrefs } from "./sessionPrefs";

export function SessionEndCleanup() {
  React.useEffect(() => {
    clearSessionPrefs();
  }, []);
  return null;
}
