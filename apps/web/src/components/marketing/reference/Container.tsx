import type { HTMLAttributes } from "react";
import styles from "./reference.module.css";

export function Container({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`${styles.container} ${className}`} />;
}
