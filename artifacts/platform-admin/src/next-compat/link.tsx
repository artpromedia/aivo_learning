/** `next/link` replacement: a plain anchor with client-side navigation. */
import * as React from "react";
import { clientNavigate } from "./navigation";

type UrlObject = {
  pathname?: string | null;
  query?: Record<string, string | number | boolean | readonly (string | number)[] | null | undefined> | string | null;
  hash?: string | null;
};

export type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | UrlObject;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean | null;
  shallow?: boolean;
  passHref?: boolean;
  legacyBehavior?: boolean;
  locale?: string | false;
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export function formatHref(href: string | UrlObject): string {
  if (typeof href === "string") return href;
  let out = href.pathname ?? "";
  if (href.query) {
    if (typeof href.query === "string") out += href.query.startsWith("?") ? href.query : `?${href.query}`;
    else {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries(href.query)) {
        if (v === null || v === undefined) continue;
        if (Array.isArray(v)) v.forEach((x) => sp.append(k, String(x)));
        else sp.set(k, String(v));
      }
      const s = sp.toString();
      if (s) out += `?${s}`;
    }
  }
  if (href.hash) out += href.hash.startsWith("#") ? href.hash : `#${href.hash}`;
  return out;
}

function isInternal(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { href, replace, scroll, prefetch: _p, shallow: _s, passHref: _ph, legacyBehavior: _lb, locale: _l, onClick, target, children, ...rest },
  ref,
) {
  const raw = formatHref(href);
  const internal = isInternal(raw);
  const domHref = internal ? BASE + raw : raw;
  return (
    <a
      ref={ref}
      href={domHref}
      target={target}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || !internal) return;
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (target && target !== "_self") return;
        if (rest.download !== undefined) return;
        const [pathPart] = raw.split("#");
        const here = window.location.pathname.replace(BASE, "") + window.location.search;
        if (raw.includes("#") && (pathPart === "" || pathPart === here)) return; // in-page anchor
        e.preventDefault();
        clientNavigate(raw, Boolean(replace), scroll !== false);
      }}
    >
      {children}
    </a>
  );
});

export default Link;
