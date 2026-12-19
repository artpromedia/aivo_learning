import type { ReactNode } from "react";
import styles from "./WorkspaceTable.module.css";

/** Keep the header associations intact on narrow screens. The scroll region
 * and native table share a name, even when several records are on the page. */
export function WorkspaceTable({
  caption,
  children,
  className,
}: {
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className={styles.scroller}>
      <table className={className ? `${styles.table} ${className}` : styles.table}>
        <caption className={styles.caption}>{caption}</caption>
        {children}
      </table>
    </div>
  );
}
