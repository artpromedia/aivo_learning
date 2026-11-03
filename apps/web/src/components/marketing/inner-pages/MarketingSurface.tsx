import type { ReactNode } from "react";
import styles from "./MarketingSurface.module.css";

type Surface = "editorial" | "legal" | "solution" | "journey" | "product" | "form" | "article";

/** Presentation shared only by the assigned inner marketing routes. */
export function MarketingSurface({ children, variant }: { children: ReactNode; variant: Surface }) {
  return <div className={styles.page} data-marketing-surface={variant}>{children}</div>;
}
