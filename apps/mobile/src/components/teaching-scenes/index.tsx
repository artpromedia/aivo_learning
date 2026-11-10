import React from "react";
import type { BatchTwoNativeSceneProps, BatchTwoSceneKind } from "./types";
import { SceneGeometryNative } from "./SceneGeometryNative";

const scene = (kind: BatchTwoSceneKind): React.ComponentType<BatchTwoNativeSceneProps> =>
  function BatchTwoNativeScene(props) {
    return <SceneGeometryNative kind={kind} {...props} />;
  };

export const BATCH_TWO_NATIVE_SCENES: Record<BatchTwoSceneKind, React.ComponentType<BatchTwoNativeSceneProps>> = {
  ratio_table: scene("ratio_table"),
  expression: scene("expression"),
  function_family: scene("function_family"),
  probability: scene("probability"),
  transformation: scene("transformation"),
  solid_figure: scene("solid_figure"),
  circle_measure: scene("circle_measure"),
  right_triangle: scene("right_triangle"),
  proof_steps: scene("proof_steps"),
  unit_circle: scene("unit_circle"),
  vector_plane: scene("vector_plane"),
  matrix_grid: scene("matrix_grid"),
  rate_of_change: scene("rate_of_change"),
  logic_graph: scene("logic_graph"),
  finance_ledger: scene("finance_ledger"),
};
