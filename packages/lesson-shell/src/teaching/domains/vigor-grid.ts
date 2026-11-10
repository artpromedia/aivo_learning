export interface VigorCell { x: number; y: number }
export const sameVigorCell = (a: VigorCell, b: VigorCell): boolean => a.x === b.x && a.y === b.y;
export function vigorLineCells(a: VigorCell, b: VigorCell): VigorCell[] {
  if (![a.x, a.y, b.x, b.y].every(Number.isInteger) || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 64) throw new Error("Grid lines need bounded integer cells");
  const cells: VigorCell[] = [];
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y), sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    cells.push({ x, y });
    if (x === b.x && y === b.y) return cells;
    const twice = error * 2;
    if (twice >= dy) { error += dy; x += sx; }
    if (twice <= dx) { error += dx; y += sy; }
  }
}
