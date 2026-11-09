import type * as React from "react";
import type { BatchTwoNativeSceneProps, BatchTwoSceneKind } from "./types";
import { RatioTableSceneNative } from "./ratio_table";
import { ExpressionSceneNative } from "./expression";
import { FunctionFamilySceneNative } from "./function_family";
import { ProbabilitySceneNative } from "./probability";
import { TransformationSceneNative } from "./transformation";
import { SolidFigureSceneNative } from "./solid_figure";
import { CircleMeasureSceneNative } from "./circle_measure";
import { RightTriangleSceneNative } from "./right_triangle";
import { ProofStepsSceneNative } from "./proof_steps";
import { UnitCircleSceneNative } from "./unit_circle";
import { VectorPlaneSceneNative } from "./vector_plane";
import { MatrixGridSceneNative } from "./matrix_grid";
import { RateOfChangeSceneNative } from "./rate_of_change";
import { LogicGraphSceneNative } from "./logic_graph";
import { FinanceLedgerSceneNative } from "./finance_ledger";

export const BATCH_TWO_NATIVE_SCENES: Record<BatchTwoSceneKind, React.ComponentType<BatchTwoNativeSceneProps>> = {
  ratio_table: RatioTableSceneNative,
  expression: ExpressionSceneNative,
  function_family: FunctionFamilySceneNative,
  probability: ProbabilitySceneNative,
  transformation: TransformationSceneNative,
  solid_figure: SolidFigureSceneNative,
  circle_measure: CircleMeasureSceneNative,
  right_triangle: RightTriangleSceneNative,
  proof_steps: ProofStepsSceneNative,
  unit_circle: UnitCircleSceneNative,
  vector_plane: VectorPlaneSceneNative,
  matrix_grid: MatrixGridSceneNative,
  rate_of_change: RateOfChangeSceneNative,
  logic_graph: LogicGraphSceneNative,
  finance_ledger: FinanceLedgerSceneNative,
};
