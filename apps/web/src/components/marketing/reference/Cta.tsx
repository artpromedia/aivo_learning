import Link from "next/link";
import type { ComponentProps } from "react";
import styles from "./reference.module.css";

type CtaProps = ComponentProps<typeof Link>;

export function PrimaryCta({ className = "", ...props }: CtaProps) {
  return <Link {...props} className={`${styles.cta} ${styles.primary} ${className}`} />;
}

export function SecondaryCta({ className = "", ...props }: CtaProps) {
  return <Link {...props} className={`${styles.cta} ${styles.secondary} ${className}`} />;
}
