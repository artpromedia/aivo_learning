import { AccessCard } from "./AccessCard";
import { useLocale } from "next-intl";
import { accessFrameLabels } from "./access-frame";
import type { ReactNode } from "react";
import styles from "./AccessFrame.module.css";

/** The auth layout owns the single logo and language control. The caller
 * retains the route's session checks and any back-forward cache guard. */
export function AccessFrame({
  children,
  learner = false,
  footer,
}: {
  children: ReactNode;
  learner?: boolean;
  footer?: ReactNode;
}) {
  return (
    <main id="main-content" tabIndex={-1} className={styles.frame} data-access-frame={learner ? "learner" : "adult"}>
      <AccessCard>{children}</AccessCard>
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </main>
  );
}

/** Signed-out client routes receive the auth slice, which omits the nav namespace. */
export function AccessSkipLink() {
  const labels = accessFrameLabels(useLocale());
  return <a className={styles.skip} href="#main-content">{labels.skip}</a>;
}
