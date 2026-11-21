import type { HTMLAttributes } from "react";
import styles from "./reference.module.css";

export type SectionBandVariant = "paper" | "white" | "sage" | "lavender" | "peach" | "evergreen";
type SectionBandProps = HTMLAttributes<HTMLElement> & { variant?: SectionBandVariant };

export function SectionBand({ variant = "paper", className = "", ...props }: SectionBandProps) {
  return <section {...props} className={`${styles.band} ${styles[variant]} ${className}`} />;
}
