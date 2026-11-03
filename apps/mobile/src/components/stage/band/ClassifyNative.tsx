import { AssignmentBoard, patterns, type P7NativeProps } from "./p7NativeUi";
export function ClassifyNative(p: P7NativeProps) {
  const a = p.scene.bandActivity;
  return a?.kind === "classify" ? (
    <AssignmentBoard
      p={p}
      items={a.items}
      bins={a.bins.map((b) => ({
        ...b,
        glyph: b.glyph ?? patterns[b.pattern ?? "plain"],
      }))}
    />
  ) : null;
}
