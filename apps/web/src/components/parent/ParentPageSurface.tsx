import type { ReactNode } from "react";
import styles from "./ParentPageSurface.module.css";

/** Scoped to the parent inner pages; shared cards keep their public contracts. */
export function ParentPageSurface({ children }: { children: ReactNode }) {
  return <div className={styles.surface}>{children}</div>;
}
