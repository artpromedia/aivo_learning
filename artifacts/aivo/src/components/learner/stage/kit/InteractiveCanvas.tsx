"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import {
  createCanvasCursor,
  describeCanvasState,
  moveCanvasCursor,
  type CanvasCursorAction,
} from "@aivo/lesson-shell/client";
import { targetStyle } from "./kitStyles";

export interface InteractiveCanvasProps {
  register: AgeBand;
  rows: number;
  columns: number;
  targetCell?: { row: number; column: number; glyph: string; label: string };
  onCellSelect?: (row: number, column: number) => void;
  describeState?: (row: number, column: number) => string;
  renderCell?: (row: number, column: number) => React.ReactNode;
}

const KEY_ACTIONS: Record<string, CanvasCursorAction> = {
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  Home: "Home",
  End: "End",
};

export function InteractiveCanvas({
  register,
  rows,
  columns,
  targetCell,
  onCellSelect,
  describeState,
  renderCell,
}: InteractiveCanvasProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const canvasStateId = React.useId();
  const [cursor, setCursor] = React.useState(() => createCanvasCursor(rows, columns));
  React.useEffect(() => {
    setCursor(createCanvasCursor(rows, columns));
  }, [rows, columns]);
  const description =
    describeState?.(cursor.row, cursor.column) ??
    describeCanvasState(cursor, t("canvasPosition"));
  const rowCount = Math.max(1, rows);
  const columnCount = Math.max(1, columns);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const action = KEY_ACTIONS[event.key];
    if (action) {
      event.preventDefault();
      setCursor((current) => moveCanvasCursor(current, action));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onCellSelect?.(cursor.row, cursor.column);
    }
  };

  return (
    <div>
      <div
        role="grid"
        aria-label={t("canvasPosition")}
        aria-describedby={canvasStateId}
        onKeyDown={handleKeyDown}
        style={{
          display: "grid",
          gap: `var(--register-${register}-gap)`,
        }}
      >
        {Array.from({ length: rowCount }, (_, row) => (
          <div
            key={row}
            role="row"
            aria-rowindex={row + 1}
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
              gap: `var(--register-${register}-gap)`,
            }}
          >
            {Array.from({ length: columnCount }, (_, column) => {
              const selected = cursor.row === row && cursor.column === column;
              const isTarget = targetCell?.row === row + 1 && targetCell.column === column + 1;
              const cellDescription = describeState?.(row, column) ??
                describeCanvasState({ ...cursor, row, column }, t("canvasPosition"));
              return (
                <button
                  key={`${row}-${column}`}
                  type="button"
                  role="gridcell"
                  aria-rowindex={row + 1}
                  aria-colindex={column + 1}
                  aria-selected={selected}
                  aria-label={isTarget ? `${cellDescription}, ${targetCell?.label}` : cellDescription}
                  tabIndex={selected ? 0 : -1}
                  data-register-target={register}
                  style={{
                    ...targetStyle(register),
                    color: "var(--ink)",
                    backgroundColor: selected ? "var(--brand-wash)" : "var(--card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: "var(--radius-row)",
                  }}
                  onFocus={() => setCursor((current) => ({ ...current, row, column }))}
                  onClick={() => {
                    setCursor((current) => ({ ...current, row, column }));
                    onCellSelect?.(row, column);
                  }}
                >
                  <span>{row + 1},{column + 1}</span>
                  {renderCell?.(row, column)}
                  {isTarget && <span aria-hidden="true">{targetCell?.glyph}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p id={canvasStateId} aria-live="polite" role="status">
        {description}
      </p>
    </div>
  );
}
