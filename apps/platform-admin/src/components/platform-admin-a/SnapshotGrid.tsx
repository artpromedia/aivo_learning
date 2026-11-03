"use client";

import { useMemo } from "react";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";

import { BILLING_SOURCE_IDS } from "@/lib/platform-api/source-ids";

export const RECOVERY_SOURCE = BILLING_SOURCE_IDS.recovery;
export const SERVICE_COST_SOURCE = BILLING_SOURCE_IDS.serviceCost;

export function SnapshotGrid<T extends { id: string }>({ rows, asOf, sourceId, heading, columns, emptyTitle, emptyBody, onRowClick }: {
  rows: T[];
  asOf: string | null;
  sourceId: string;
  heading: string;
  columns: GridColumn<T>[];
  emptyTitle: string;
  emptyBody: string;
  onRowClick?: (row: T) => void;
}) {
  const serialized = JSON.stringify(rows);
  const fetcher = useMemo(() => {
    const snapshot = JSON.parse(serialized) as T[];
    return async () => ({ rows: snapshot, asOf: asOf ?? "", total: snapshot.length, offset: 1, nextCursor: null, prevCursor: null, hiddenColumns: [], missingSources: [] });
  }, [serialized, asOf]);
  return <AdminDataGrid sourceId={sourceId} heading={heading} columns={columns} fetcher={fetcher} rowName={(row) => row.id} queryControls={false} onRowClick={onRowClick} emptyTitle={emptyTitle} emptyBody={emptyBody} />;
}
