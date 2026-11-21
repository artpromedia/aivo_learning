import type { HTMLAttributes, ReactNode } from "react";
import styles from "./reference.module.css";

type HeadingTag = "h1" | "h2" | "h3";
type ReferenceHeadingProps = HTMLAttributes<HTMLHeadingElement> & {
  as?: HeadingTag;
  level?: 1 | 2 | 3;
  emphasis?: ReactNode;
};

export function ReferenceHeading({ as, level = 2, emphasis, children, className = "", ...props }: ReferenceHeadingProps) {
  const Tag = as ?? (`h${level}` as HeadingTag);
  return (
    <Tag {...props} className={`${styles.heading} ${styles[Tag]} ${className}`}>
      {children}{emphasis != null && <> <em className={styles.emphasis}>{emphasis}</em></>}
    </Tag>
  );
}
