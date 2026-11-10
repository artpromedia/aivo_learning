import type * as React from "react";
import type { BatchTwoSceneKind, BatchTwoSceneProps } from "./sceneTypes";
import { SceneGeometryView } from "./SceneGeometryView";

export const BATCH_TWO_SCENES: Record<BatchTwoSceneKind, React.ComponentType<Omit<BatchTwoSceneProps, "kind">>> = {
  ratio_table: (props) => <SceneGeometryView kind="ratio_table" {...props} />,
  expression: (props) => <SceneGeometryView kind="expression" {...props} />,
  function_family: (props) => <SceneGeometryView kind="function_family" {...props} />,
  probability: (props) => <SceneGeometryView kind="probability" {...props} />,
  transformation: (props) => <SceneGeometryView kind="transformation" {...props} />,
  solid_figure: (props) => <SceneGeometryView kind="solid_figure" {...props} />,
  circle_measure: (props) => <SceneGeometryView kind="circle_measure" {...props} />,
  right_triangle: (props) => <SceneGeometryView kind="right_triangle" {...props} />,
  proof_steps: (props) => <SceneGeometryView kind="proof_steps" {...props} />,
  unit_circle: (props) => <SceneGeometryView kind="unit_circle" {...props} />,
  vector_plane: (props) => <SceneGeometryView kind="vector_plane" {...props} />,
  matrix_grid: (props) => <SceneGeometryView kind="matrix_grid" {...props} />,
  rate_of_change: (props) => <SceneGeometryView kind="rate_of_change" {...props} />,
  logic_graph: (props) => <SceneGeometryView kind="logic_graph" {...props} />,
  finance_ledger: (props) => <SceneGeometryView kind="finance_ledger" {...props} />,
};
