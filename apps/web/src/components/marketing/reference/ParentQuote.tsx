import type { HTMLAttributes, ReactNode } from "react";
import styles from "./reference.module.css";

type ParentQuoteProps = HTMLAttributes<HTMLElement> & {
  attribution: ReactNode;
  cite?: string;
};

export function ParentQuote({ attribution, cite, children, className = "", ...props }: ParentQuoteProps) {
  return (
    <figure {...props} className={`${styles.quote} ${className}`}>
      <blockquote cite={cite}>{children}</blockquote>
      <figcaption>{attribution}</figcaption>
    </figure>
  );
}
