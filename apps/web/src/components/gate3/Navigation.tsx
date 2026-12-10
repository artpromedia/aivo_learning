"use client";

import Link from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./Shell.module.css";

const groups = [
  [
    "Explore",
    [
      ["Platform", "/platform"],
      ["Try a lesson", "/platform/tour"],
      ["Meet the tutors", "/tutors"],
      ["Aivo Pad", "/aivo-pad"],
      ["About Aivo", "/about"],
      ["Blog", "/blog"],
      ["Aivo Shop", "https://shop.aivolearning.com/"],
      ["Help Center", "https://help.aivolearning.com/"],
      ["Contact", "/contact"],
    ],
  ],
  [
    "Families",
    [
      ["For families", "/families"],
      ["IEP support", "/families#iep"],
      ["Homeschool", "/families#homeschool"],
      ["Family pricing", "/families/pricing"],
      ["Get started", "/families/get-started"],
    ],
  ],
  [
    "Schools & districts",
    [
      ["Schools & districts", "/institutions/schools-districts"],
      ["Special education", "/institutions/special-education"],
      ["Pilot evidence", "/trust/evidence"],
      ["Talk to our team", "/institutions/discovery"],
      ["Partners", "/partners"],
    ],
  ],
  [
    "Trust",
    [
      ["Trust Center", "/trust"],
      ["Child data and privacy", "/trust/privacy-child-data"],
      ["Security", "/trust/security"],
      ["Accessibility", "/trust/accessibility"],
      ["AI governance", "/trust/ai-governance"],
      ["Service providers", "/trust/subprocessors"],
      ["Legal documents", "/legal"],
    ],
  ],
] as const;

export default function Navigation({
  language,
  signin,
  apps,
}: {
  language: ReactNode;
  signin: string;
  /** "Get the app" rows for the small-screen menu; absent when no store is configured. */
  apps?: ReactNode;
}) {
  const path = usePathname();
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState("");
  function reset() {
    setExpanded(false);
    setOpen("");
  }
  useEffect(() => {
    reset();
  }, [path]);
  useEffect(() => {
    function outside(e: Event) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) reset();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  return (
    <nav
      aria-label="Main navigation"
      ref={root}
      className={s.nav}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (open) {
          root.current?.querySelector<HTMLButtonElement>('[data-group][aria-expanded="true"]')?.focus();
          setOpen("");
        } else if (expanded) {
          reset();
          toggle.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={toggle}
        className={s.toggle}
        aria-expanded={expanded}
        aria-controls="public-nav"
        onClick={() => {
          setOpen("");
          setExpanded(!expanded);
        }}
      >
        {expanded ? <X size={18} /> : <Menu size={18} />} Menu
      </button>
      <div
        id="public-nav"
        className={s.links}
        data-expanded={expanded}
        // Not a control: the links inside are. This only closes the open menu
        // once one of them is followed.
        onClickCapture={(e) => {
          if (e.target instanceof Element && e.target.closest("a")) reset();
        }}
      >
        {groups.map(([label, rows], i) => (
          <div className={s.group} key={label}>
            <button
              type="button"
              data-group
              aria-expanded={label === open}
              aria-controls={"menu-" + i}
              onClick={() => setOpen(open === label ? "" : label)}
            >
              {label} <ChevronDown size={14} aria-hidden />
            </button>
            <div className={s.panel} id={"menu-" + i} hidden={open !== label}>
              {rows.map(([name, href]) => (
                <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
                  {name}
                </Link>
              ))}
            </div>
          </div>
        ))}
        <Link href="/family-experiences" className={s.experiences}>
          Family experiences
        </Link>
        <a href={signin} className={s.mobileSign}>
          Sign in
        </a>
        {apps && <div className={s.apps}>{apps}</div>}
        {language}
      </div>
    </nav>
  );
}
