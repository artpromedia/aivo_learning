"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * Role work-queue table (SPEC §8): pre-ranked real rows, each drilling into
 * the console that owns the work. Server-sorted — no client sort controls,
 * so no aria-sort is claimed. Header cells are proper column headers; the
 * whole surface stays readable at 200% zoom because it's a real table.
 */
export interface QueueColumn {
  key: string;
  label: string;
  align?: "start" | "end";
}

export interface QueueRow {
  id: string;
  href?: string;
  cells: Record<string, React.ReactNode>;
}

export function WorkQueue({
  columns,
  rows,
}: {
  columns: QueueColumn[];
  rows: QueueRow[];
}) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-subtle">
      <table className="w-full min-w-[480px] text-[13px]">
        <thead className="bg-surface text-[12px] uppercase tracking-wide text-muted">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={cn("px-3.5 py-2.5 font-bold", col.align === "end" ? "text-end" : "text-start")}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-subtle bg-card">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-surface">
              {columns.map((col, index) => (
                <td
                  key={col.key}
                  className={cn("px-3.5 py-2.5", col.align === "end" ? "text-end" : "text-start")}
                >
                  {index === 0 && row.href ? (
                    <Link
                      href={row.href}
                      className="font-extrabold text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {row.cells[col.key]}
                    </Link>
                  ) : (
                    row.cells[col.key]
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
