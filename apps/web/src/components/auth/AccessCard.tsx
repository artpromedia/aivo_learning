"use client";

import { createContext, useContext, type ReactNode } from "react";
import styles from "./AccessFrame.module.css";

const InAccessCard = createContext(false);

/** The same exchange can finish during sign-in, invitation, MFA or account setup.
 * Keep its presentation local to the card, including inside a signed-in shell. */
export function AccessCard({ children }: { children: ReactNode }) {
  return (
    <InAccessCard.Provider value>
      <div className={styles.card}>{children}</div>
    </InAccessCard.Provider>
  );
}

export function useAccessCard() {
  return useContext(InAccessCard);
}
