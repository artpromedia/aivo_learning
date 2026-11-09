"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface AdminPageBreadcrumb {
  label: string;
  /** Omit for the current page. */
  href?: string;
}

export type AdminCrumb = AdminPageBreadcrumb;

export function AdminPageHeader({
  title,
  description,
  lede,
  actions,
  breadcrumbs,
  crumbs,
  crumbsLabel,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Alias of `description`. */
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: readonly AdminPageBreadcrumb[];
  /** Alias of `breadcrumbs`. */
  crumbs?: readonly AdminPageBreadcrumb[];
  /** Accessible name of the breadcrumb nav; defaults to the localized "Breadcrumb". */
  crumbsLabel?: string;
  className?: string;
}) {
  const t = useTranslations("admin.pageHeader");
  const trail = breadcrumbs ?? crumbs;
  const body = description ?? lede;

  return (
    <div data-e2e="admin-page-header" className={cn("mb-5", className)}>
      {trail?.length ? (
        <nav aria-label={crumbsLabel ?? t("breadcrumbs")} className="mb-3">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-muted">
            {trail.map((breadcrumb, index) => {
              const isCurrent = index === trail.length - 1;
              return (
                <li key={`${breadcrumb.label}-${index}`} className="flex items-center gap-1">
                  {index > 0 ? <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden /> : null}
                  {breadcrumb.href && !isCurrent ? (
                    <Link
                      href={breadcrumb.href}
                      className="rounded-sm hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                    >
                      {breadcrumb.label}
                    </Link>
                  ) : (
                    <span aria-current={isCurrent ? "page" : undefined}>{breadcrumb.label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      <div className="flex flex-col gap-3 min-[834px]:flex-row min-[834px]:items-start min-[834px]:justify-between">
        <div className="min-w-0">
          <h1 className="break-words font-heading text-xl font-bold text-ink">{title}</h1>
          {body ? <p className="mt-1 text-sm text-ink-2">{body}</p> : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 min-[834px]:shrink-0 min-[834px]:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
