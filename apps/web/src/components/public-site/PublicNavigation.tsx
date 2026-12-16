"use client";

import { useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { stripLocalePrefix } from "@/i18n/config";
import styles from "./PublicSite.module.css";

type Props = {
  links: { href: string; label: string }[];
  label: string;
  openLabel: string;
  closeLabel: string;
};

export function PublicNavigation({ links, label, openLabel, closeLabel }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = stripLocalePrefix(usePathname() || "/").path;
  const Icon = open ? X : Menu;
  return (
    <nav className={styles.navigation} aria-label={label}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <button ref={trigger} aria-expanded={open} aria-controls={id} type="button"
        aria-label={open ? closeLabel : openLabel} onClick={() => setOpen(!open)}>
        <Icon size={22} aria-hidden />
      </button>
      <div className={styles.links} id={id} data-expanded={open}>
        {links.map(({ href, label: text }) => (
          <Link href={href} key={href} onClick={() => setOpen(false)}
            aria-current={stripLocalePrefix(href).path === current ? "page" : undefined}>
            {text}
          </Link>
        ))}
      </div>
    </nav>
  );
}
