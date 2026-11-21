import type { HTMLAttributes } from "react";
import styles from "./reference.module.css";

export function Eyebrow({ className = "", ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} className={`${styles.eyebrow} ${className}`} />;
}
