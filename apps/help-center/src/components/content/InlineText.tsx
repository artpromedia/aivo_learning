import * as React from "react";
import Link from "next/link";
import { resolveLinkHref } from "@/lib/links";

/**
 * Render a small, safe inline markup subset to React nodes (no HTML injection):
 *   **bold**            → <strong>
 *   `code`              → <code>
 *   [label](token)      → internal <Link> or external <a>, via resolveLinkHref
 */
const PATTERN = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

export function InlineText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(PATTERN)) {
    const idx = match.index ?? 0;
    if (idx > last) nodes.push(text.slice(last, idx));
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key++}>{token.slice(1, -1)}</code>);
    } else {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        const label = m[1];
        const { href, external } = resolveLinkHref(m[2]);
        nodes.push(
          external ? (
            <a key={key++} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
          ) : (
            <Link key={key++} href={href}>{label}</Link>
          ),
        );
      } else {
        nodes.push(token);
      }
    }
    last = idx + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}
