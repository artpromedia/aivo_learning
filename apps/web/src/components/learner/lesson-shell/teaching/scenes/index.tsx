import type * as React from "react";
import type { BatchTwoSceneKind, BatchTwoSceneProps } from "./BatchTwoScene";
import { RatioTableScene } from "./ratio_table";
import { ExpressionScene } from "./expression";
import { FunctionFamilyScene } from "./function_family";
import { ProbabilityScene } from "./probability";
import { TransformationScene } from "./transformation";
import { SolidFigureScene } from "./solid_figure";
import { CircleMeasureScene } from "./circle_measure";
import { RightTriangleScene } from "./right_triangle";
import { ProofStepsScene } from "./proof_steps";
import { UnitCircleScene } from "./unit_circle";
import { VectorPlaneScene } from "./vector_plane";
import { MatrixGridScene } from "./matrix_grid";
import { RateOfChangeScene } from "./rate_of_change";
import { LogicGraphScene } from "./logic_graph";
import { FinanceLedgerScene } from "./finance_ledger";

export const BATCH_TWO_SCENES: Record<BatchTwoSceneKind, React.ComponentType<Omit<BatchTwoSceneProps, "kind">>> = {
  ratio_table: RatioTableScene,
  expression: ExpressionScene,
  function_family: FunctionFamilyScene,
  probability: ProbabilityScene,
  transformation: TransformationScene,
  solid_figure: SolidFigureScene,
  circle_measure: CircleMeasureScene,
  right_triangle: RightTriangleScene,
  proof_steps: ProofStepsScene,
  unit_circle: UnitCircleScene,
  vector_plane: VectorPlaneScene,
  matrix_grid: MatrixGridScene,
  rate_of_change: RateOfChangeScene,
  logic_graph: LogicGraphScene,
  finance_ledger: FinanceLedgerScene,
};
