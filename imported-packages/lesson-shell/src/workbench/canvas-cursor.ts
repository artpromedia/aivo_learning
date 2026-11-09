export interface CanvasCursor {
  row: number;
  column: number;
  rows: number;
  columns: number;
}

export type CanvasCursorAction = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End";

export function createCanvasCursor(rows: number, columns: number): CanvasCursor {
  return {
    row: 0,
    column: 0,
    rows: Math.max(1, Math.floor(rows)),
    columns: Math.max(1, Math.floor(columns)),
  };
}

export function moveCanvasCursor(cursor: CanvasCursor, action: CanvasCursorAction): CanvasCursor {
  switch (action) {
    case "ArrowUp":
      return { ...cursor, row: Math.max(0, cursor.row - 1) };
    case "ArrowDown":
      return { ...cursor, row: Math.min(cursor.rows - 1, cursor.row + 1) };
    case "ArrowLeft":
      return { ...cursor, column: Math.max(0, cursor.column - 1) };
    case "ArrowRight":
      return { ...cursor, column: Math.min(cursor.columns - 1, cursor.column + 1) };
    case "Home":
      return { ...cursor, column: 0 };
    case "End":
      return { ...cursor, column: cursor.columns - 1 };
  }
}

export function describeCanvasState(cursor: CanvasCursor, label = "Grid position"): string {
  return `${label}: row ${cursor.row + 1}, column ${cursor.column + 1}`;
}
