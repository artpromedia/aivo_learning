"use client";

import Link from "next/link";

export interface AdminPeriodOption {
  href: string;
  label: string;
  current: boolean;
}

export function AdminPeriodRange({ label, options }: { label: string; options: AdminPeriodOption[] }) {
  return (
    <nav
      aria-label={label}
      className="admin-period-range flex min-w-0 max-w-full flex-nowrap items-center gap-1 overflow-x-auto whitespace-nowrap"
    >
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.current ? "true" : undefined}
          onFocus={(event) => event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })}
          className={`admin-period-option inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
            option.current
              ? "bg-ws-pill text-ws-pill-fg"
              : "border border-default bg-card text-muted hover:bg-ws-pill-hover hover:text-ink"
          }`}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
