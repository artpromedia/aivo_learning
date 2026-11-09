export type BatchTwoSceneKind =
  | "ratio_table" | "expression" | "function_family" | "probability" | "transformation"
  | "solid_figure" | "circle_measure" | "right_triangle" | "proof_steps" | "unit_circle"
  | "vector_plane" | "matrix_grid" | "rate_of_change" | "logic_graph" | "finance_ledger";

export interface BatchTwoSceneProps {
  state: unknown;
  mini?: boolean;
  largeText?: boolean;
}
