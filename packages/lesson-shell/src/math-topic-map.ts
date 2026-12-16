import type { TeachingSpec } from "./teaching-generators.js";

export const MATH_TOPIC_KINDS = [
  "angle",
  "area_model",
  "array",
  "balance",
  "circle_measure",
  "coordinate",
  "count_bond",
  "count_compare",
  "data_display",
  "expression",
  "fraction_area",
  "fraction_ops",
  "function_family",
  "finance_ledger",
  "linear_function",
  "logic_graph",
  "matrix_grid",
  "measurement",
  "number_line",
  "open_line",
  "pattern",
  "place_value",
  "probability",
  "proof_steps",
  "rate_of_change",
  "ratio_table",
  "right_triangle",
  "shape_attributes",
  "solid_figure",
  "tape_diagram",
  "transformation",
  "unit_circle",
  "vector_plane",
] as const;
export type MathTopicKind = (typeof MATH_TOPIC_KINDS)[number];

export interface MathTopicRow {
  key: string;
  universeId: string | null;
  grade: string;
  subDomain: string;
  kind: MathTopicKind;
  spec: Readonly<Record<string, unknown>>;
}

export const MATH_TOPIC_MAP =   [
    {
      "key": "u.math.aivo.counting-cardinality.prek.count-three-by-touch",
      "universeId": "u.math.aivo.counting-cardinality.prek.count-three-by-touch",
      "grade": "PreK",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 3,
        "right": 0
      }
    },
    {
      "key": "u.math.aivo.counting-cardinality.prek.give-one-each",
      "universeId": "u.math.aivo.counting-cardinality.prek.give-one-each",
      "grade": "PreK",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "match",
        "left": 3,
        "right": 3
      }
    },
    {
      "key": "u.math.aivo.counting-cardinality.prek.point-more-fewer",
      "universeId": "u.math.aivo.counting-cardinality.prek.point-more-fewer",
      "grade": "PreK",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "more_fewer",
        "left": 5,
        "right": 2
      }
    },
    {
      "key": "u.math.aivo.counting-cardinality.prek.subitize-to-three",
      "universeId": "u.math.aivo.counting-cardinality.prek.subitize-to-three",
      "grade": "PreK",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "subitize",
        "left": 3,
        "right": 0
      }
    },
    {
      "key": "u.math.aivo.geometry-k5.prek.copy-block-structure",
      "universeId": "u.math.aivo.geometry-k5.prek.copy-block-structure",
      "grade": "PreK",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "compose",
        "shape": "square"
      }
    },
    {
      "key": "u.math.aivo.geometry-k5.prek.follow-position-words",
      "universeId": "u.math.aivo.geometry-k5.prek.follow-position-words",
      "grade": "PreK",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "position",
        "shape": "square"
      }
    },
    {
      "key": "u.math.aivo.geometry-k5.prek.match-shapes-outlines",
      "universeId": "u.math.aivo.geometry-k5.prek.match-shapes-outlines",
      "grade": "PreK",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "name",
        "shape": "triangle"
      }
    },
    {
      "key": "u.math.aivo.geometry-k5.prek.sort-shape-blocks",
      "universeId": "u.math.aivo.geometry-k5.prek.sort-shape-blocks",
      "grade": "PreK",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "classify",
        "shape": "circle"
      }
    },
    {
      "key": "u.math.aivo.measurement-data.prek.compare-length-directly",
      "universeId": "u.math.aivo.measurement-data.prek.compare-length-directly",
      "grade": "PreK",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "compare_length",
        "value": 7,
        "other": 4,
        "unit": "unit"
      }
    },
    {
      "key": "u.math.aivo.measurement-data.prek.full-empty-containers",
      "universeId": "u.math.aivo.measurement-data.prek.full-empty-containers",
      "grade": "PreK",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "liquid",
        "value": 0,
        "other": 10,
        "unit": "cup"
      }
    },
    {
      "key": "u.math.aivo.measurement-data.prek.pick-heavier-object",
      "universeId": "u.math.aivo.measurement-data.prek.pick-heavier-object",
      "grade": "PreK",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "scale",
        "value": 5,
        "other": 2,
        "unit": "block"
      }
    },
    {
      "key": "u.math.aivo.measurement-data.prek.sort-by-one-feature",
      "universeId": "u.math.aivo.measurement-data.prek.sort-by-one-feature",
      "grade": "PreK",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "picture",
        "values": [
          4,
          3
        ],
        "focus": "sort"
      }
    },
    {
      "key": "u.math.aivo.operations-algebraic-thinking.prek.copy-two-step-pattern",
      "universeId": "u.math.aivo.operations-algebraic-thinking.prek.copy-two-step-pattern",
      "grade": "PreK",
      "subDomain": "operations-algebraic-thinking",
      "kind": "pattern",
      "spec": {
        "view": "repeat",
        "core": [
          "red",
          "blue"
        ],
        "start": 0,
        "step": 0
      }
    },
    {
      "key": "u.math.aivo.operations-algebraic-thinking.prek.extend-pattern-next",
      "universeId": "u.math.aivo.operations-algebraic-thinking.prek.extend-pattern-next",
      "grade": "PreK",
      "subDomain": "operations-algebraic-thinking",
      "kind": "pattern",
      "spec": {
        "view": "repeat",
        "core": [
          "red",
          "blue"
        ],
        "start": 0,
        "step": 0
      }
    },
    {
      "key": "u.math.aivo.operations-algebraic-thinking.prek.show-one-more",
      "universeId": "u.math.aivo.operations-algebraic-thinking.prek.show-one-more",
      "grade": "PreK",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_compare",
      "spec": {
        "focus": "one_more",
        "left": 3,
        "right": 4
      }
    },
    {
      "key": "u.math.aivo.operations-algebraic-thinking.prek.take-one-away",
      "universeId": "u.math.aivo.operations-algebraic-thinking.prek.take-one-away",
      "grade": "PreK",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_compare",
      "spec": {
        "focus": "one_less",
        "left": 4,
        "right": 3
      }
    },
    {
      "key": "K.CC.A.1",
      "universeId": "u.math.ccss.k-cc-a-1",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "pattern",
      "spec": {
        "view": "sequence",
        "start": 10,
        "step": 10
      }
    },
    {
      "key": "K.CC.A.2",
      "universeId": "u.math.ccss.k-cc-a-2",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "open_line",
      "spec": {
        "focus": "count_on",
        "min": 0,
        "max": 20,
        "step": 1,
        "start": 7,
        "jumps": [
          1,
          1,
          1
        ]
      }
    },
    {
      "key": "K.CC.A.3",
      "universeId": "u.math.ccss.k-cc-a-3",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 6,
        "right": 0
      }
    },
    {
      "key": "K.CC.B.4",
      "universeId": "u.math.ccss.k-cc-b-4",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 7,
        "right": 0
      }
    },
    {
      "key": "K.CC.B.4a",
      "universeId": "u.math.ccss.k-cc-b-4a",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 7,
        "right": 0
      }
    },
    {
      "key": "K.CC.B.4b",
      "universeId": "u.math.ccss.k-cc-b-4b",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 7,
        "right": 0
      }
    },
    {
      "key": "K.CC.B.4c",
      "universeId": "u.math.ccss.k-cc-b-4c",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 7,
        "right": 0
      }
    },
    {
      "key": "K.CC.B.5",
      "universeId": "u.math.ccss.k-cc-b-5",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "count_touch",
        "left": 7,
        "right": 0
      }
    },
    {
      "key": "K.CC.C.6",
      "universeId": "u.math.ccss.k-cc-c-6",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "more_fewer",
        "left": 6,
        "right": 4
      }
    },
    {
      "key": "K.CC.C.7",
      "universeId": "u.math.ccss.k-cc-c-7",
      "grade": "K",
      "subDomain": "counting-cardinality",
      "kind": "open_line",
      "spec": {
        "focus": "compare",
        "min": 0,
        "max": 10,
        "step": 1,
        "start": 0,
        "jumps": [
          8
        ],
        "other": 5
      }
    },
    {
      "key": "K.G.A.1",
      "universeId": "u.math.ccss.k-g-a-1",
      "grade": "K",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "position",
        "shape": "square"
      }
    },
    {
      "key": "K.G.A.2",
      "universeId": "u.math.ccss.k-g-a-2",
      "grade": "K",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "orientation",
        "shape": "triangle"
      }
    },
    {
      "key": "K.G.A.3",
      "universeId": "u.math.ccss.k-g-a-3",
      "grade": "K",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "flat_solid",
        "shape": "cube"
      }
    },
    {
      "key": "K.G.B.4",
      "universeId": "u.math.ccss.k-g-b-4",
      "grade": "K",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "flat_solid",
        "shape": "cube"
      }
    },
    {
      "key": "K.G.B.5",
      "universeId": "u.math.ccss.k-g-b-5",
      "grade": "K",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "sides_vertices",
        "shape": "square"
      }
    },
    {
      "key": "K.G.B.6",
      "universeId": "u.math.ccss.k-g-b-6",
      "grade": "K",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "compose",
        "shape": "rectangle"
      }
    },
    {
      "key": "K.MD.A.1",
      "universeId": "u.math.ccss.k-md-a-1",
      "grade": "K",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "compare_length",
        "value": 8,
        "other": 5,
        "unit": "unit"
      }
    },
    {
      "key": "K.MD.A.2",
      "universeId": "u.math.ccss.k-md-a-2",
      "grade": "K",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "compare_length",
        "value": 8,
        "other": 5,
        "unit": "unit"
      }
    },
    {
      "key": "K.MD.B.3",
      "universeId": "u.math.ccss.k-md-b-3",
      "grade": "K",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "picture",
        "values": [
          4,
          2,
          3
        ],
        "focus": "sort"
      }
    },
    {
      "key": "K.OA.A.1",
      "universeId": "u.math.ccss.k-oa-a-1",
      "grade": "K",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_bond",
      "spec": {
        "total": 5,
        "left": 3,
        "right": 2
      }
    },
    {
      "key": "K.OA.A.2",
      "universeId": "u.math.ccss.k-oa-a-2",
      "grade": "K",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_bond",
      "spec": {
        "total": 5,
        "left": 3,
        "right": 2
      }
    },
    {
      "key": "K.OA.A.3",
      "universeId": "u.math.ccss.k-oa-a-3",
      "grade": "K",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_bond",
      "spec": {
        "total": 5,
        "left": 3,
        "right": 2
      }
    },
    {
      "key": "K.OA.A.4",
      "universeId": "u.math.ccss.k-oa-a-4",
      "grade": "K",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_bond",
      "spec": {
        "total": 10,
        "left": 6,
        "right": 4
      }
    },
    {
      "key": "K.OA.A.5",
      "universeId": "u.math.ccss.k-oa-a-5",
      "grade": "K",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_bond",
      "spec": {
        "total": 5,
        "left": 3,
        "right": 2
      }
    },
    {
      "key": "K.NBT.A.1",
      "universeId": "u.math.ccss.k-nbt-a-1",
      "grade": "K",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "teen",
        "value": 14
      }
    },
    {
      "key": "1.G.A.1",
      "universeId": "u.math.ccss.1-g-a-1",
      "grade": "1",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "sides_vertices",
        "shape": "triangle"
      }
    },
    {
      "key": "1.G.A.2",
      "universeId": "u.math.ccss.1-g-a-2",
      "grade": "1",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "compose",
        "shape": "rectangle"
      }
    },
    {
      "key": "1.G.A.3",
      "universeId": "u.math.ccss.1-g-a-3",
      "grade": "1",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "equal_shares",
        "shape": "circle",
        "shares": 4
      }
    },
    {
      "key": "1.MD.A.1",
      "universeId": "u.math.ccss.1-md-a-1",
      "grade": "1",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "compare_length",
        "value": 9,
        "other": 6,
        "unit": "unit"
      }
    },
    {
      "key": "1.MD.A.2",
      "universeId": "u.math.ccss.1-md-a-2",
      "grade": "1",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "ruler",
        "value": 6,
        "unit": "unit",
        "denominator": 1
      }
    },
    {
      "key": "1.MD.B.3",
      "universeId": "u.math.ccss.1-md-b-3",
      "grade": "1",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "clock",
        "value": 210,
        "unit": "minute"
      }
    },
    {
      "key": "1.MD.C.4",
      "universeId": "u.math.ccss.1-md-c-4",
      "grade": "1",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "tally",
        "values": [
          5,
          3,
          4
        ],
        "focus": "read"
      }
    },
    {
      "key": "1.OA.A.1",
      "universeId": "u.math.ccss.1-oa-a-1",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "part_whole",
        "a": 9,
        "b": 6
      }
    },
    {
      "key": "1.OA.A.2",
      "universeId": "u.math.ccss.1-oa-a-2",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "part_whole",
        "a": 9,
        "b": 6
      }
    },
    {
      "key": "1.OA.B.3",
      "universeId": "u.math.ccss.1-oa-b-3",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "count_bond",
      "spec": {
        "total": 10,
        "left": 7,
        "right": 3
      }
    },
    {
      "key": "1.OA.B.4",
      "universeId": "u.math.ccss.1-oa-b-4",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "open_line",
      "spec": {
        "focus": "subtract",
        "min": 0,
        "max": 20,
        "step": 1,
        "start": 8,
        "jumps": [
          2
        ]
      }
    },
    {
      "key": "1.OA.C.5",
      "universeId": "u.math.ccss.1-oa-c-5",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "open_line",
      "spec": {
        "focus": "count_on",
        "min": 0,
        "max": 20,
        "step": 1,
        "start": 8,
        "jumps": [
          1,
          1
        ]
      }
    },
    {
      "key": "1.OA.C.6",
      "universeId": "u.math.ccss.1-oa-c-6",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "open_line",
      "spec": {
        "focus": "add",
        "min": 0,
        "max": 20,
        "step": 1,
        "start": 8,
        "jumps": [
          2,
          3
        ]
      }
    },
    {
      "key": "1.OA.D.7",
      "universeId": "u.math.ccss.1-oa-d-7",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "balance",
      "spec": {
        "leftUnits": 3,
        "rightUnits": 8
      }
    },
    {
      "key": "1.OA.D.8",
      "universeId": "u.math.ccss.1-oa-d-8",
      "grade": "1",
      "subDomain": "operations-algebraic-thinking",
      "kind": "balance",
      "spec": {
        "leftUnits": 3,
        "rightUnits": 8
      }
    },
    {
      "key": "1.NBT.A.1",
      "universeId": "u.math.ccss.1-nbt-a-1",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "open_line",
      "spec": {
        "focus": "count_on",
        "min": 100,
        "max": 120,
        "step": 1,
        "start": 108,
        "jumps": [
          1,
          1,
          1
        ]
      }
    },
    {
      "key": "1.NBT.B.2",
      "universeId": "u.math.ccss.1-nbt-b-2",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "tens_ones",
        "value": 34
      }
    },
    {
      "key": "1.NBT.B.2a",
      "universeId": "u.math.ccss.1-nbt-b-2a",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "tens_ones",
        "value": 34
      }
    },
    {
      "key": "1.NBT.B.2b",
      "universeId": "u.math.ccss.1-nbt-b-2b",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "teen",
        "value": 16
      }
    },
    {
      "key": "1.NBT.B.2c",
      "universeId": "u.math.ccss.1-nbt-b-2c",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "tens_only",
        "value": 60
      }
    },
    {
      "key": "1.NBT.B.3",
      "universeId": "u.math.ccss.1-nbt-b-3",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "compare",
        "value": 47,
        "other": 52
      }
    },
    {
      "key": "1.NBT.C.4",
      "universeId": "u.math.ccss.1-nbt-c-4",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "add_regroup",
        "value": 38,
        "other": 25
      }
    },
    {
      "key": "1.NBT.C.5",
      "universeId": "u.math.ccss.1-nbt-c-5",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "ten_more",
        "value": 46
      }
    },
    {
      "key": "1.NBT.C.6",
      "universeId": "u.math.ccss.1-nbt-c-6",
      "grade": "1",
      "subDomain": "place-value-base-ten",
      "kind": "open_line",
      "spec": {
        "focus": "subtract",
        "min": 0,
        "max": 100,
        "step": 10,
        "start": 80,
        "jumps": [
          30
        ]
      }
    },
    {
      "key": "2.G.A.1",
      "universeId": "u.math.ccss.2-g-a-1",
      "grade": "2",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "sides_vertices",
        "shape": "pentagon"
      }
    },
    {
      "key": "2.G.A.2",
      "universeId": "u.math.ccss.2-g-a-2",
      "grade": "2",
      "subDomain": "geometry-k5",
      "kind": "array",
      "spec": {
        "rows": 3,
        "columns": 4
      }
    },
    {
      "key": "2.G.A.3",
      "universeId": "u.math.ccss.2-g-a-3",
      "grade": "2",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "equal_shares",
        "shape": "rectangle",
        "shares": 3
      }
    },
    {
      "key": "2.MD.A.1",
      "universeId": "u.math.ccss.2-md-a-1",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "ruler",
        "value": 7,
        "other": 4,
        "unit": "cm",
        "denominator": 1
      }
    },
    {
      "key": "2.MD.A.2",
      "universeId": "u.math.ccss.2-md-a-2",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "ruler",
        "value": 7,
        "other": 4,
        "unit": "cm",
        "denominator": 1
      }
    },
    {
      "key": "2.MD.A.3",
      "universeId": "u.math.ccss.2-md-a-3",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "ruler",
        "value": 9,
        "unit": "inch",
        "denominator": 1
      }
    },
    {
      "key": "2.MD.A.4",
      "universeId": "u.math.ccss.2-md-a-4",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "ruler",
        "value": 7,
        "other": 4,
        "unit": "cm",
        "denominator": 1
      }
    },
    {
      "key": "2.MD.B.5",
      "universeId": "u.math.ccss.2-md-b-5",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "tape_diagram",
      "spec": {
        "focus": "part_whole",
        "a": 27,
        "b": 15
      }
    },
    {
      "key": "2.MD.B.6",
      "universeId": "u.math.ccss.2-md-b-6",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "open_line",
      "spec": {
        "focus": "add",
        "min": 0,
        "max": 50,
        "step": 5,
        "start": 15,
        "jumps": [
          20
        ]
      }
    },
    {
      "key": "2.MD.C.7",
      "universeId": "u.math.ccss.2-md-c-7",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "clock",
        "value": 455,
        "unit": "minute"
      }
    },
    {
      "key": "2.MD.C.8",
      "universeId": "u.math.ccss.2-md-c-8",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "coins",
        "value": 67,
        "unit": "cent"
      }
    },
    {
      "key": "2.MD.D.10",
      "universeId": "u.math.ccss.2-md-d-10",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "bar",
        "values": [
          6,
          3,
          5,
          2
        ],
        "focus": "compare"
      }
    },
    {
      "key": "2.MD.D.9",
      "universeId": "u.math.ccss.2-md-d-9",
      "grade": "2",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "line_plot",
        "values": [
          4,
          5,
          5,
          6,
          6,
          6,
          7
        ],
        "focus": "read"
      }
    },
    {
      "key": "2.OA.A.1",
      "universeId": "u.math.ccss.2-oa-a-1",
      "grade": "2",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "part_whole",
        "a": 45,
        "b": 28
      }
    },
    {
      "key": "2.OA.B.2",
      "universeId": "u.math.ccss.2-oa-b-2",
      "grade": "2",
      "subDomain": "operations-algebraic-thinking",
      "kind": "open_line",
      "spec": {
        "focus": "add",
        "min": 0,
        "max": 20,
        "step": 1,
        "start": 7,
        "jumps": [
          3,
          5
        ]
      }
    },
    {
      "key": "2.OA.C.3",
      "universeId": "u.math.ccss.2-oa-c-3",
      "grade": "2",
      "subDomain": "operations-algebraic-thinking",
      "kind": "pattern",
      "spec": {
        "view": "odd_even",
        "start": 13,
        "step": 0
      }
    },
    {
      "key": "2.OA.C.4",
      "universeId": "u.math.ccss.2-oa-c-4",
      "grade": "2",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 4,
        "columns": 5
      }
    },
    {
      "key": "2.NBT.A.1",
      "universeId": "u.math.ccss.2-nbt-a-1",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "hundreds",
        "value": 706
      }
    },
    {
      "key": "2.NBT.A.1a",
      "universeId": "u.math.ccss.2-nbt-a-1a",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "hundreds",
        "value": 706
      }
    },
    {
      "key": "2.NBT.A.1b",
      "universeId": "u.math.ccss.2-nbt-a-1b",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "hundreds_only",
        "value": 400
      }
    },
    {
      "key": "2.NBT.A.2",
      "universeId": "u.math.ccss.2-nbt-a-2",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "pattern",
      "spec": {
        "view": "sequence",
        "start": 205,
        "step": 5
      }
    },
    {
      "key": "2.NBT.A.3",
      "universeId": "u.math.ccss.2-nbt-a-3",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "hundreds",
        "value": 706
      }
    },
    {
      "key": "2.NBT.A.4",
      "universeId": "u.math.ccss.2-nbt-a-4",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "compare",
        "value": 362,
        "other": 326
      }
    },
    {
      "key": "2.NBT.B.5",
      "universeId": "u.math.ccss.2-nbt-b-5",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "subtract_regroup",
        "value": 63,
        "other": 27
      }
    },
    {
      "key": "2.NBT.B.6",
      "universeId": "u.math.ccss.2-nbt-b-6",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "add_regroup",
        "value": 47,
        "other": 36
      }
    },
    {
      "key": "2.NBT.B.7",
      "universeId": "u.math.ccss.2-nbt-b-7",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "subtract_regroup",
        "value": 63,
        "other": 27
      }
    },
    {
      "key": "2.NBT.B.8",
      "universeId": "u.math.ccss.2-nbt-b-8",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "ten_more",
        "value": 345
      }
    },
    {
      "key": "2.NBT.B.9",
      "universeId": "u.math.ccss.2-nbt-b-9",
      "grade": "2",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "add_regroup",
        "value": 47,
        "other": 36
      }
    },
    {
      "key": "3.NF.A.1",
      "universeId": "u.math.ccss.3-nf-a-1",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "fraction_area",
      "spec": {
        "numerator": 3,
        "denominator": 4
      }
    },
    {
      "key": "3.NF.A.2",
      "universeId": "u.math.ccss.3-nf-a-2",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "number_line",
      "spec": {
        "denominator": 4,
        "scoredNumerator": 3
      }
    },
    {
      "key": "3.NF.A.2a",
      "universeId": "u.math.ccss.3-nf-a-2a",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "number_line",
      "spec": {
        "denominator": 4,
        "scoredNumerator": 3
      }
    },
    {
      "key": "3.NF.A.2b",
      "universeId": "u.math.ccss.3-nf-a-2b",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "number_line",
      "spec": {
        "denominator": 4,
        "scoredNumerator": 3
      }
    },
    {
      "key": "3.NF.A.3",
      "universeId": "u.math.ccss.3-nf-a-3",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "equivalent",
        "a": [
          1,
          2
        ],
        "b": [
          2,
          4
        ]
      }
    },
    {
      "key": "3.NF.A.3a",
      "universeId": "u.math.ccss.3-nf-a-3a",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "equivalent",
        "a": [
          1,
          2
        ],
        "b": [
          2,
          4
        ]
      }
    },
    {
      "key": "3.NF.A.3b",
      "universeId": "u.math.ccss.3-nf-a-3b",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "equivalent",
        "a": [
          1,
          2
        ],
        "b": [
          2,
          4
        ]
      }
    },
    {
      "key": "3.NF.A.3c",
      "universeId": "u.math.ccss.3-nf-a-3c",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "whole_as_fraction",
        "a": [
          6,
          2
        ],
        "b": [
          3,
          1
        ]
      }
    },
    {
      "key": "3.NF.A.3d",
      "universeId": "u.math.ccss.3-nf-a-3d",
      "grade": "3",
      "subDomain": "fractions-decimals",
      "kind": "fraction_area",
      "spec": {
        "numerator": 2,
        "denominator": 3,
        "compareTo": [
          2,
          5
        ]
      }
    },
    {
      "key": "3.G.A.1",
      "universeId": "u.math.ccss.3-g-a-1",
      "grade": "3",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "classify",
        "shape": "rhombus"
      }
    },
    {
      "key": "3.G.A.2",
      "universeId": "u.math.ccss.3-g-a-2",
      "grade": "3",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "equal_shares",
        "shape": "rectangle",
        "shares": 4
      }
    },
    {
      "key": "3.MD.A.1",
      "universeId": "u.math.ccss.3-md-a-1",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "clock",
        "value": 200,
        "other": 35,
        "unit": "minute"
      }
    },
    {
      "key": "3.MD.A.2",
      "universeId": "u.math.ccss.3-md-a-2",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "scale",
        "value": 450,
        "unit": "gram"
      }
    },
    {
      "key": "3.MD.B.3",
      "universeId": "u.math.ccss.3-md-b-3",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "bar",
        "values": [
          10,
          6,
          8,
          4
        ],
        "scale": 2,
        "focus": "compare"
      }
    },
    {
      "key": "3.MD.B.4",
      "universeId": "u.math.ccss.3-md-b-4",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "measurement",
      "spec": {
        "tool": "ruler",
        "value": 2.75,
        "unit": "inch",
        "denominator": 4
      }
    },
    {
      "key": "3.MD.C.5",
      "universeId": "u.math.ccss.3-md-c-5",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.5a",
      "universeId": "u.math.ccss.3-md-c-5a",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.5b",
      "universeId": "u.math.ccss.3-md-c-5b",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.6",
      "universeId": "u.math.ccss.3-md-c-6",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.7",
      "universeId": "u.math.ccss.3-md-c-7",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.7a",
      "universeId": "u.math.ccss.3-md-c-7a",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.7b",
      "universeId": "u.math.ccss.3-md-c-7b",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "tile",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.MD.C.7c",
      "universeId": "u.math.ccss.3-md-c-7c",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "distributive",
        "rows": 4,
        "columns": 7,
        "split": 5
      }
    },
    {
      "key": "3.MD.C.7d",
      "universeId": "u.math.ccss.3-md-c-7d",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "composite",
        "rows": 4,
        "columns": 6,
        "split": 3
      }
    },
    {
      "key": "3.MD.D.8",
      "universeId": "u.math.ccss.3-md-d-8",
      "grade": "3",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "perimeter",
        "rows": 3,
        "columns": 5
      }
    },
    {
      "key": "3.OA.A.1",
      "universeId": "u.math.ccss.3-oa-a-1",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 6,
        "columns": 7
      }
    },
    {
      "key": "3.OA.A.2",
      "universeId": "u.math.ccss.3-oa-a-2",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 4,
        "columns": 6,
        "focus": "divide"
      }
    },
    {
      "key": "3.OA.A.3",
      "universeId": "u.math.ccss.3-oa-a-3",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "equal_groups",
        "a": 4,
        "b": 6
      }
    },
    {
      "key": "3.OA.A.4",
      "universeId": "u.math.ccss.3-oa-a-4",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "balance",
      "spec": {
        "leftUnits": 0,
        "rightUnits": 24,
        "xCount": 3
      }
    },
    {
      "key": "3.OA.B.5",
      "universeId": "u.math.ccss.3-oa-b-5",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 3,
        "columns": 7,
        "focus": "commute"
      }
    },
    {
      "key": "3.OA.B.6",
      "universeId": "u.math.ccss.3-oa-b-6",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 4,
        "columns": 8,
        "focus": "divide"
      }
    },
    {
      "key": "3.OA.C.7",
      "universeId": "u.math.ccss.3-oa-c-7",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 6,
        "columns": 7
      }
    },
    {
      "key": "3.OA.D.8",
      "universeId": "u.math.ccss.3-oa-d-8",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "two_step",
        "a": 24,
        "b": 9
      }
    },
    {
      "key": "3.OA.D.9",
      "universeId": "u.math.ccss.3-oa-d-9",
      "grade": "3",
      "subDomain": "operations-algebraic-thinking",
      "kind": "pattern",
      "spec": {
        "view": "sequence",
        "start": 4,
        "step": 4
      }
    },
    {
      "key": "3.NBT.A.1",
      "universeId": "u.math.ccss.3-nbt-a-1",
      "grade": "3",
      "subDomain": "place-value-base-ten",
      "kind": "open_line",
      "spec": {
        "focus": "round",
        "min": 60,
        "max": 70,
        "step": 1,
        "start": 67,
        "jumps": [],
        "roundTo": 10
      }
    },
    {
      "key": "3.NBT.A.2",
      "universeId": "u.math.ccss.3-nbt-a-2",
      "grade": "3",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "add_regroup",
        "value": 358,
        "other": 274
      }
    },
    {
      "key": "3.NBT.A.3",
      "universeId": "u.math.ccss.3-nbt-a-3",
      "grade": "3",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "multiply_tens",
        "value": 7,
        "other": 40
      }
    },
    {
      "key": "4.NF.A.1",
      "universeId": "u.math.ccss.4-nf-a-1",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "equivalent",
        "a": [
          2,
          3
        ],
        "b": [
          4,
          6
        ]
      }
    },
    {
      "key": "4.NF.A.2",
      "universeId": "u.math.ccss.4-nf-a-2",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "compare_benchmark",
        "a": [
          3,
          8
        ],
        "b": [
          5,
          6
        ]
      }
    },
    {
      "key": "4.NF.B.3",
      "universeId": "u.math.ccss.4-nf-b-3",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "add",
        "a": [
          2,
          6
        ],
        "b": [
          3,
          6
        ]
      }
    },
    {
      "key": "4.NF.B.3a",
      "universeId": "u.math.ccss.4-nf-b-3a",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "add",
        "a": [
          2,
          6
        ],
        "b": [
          3,
          6
        ]
      }
    },
    {
      "key": "4.NF.B.3b",
      "universeId": "u.math.ccss.4-nf-b-3b",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "add",
        "a": [
          2,
          6
        ],
        "b": [
          3,
          6
        ]
      }
    },
    {
      "key": "4.NF.B.3c",
      "universeId": "u.math.ccss.4-nf-b-3c",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "mixed",
        "a": [
          11,
          4
        ],
        "b": [
          5,
          4
        ]
      }
    },
    {
      "key": "4.NF.B.3d",
      "universeId": "u.math.ccss.4-nf-b-3d",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "add",
        "a": [
          2,
          6
        ],
        "b": [
          3,
          6
        ]
      }
    },
    {
      "key": "4.NF.B.4",
      "universeId": "u.math.ccss.4-nf-b-4",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply_whole",
        "a": [
          2,
          5
        ],
        "whole": 3
      }
    },
    {
      "key": "4.NF.B.4a",
      "universeId": "u.math.ccss.4-nf-b-4a",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply_whole",
        "a": [
          2,
          5
        ],
        "whole": 3
      }
    },
    {
      "key": "4.NF.B.4b",
      "universeId": "u.math.ccss.4-nf-b-4b",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply_whole",
        "a": [
          2,
          5
        ],
        "whole": 3
      }
    },
    {
      "key": "4.NF.B.4c",
      "universeId": "u.math.ccss.4-nf-b-4c",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply_whole",
        "a": [
          2,
          5
        ],
        "whole": 3
      }
    },
    {
      "key": "4.NF.C.5",
      "universeId": "u.math.ccss.4-nf-c-5",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "tenths_hundredths",
        "a": [
          3,
          10
        ],
        "b": [
          4,
          100
        ]
      }
    },
    {
      "key": "4.NF.C.6",
      "universeId": "u.math.ccss.4-nf-c-6",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "decimal",
        "a": [
          62,
          100
        ]
      }
    },
    {
      "key": "4.NF.C.7",
      "universeId": "u.math.ccss.4-nf-c-7",
      "grade": "4",
      "subDomain": "fractions-decimals",
      "kind": "place_value",
      "spec": {
        "focus": "decimal_compare",
        "value": 0.4,
        "other": 0.38
      }
    },
    {
      "key": "4.G.A.1",
      "universeId": "u.math.ccss.4-g-a-1",
      "grade": "4",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "lines",
        "shape": "rectangle"
      }
    },
    {
      "key": "4.G.A.2",
      "universeId": "u.math.ccss.4-g-a-2",
      "grade": "4",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "classify",
        "shape": "trapezoid"
      }
    },
    {
      "key": "4.G.A.3",
      "universeId": "u.math.ccss.4-g-a-3",
      "grade": "4",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "symmetry",
        "shape": "hexagon"
      }
    },
    {
      "key": "4.MD.A.1",
      "universeId": "u.math.ccss.4-md-a-1",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 100,
        "unit": "m→cm"
      }
    },
    {
      "key": "4.MD.A.2",
      "universeId": "u.math.ccss.4-md-a-2",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 100,
        "unit": "m→cm"
      }
    },
    {
      "key": "4.MD.A.3",
      "universeId": "u.math.ccss.4-md-a-3",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "perimeter",
        "rows": 4,
        "columns": 9
      }
    },
    {
      "key": "4.MD.B.4",
      "universeId": "u.math.ccss.4-md-b-4",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "line_plot",
        "values": [
          0.125,
          0.25,
          0.25,
          0.375,
          0.5,
          0.5,
          0.75,
          0.875
        ],
        "focus": "fraction_difference"
      }
    },
    {
      "key": "4.MD.C.5",
      "universeId": "u.math.ccss.4-md-c-5",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "angle",
      "spec": {
        "scoredTarget": 60
      }
    },
    {
      "key": "4.MD.C.5a",
      "universeId": "u.math.ccss.4-md-c-5a",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "angle",
      "spec": {
        "scoredTarget": 60
      }
    },
    {
      "key": "4.MD.C.5b",
      "universeId": "u.math.ccss.4-md-c-5b",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "angle",
      "spec": {
        "scoredTarget": 60
      }
    },
    {
      "key": "4.MD.C.6",
      "universeId": "u.math.ccss.4-md-c-6",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "angle",
      "spec": {
        "scoredTarget": 60
      }
    },
    {
      "key": "4.MD.C.7",
      "universeId": "u.math.ccss.4-md-c-7",
      "grade": "4",
      "subDomain": "measurement-data",
      "kind": "angle",
      "spec": {
        "scoredTarget": 75,
        "focus": "additive"
      }
    },
    {
      "key": "4.OA.A.1",
      "universeId": "u.math.ccss.4-oa-a-1",
      "grade": "4",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "multiplicative_compare",
        "a": 5,
        "b": 4
      }
    },
    {
      "key": "4.OA.A.2",
      "universeId": "u.math.ccss.4-oa-a-2",
      "grade": "4",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "multiplicative_compare",
        "a": 5,
        "b": 4
      }
    },
    {
      "key": "4.OA.A.3",
      "universeId": "u.math.ccss.4-oa-a-3",
      "grade": "4",
      "subDomain": "operations-algebraic-thinking",
      "kind": "tape_diagram",
      "spec": {
        "focus": "two_step",
        "a": 96,
        "b": 8
      }
    },
    {
      "key": "4.OA.B.4",
      "universeId": "u.math.ccss.4-oa-b-4",
      "grade": "4",
      "subDomain": "operations-algebraic-thinking",
      "kind": "array",
      "spec": {
        "rows": 3,
        "columns": 8,
        "focus": "factors"
      }
    },
    {
      "key": "4.OA.C.5",
      "universeId": "u.math.ccss.4-oa-c-5",
      "grade": "4",
      "subDomain": "operations-algebraic-thinking",
      "kind": "pattern",
      "spec": {
        "view": "grow",
        "start": 3,
        "step": 4
      }
    },
    {
      "key": "4.NBT.A.1",
      "universeId": "u.math.ccss.4-nbt-a-1",
      "grade": "4",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "ten_times",
        "value": 7000,
        "other": 700
      }
    },
    {
      "key": "4.NBT.A.2",
      "universeId": "u.math.ccss.4-nbt-a-2",
      "grade": "4",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "ten_times",
        "value": 7000,
        "other": 700
      }
    },
    {
      "key": "4.NBT.A.3",
      "universeId": "u.math.ccss.4-nbt-a-3",
      "grade": "4",
      "subDomain": "place-value-base-ten",
      "kind": "open_line",
      "spec": {
        "focus": "round",
        "min": 4000,
        "max": 5000,
        "step": 100,
        "start": 4630,
        "jumps": [],
        "roundTo": 1000
      }
    },
    {
      "key": "4.NBT.B.4",
      "universeId": "u.math.ccss.4-nbt-b-4",
      "grade": "4",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "subtract_regroup",
        "value": 5203,
        "other": 1468
      }
    },
    {
      "key": "4.NBT.B.5",
      "universeId": "u.math.ccss.4-nbt-b-5",
      "grade": "4",
      "subDomain": "place-value-base-ten",
      "kind": "area_model",
      "spec": {
        "view": "distributive",
        "rows": 6,
        "columns": 34,
        "split": 30
      }
    },
    {
      "key": "4.NBT.B.6",
      "universeId": "u.math.ccss.4-nbt-b-6",
      "grade": "4",
      "subDomain": "place-value-base-ten",
      "kind": "array",
      "spec": {
        "rows": 4,
        "columns": 9,
        "focus": "divide_remainder",
        "remainder": 2
      }
    },
    {
      "key": "5.NF.A.1",
      "universeId": "u.math.ccss.5-nf-a-1",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "add",
        "a": [
          1,
          3
        ],
        "b": [
          1,
          4
        ]
      }
    },
    {
      "key": "5.NF.A.2",
      "universeId": "u.math.ccss.5-nf-a-2",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "add",
        "a": [
          1,
          3
        ],
        "b": [
          1,
          4
        ]
      }
    },
    {
      "key": "5.NF.B.3",
      "universeId": "u.math.ccss.5-nf-b-3",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "divide_whole",
        "a": [
          3,
          4
        ],
        "whole": 3
      }
    },
    {
      "key": "5.NF.B.4",
      "universeId": "u.math.ccss.5-nf-b-4",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply",
        "a": [
          2,
          3
        ],
        "b": [
          3,
          4
        ]
      }
    },
    {
      "key": "5.NF.B.4a",
      "universeId": "u.math.ccss.5-nf-b-4a",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply",
        "a": [
          2,
          3
        ],
        "b": [
          3,
          4
        ]
      }
    },
    {
      "key": "5.NF.B.4b",
      "universeId": "u.math.ccss.5-nf-b-4b",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "area_model",
      "spec": {
        "view": "fraction_sides",
        "rows": 2,
        "columns": 3,
        "unitDen": [
          3,
          4
        ]
      }
    },
    {
      "key": "5.NF.B.5",
      "universeId": "u.math.ccss.5-nf-b-5",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "scaling",
        "a": [
          3,
          4
        ],
        "whole": 8
      }
    },
    {
      "key": "5.NF.B.5a",
      "universeId": "u.math.ccss.5-nf-b-5a",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "scaling",
        "a": [
          3,
          4
        ],
        "whole": 8
      }
    },
    {
      "key": "5.NF.B.5b",
      "universeId": "u.math.ccss.5-nf-b-5b",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "scaling",
        "a": [
          3,
          4
        ],
        "whole": 8
      }
    },
    {
      "key": "5.NF.B.6",
      "universeId": "u.math.ccss.5-nf-b-6",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "multiply",
        "a": [
          2,
          3
        ],
        "b": [
          3,
          4
        ]
      }
    },
    {
      "key": "5.NF.B.7",
      "universeId": "u.math.ccss.5-nf-b-7",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "unit_by_whole",
        "a": [
          1,
          2
        ],
        "whole": 3
      }
    },
    {
      "key": "5.NF.B.7a",
      "universeId": "u.math.ccss.5-nf-b-7a",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "unit_by_whole",
        "a": [
          1,
          2
        ],
        "whole": 3
      }
    },
    {
      "key": "5.NF.B.7b",
      "universeId": "u.math.ccss.5-nf-b-7b",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "whole_by_unit",
        "a": [
          1,
          3
        ],
        "whole": 4
      }
    },
    {
      "key": "5.NF.B.7c",
      "universeId": "u.math.ccss.5-nf-b-7c",
      "grade": "5",
      "subDomain": "fractions-decimals",
      "kind": "fraction_ops",
      "spec": {
        "op": "unit_by_whole",
        "a": [
          1,
          2
        ],
        "whole": 3
      }
    },
    {
      "key": "5.G.A.1",
      "universeId": "u.math.ccss.5-g-a-1",
      "grade": "5",
      "subDomain": "geometry-k5",
      "kind": "coordinate",
      "spec": {
        "point": [
          3,
          4
        ]
      }
    },
    {
      "key": "5.G.A.2",
      "universeId": "u.math.ccss.5-g-a-2",
      "grade": "5",
      "subDomain": "geometry-k5",
      "kind": "coordinate",
      "spec": {
        "point": [
          3,
          4
        ]
      }
    },
    {
      "key": "5.G.B.3",
      "universeId": "u.math.ccss.5-g-b-3",
      "grade": "5",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "hierarchy",
        "shape": "square"
      }
    },
    {
      "key": "5.G.B.4",
      "universeId": "u.math.ccss.5-g-b-4",
      "grade": "5",
      "subDomain": "geometry-k5",
      "kind": "shape_attributes",
      "spec": {
        "focus": "hierarchy",
        "shape": "square"
      }
    },
    {
      "key": "5.MD.A.1",
      "universeId": "u.math.ccss.5-md-a-1",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 1000,
        "unit": "kg→g"
      }
    },
    {
      "key": "5.MD.B.2",
      "universeId": "u.math.ccss.5-md-b-2",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "data_display",
      "spec": {
        "view": "line_plot",
        "values": [
          0.125,
          0.25,
          0.25,
          0.5,
          0.5,
          0.75
        ],
        "focus": "center"
      }
    },
    {
      "key": "5.MD.C.3",
      "universeId": "u.math.ccss.5-md-c-3",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.3a",
      "universeId": "u.math.ccss.5-md-c-3a",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.3b",
      "universeId": "u.math.ccss.5-md-c-3b",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.4",
      "universeId": "u.math.ccss.5-md-c-4",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.5",
      "universeId": "u.math.ccss.5-md-c-5",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.5a",
      "universeId": "u.math.ccss.5-md-c-5a",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.5b",
      "universeId": "u.math.ccss.5-md-c-5b",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 4
      }
    },
    {
      "key": "5.MD.C.5c",
      "universeId": "u.math.ccss.5-md-c-5c",
      "grade": "5",
      "subDomain": "measurement-data",
      "kind": "area_model",
      "spec": {
        "view": "volume_composite",
        "rows": 2,
        "columns": 3,
        "depth": 4,
        "split": 2
      }
    },
    {
      "key": "5.OA.A.1",
      "universeId": "u.math.ccss.5-oa-a-1",
      "grade": "5",
      "subDomain": "operations-algebraic-thinking",
      "kind": "expression",
      "spec": {
        "focus": "order_ops",
        "a": 3,
        "b": 4,
        "c": 2
      }
    },
    {
      "key": "5.OA.A.2",
      "universeId": "u.math.ccss.5-oa-a-2",
      "grade": "5",
      "subDomain": "operations-algebraic-thinking",
      "kind": "expression",
      "spec": {
        "focus": "write",
        "a": 2,
        "b": 8,
        "c": 7
      }
    },
    {
      "key": "5.OA.B.3",
      "universeId": "u.math.ccss.5-oa-b-3",
      "grade": "5",
      "subDomain": "operations-algebraic-thinking",
      "kind": "pattern",
      "spec": {
        "view": "two_rules",
        "start": 0,
        "step": 3,
        "other": 6
      }
    },
    {
      "key": "5.NBT.A.1",
      "universeId": "u.math.ccss.5-nbt-a-1",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "ten_times",
        "value": 0.3,
        "other": 0.03
      }
    },
    {
      "key": "5.NBT.A.2",
      "universeId": "u.math.ccss.5-nbt-a-2",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "power_shift",
        "value": 4.7,
        "other": 100
      }
    },
    {
      "key": "5.NBT.A.3",
      "universeId": "u.math.ccss.5-nbt-a-3",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "decimal_compare",
        "value": 0.452,
        "other": 0.45
      }
    },
    {
      "key": "5.NBT.A.3a",
      "universeId": "u.math.ccss.5-nbt-a-3a",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "decimal_compare",
        "value": 0.452,
        "other": 0.45
      }
    },
    {
      "key": "5.NBT.A.3b",
      "universeId": "u.math.ccss.5-nbt-a-3b",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "decimal_compare",
        "value": 0.452,
        "other": 0.45
      }
    },
    {
      "key": "5.NBT.A.4",
      "universeId": "u.math.ccss.5-nbt-a-4",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "open_line",
      "spec": {
        "focus": "round",
        "min": 3.4,
        "max": 3.5,
        "step": 0.01,
        "start": 3.47,
        "jumps": [],
        "roundTo": 0.1
      }
    },
    {
      "key": "5.NBT.B.5",
      "universeId": "u.math.ccss.5-nbt-b-5",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "area_model",
      "spec": {
        "view": "distributive",
        "rows": 23,
        "columns": 14,
        "split": 10
      }
    },
    {
      "key": "5.NBT.B.6",
      "universeId": "u.math.ccss.5-nbt-b-6",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "array",
      "spec": {
        "rows": 12,
        "columns": 9,
        "focus": "divide_remainder",
        "remainder": 0
      }
    },
    {
      "key": "5.NBT.B.7",
      "universeId": "u.math.ccss.5-nbt-b-7",
      "grade": "5",
      "subDomain": "place-value-base-ten",
      "kind": "place_value",
      "spec": {
        "focus": "decimal_add",
        "value": 2.35,
        "other": 1.8
      }
    },
    {
      "key": "6.EE.A.1",
      "universeId": "u.math.ccss.6-ee-a-1",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "exponent",
        "a": 3,
        "b": 4
      }
    },
    {
      "key": "6.EE.A.2",
      "universeId": "u.math.ccss.6-ee-a-2",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "write",
        "a": 3,
        "b": 5,
        "c": 0
      }
    },
    {
      "key": "6.EE.A.2a",
      "universeId": "u.math.ccss.6-ee-a-2a",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "write",
        "a": 3,
        "b": 5,
        "c": 0
      }
    },
    {
      "key": "6.EE.A.2b",
      "universeId": "u.math.ccss.6-ee-a-2b",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "structure",
        "a": 3,
        "b": 5,
        "c": 2
      }
    },
    {
      "key": "6.EE.A.2c",
      "universeId": "u.math.ccss.6-ee-a-2c",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "evaluate",
        "a": 2,
        "b": 5,
        "c": 3
      }
    },
    {
      "key": "6.EE.A.3",
      "universeId": "u.math.ccss.6-ee-a-3",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "distribute",
        "a": 3,
        "b": 2,
        "var": "x"
      }
    },
    {
      "key": "6.EE.A.4",
      "universeId": "u.math.ccss.6-ee-a-4",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "distribute",
        "a": 3,
        "b": 2,
        "var": "x"
      }
    },
    {
      "key": "6.EE.B.5",
      "universeId": "u.math.ccss.6-ee-b-5",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 4,
        "rightUnits": 11
      }
    },
    {
      "key": "6.EE.B.6",
      "universeId": "u.math.ccss.6-ee-b-6",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "write",
        "a": 4,
        "b": 3,
        "c": 0
      }
    },
    {
      "key": "6.EE.B.7",
      "universeId": "u.math.ccss.6-ee-b-7",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 5,
        "rightUnits": 12
      }
    },
    {
      "key": "6.EE.B.8",
      "universeId": "u.math.ccss.6-ee-b-8",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "open_line",
      "spec": {
        "focus": "inequality",
        "min": 0,
        "max": 10,
        "step": 1,
        "start": 4,
        "jumps": [],
        "direction": "greater",
        "closed": false
      }
    },
    {
      "key": "6.EE.C.9",
      "universeId": "u.math.ccss.6-ee-c-9",
      "grade": "6",
      "subDomain": "expressions-equations",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "table",
        "a": 3,
        "h": 0,
        "k": 2
      }
    },
    {
      "key": "6.G.A.1",
      "universeId": "u.math.ccss.6-g-a-1",
      "grade": "6",
      "subDomain": "geometry-6-8",
      "kind": "area_model",
      "spec": {
        "view": "triangle",
        "rows": 4,
        "columns": 6
      }
    },
    {
      "key": "6.G.A.2",
      "universeId": "u.math.ccss.6-g-a-2",
      "grade": "6",
      "subDomain": "geometry-6-8",
      "kind": "area_model",
      "spec": {
        "view": "volume",
        "rows": 2,
        "columns": 3,
        "depth": 2,
        "unitDen": [
          2,
          2
        ]
      }
    },
    {
      "key": "6.G.A.3",
      "universeId": "u.math.ccss.6-g-a-3",
      "grade": "6",
      "subDomain": "geometry-6-8",
      "kind": "coordinate",
      "spec": {
        "point": [
          4,
          1
        ],
        "givenPoints": [
          [
            1,
            1
          ],
          [
            1,
            4
          ]
        ],
        "polygon": true
      }
    },
    {
      "key": "6.G.A.4",
      "universeId": "u.math.ccss.6-g-a-4",
      "grade": "6",
      "subDomain": "geometry-6-8",
      "kind": "solid_figure",
      "spec": {
        "shape": "prism",
        "dims": [
          3,
          2,
          4
        ],
        "focus": "net"
      }
    },
    {
      "key": "6.RP.A.1",
      "universeId": "u.math.ccss.6-rp-a-1",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "tape_diagram",
      "spec": {
        "focus": "ratio",
        "a": 2,
        "b": 3
      }
    },
    {
      "key": "6.RP.A.2",
      "universeId": "u.math.ccss.6-rp-a-2",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "unit_rate",
        "a": 12,
        "b": 4
      }
    },
    {
      "key": "6.RP.A.3",
      "universeId": "u.math.ccss.6-rp-a-3",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "table",
        "a": 3,
        "b": 5
      }
    },
    {
      "key": "6.RP.A.3a",
      "universeId": "u.math.ccss.6-rp-a-3a",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 2,
        "b": 5
      }
    },
    {
      "key": "6.RP.A.3b",
      "universeId": "u.math.ccss.6-rp-a-3b",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "unit_rate",
        "a": 12,
        "b": 4
      }
    },
    {
      "key": "6.RP.A.3c",
      "universeId": "u.math.ccss.6-rp-a-3c",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "percent",
        "a": 30,
        "b": 80
      }
    },
    {
      "key": "6.RP.A.3d",
      "universeId": "u.math.ccss.6-rp-a-3d",
      "grade": "6",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 12,
        "unit": "ft→in"
      }
    },
    {
      "key": "6.SP.A.1",
      "universeId": "u.math.ccss.6-sp-a-1",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          2,
          3,
          3,
          4,
          4,
          4,
          5,
          6
        ],
        "focus": "variability"
      }
    },
    {
      "key": "6.SP.A.2",
      "universeId": "u.math.ccss.6-sp-a-2",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          7
        ],
        "focus": "shape"
      }
    },
    {
      "key": "6.SP.A.3",
      "universeId": "u.math.ccss.6-sp-a-3",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          2,
          3,
          4,
          4,
          5,
          6
        ],
        "focus": "center"
      }
    },
    {
      "key": "6.SP.B.4",
      "universeId": "u.math.ccss.6-sp-b-4",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "histogram",
        "values": [
          3,
          5,
          7,
          8,
          12,
          14,
          15,
          18,
          21
        ],
        "focus": "read"
      }
    },
    {
      "key": "6.SP.B.5",
      "universeId": "u.math.ccss.6-sp-b-5",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          1,
          3,
          3,
          4,
          5,
          5,
          5,
          9
        ],
        "focus": "center"
      }
    },
    {
      "key": "6.SP.B.5a",
      "universeId": "u.math.ccss.6-sp-b-5a",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          1,
          3,
          3,
          4,
          5,
          5,
          5,
          9
        ],
        "focus": "center"
      }
    },
    {
      "key": "6.SP.B.5b",
      "universeId": "u.math.ccss.6-sp-b-5b",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          1,
          3,
          3,
          4,
          5,
          5,
          5,
          9
        ],
        "focus": "center"
      }
    },
    {
      "key": "6.SP.B.5c",
      "universeId": "u.math.ccss.6-sp-b-5c",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "box",
        "values": [
          2,
          4,
          5,
          7,
          8,
          9,
          12
        ],
        "focus": "spread"
      }
    },
    {
      "key": "6.SP.B.5d",
      "universeId": "u.math.ccss.6-sp-b-5d",
      "grade": "6",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          1,
          3,
          3,
          4,
          5,
          5,
          5,
          9
        ],
        "focus": "center"
      }
    },
    {
      "key": "6.NS.A.1",
      "universeId": "u.math.ccss.6-ns-a-1",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "fraction_ops",
      "spec": {
        "op": "divide",
        "a": [
          3,
          4
        ],
        "b": [
          1,
          8
        ]
      }
    },
    {
      "key": "6.NS.B.2",
      "universeId": "u.math.ccss.6-ns-b-2",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "array",
      "spec": {
        "rows": 12,
        "columns": 14,
        "focus": "divide_remainder",
        "remainder": 0
      }
    },
    {
      "key": "6.NS.B.3",
      "universeId": "u.math.ccss.6-ns-b-3",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "place_value",
      "spec": {
        "focus": "decimal_add",
        "value": 4.26,
        "other": 1.7
      }
    },
    {
      "key": "6.NS.B.4",
      "universeId": "u.math.ccss.6-ns-b-4",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "array",
      "spec": {
        "rows": 4,
        "columns": 6,
        "focus": "gcf",
        "other": 18
      }
    },
    {
      "key": "6.NS.C.5",
      "universeId": "u.math.ccss.6-ns-c-5",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.6",
      "universeId": "u.math.ccss.6-ns-c-6",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.6a",
      "universeId": "u.math.ccss.6-ns-c-6a",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.6b",
      "universeId": "u.math.ccss.6-ns-c-6b",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "coordinate",
      "spec": {
        "point": [
          -3,
          2
        ],
        "signed": true
      }
    },
    {
      "key": "6.NS.C.6c",
      "universeId": "u.math.ccss.6-ns-c-6c",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.7",
      "universeId": "u.math.ccss.6-ns-c-7",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.7a",
      "universeId": "u.math.ccss.6-ns-c-7a",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.7b",
      "universeId": "u.math.ccss.6-ns-c-7b",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -4,
        "jumps": [],
        "other": 3
      }
    },
    {
      "key": "6.NS.C.7c",
      "universeId": "u.math.ccss.6-ns-c-7c",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "absolute",
        "min": -8,
        "max": 8,
        "step": 1,
        "start": -5,
        "jumps": []
      }
    },
    {
      "key": "6.NS.C.7d",
      "universeId": "u.math.ccss.6-ns-c-7d",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "absolute",
        "min": -8,
        "max": 8,
        "step": 1,
        "start": -5,
        "jumps": []
      }
    },
    {
      "key": "6.NS.C.8",
      "universeId": "u.math.ccss.6-ns-c-8",
      "grade": "6",
      "subDomain": "the-number-system",
      "kind": "coordinate",
      "spec": {
        "point": [
          -3,
          2
        ],
        "signed": true
      }
    },
    {
      "key": "7.EE.A.1",
      "universeId": "u.math.ccss.7-ee-a-1",
      "grade": "7",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "combine_like",
        "a": 3,
        "b": 2,
        "c": 5
      }
    },
    {
      "key": "7.EE.A.2",
      "universeId": "u.math.ccss.7-ee-a-2",
      "grade": "7",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "combine_like",
        "a": 3,
        "b": 2,
        "c": 5
      }
    },
    {
      "key": "7.EE.B.3",
      "universeId": "u.math.ccss.7-ee-b-3",
      "grade": "7",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 4,
        "rightUnits": 10,
        "xCount": 2
      }
    },
    {
      "key": "7.EE.B.4",
      "universeId": "u.math.ccss.7-ee-b-4",
      "grade": "7",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 4,
        "rightUnits": 10,
        "xCount": 2
      }
    },
    {
      "key": "7.EE.B.4a",
      "universeId": "u.math.ccss.7-ee-b-4a",
      "grade": "7",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 4,
        "rightUnits": 10,
        "xCount": 2
      }
    },
    {
      "key": "7.EE.B.4b",
      "universeId": "u.math.ccss.7-ee-b-4b",
      "grade": "7",
      "subDomain": "expressions-equations",
      "kind": "open_line",
      "spec": {
        "focus": "inequality",
        "min": -2,
        "max": 10,
        "step": 1,
        "start": 3,
        "jumps": [],
        "direction": "less",
        "closed": true
      }
    },
    {
      "key": "7.G.A.1",
      "universeId": "u.math.ccss.7-g-a-1",
      "grade": "7",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            0,
            0
          ],
          [
            2,
            0
          ],
          [
            2,
            1
          ]
        ],
        "scale": 3
      }
    },
    {
      "key": "7.G.A.2",
      "universeId": "u.math.ccss.7-g-a-2",
      "grade": "7",
      "subDomain": "geometry-6-8",
      "kind": "shape_attributes",
      "spec": {
        "focus": "triangle_inequality",
        "shape": "triangle"
      }
    },
    {
      "key": "7.G.A.3",
      "universeId": "u.math.ccss.7-g-a-3",
      "grade": "7",
      "subDomain": "geometry-6-8",
      "kind": "solid_figure",
      "spec": {
        "shape": "prism",
        "dims": [
          4,
          3,
          2
        ],
        "focus": "cross_section"
      }
    },
    {
      "key": "7.G.B.4",
      "universeId": "u.math.ccss.7-g-b-4",
      "grade": "7",
      "subDomain": "geometry-6-8",
      "kind": "circle_measure",
      "spec": {
        "radius": 3,
        "focus": "circumference"
      }
    },
    {
      "key": "7.G.B.5",
      "universeId": "u.math.ccss.7-g-b-5",
      "grade": "7",
      "subDomain": "geometry-6-8",
      "kind": "angle",
      "spec": {
        "scoredTarget": 130,
        "focus": "supplementary"
      }
    },
    {
      "key": "7.G.B.6",
      "universeId": "u.math.ccss.7-g-b-6",
      "grade": "7",
      "subDomain": "geometry-6-8",
      "kind": "solid_figure",
      "spec": {
        "shape": "prism",
        "dims": [
          5,
          2,
          3
        ],
        "focus": "surface"
      }
    },
    {
      "key": "7.RP.A.1",
      "universeId": "u.math.ccss.7-rp-a-1",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "unit_rate",
        "a": 0.5,
        "b": 0.25
      }
    },
    {
      "key": "7.RP.A.2",
      "universeId": "u.math.ccss.7-rp-a-2",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 3,
        "b": 1
      }
    },
    {
      "key": "7.RP.A.2a",
      "universeId": "u.math.ccss.7-rp-a-2a",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 3,
        "b": 1
      }
    },
    {
      "key": "7.RP.A.2b",
      "universeId": "u.math.ccss.7-rp-a-2b",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 3,
        "b": 1
      }
    },
    {
      "key": "7.RP.A.2c",
      "universeId": "u.math.ccss.7-rp-a-2c",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 3,
        "b": 1
      }
    },
    {
      "key": "7.RP.A.2d",
      "universeId": "u.math.ccss.7-rp-a-2d",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 3,
        "b": 1
      }
    },
    {
      "key": "7.RP.A.3",
      "universeId": "u.math.ccss.7-rp-a-3",
      "grade": "7",
      "subDomain": "ratios-proportional-relationships",
      "kind": "ratio_table",
      "spec": {
        "focus": "percent",
        "a": 15,
        "b": 60
      }
    },
    {
      "key": "7.SP.A.1",
      "universeId": "u.math.ccss.7-sp-a-1",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          4,
          5,
          5,
          6,
          6,
          6,
          7,
          7
        ],
        "focus": "random_sample"
      }
    },
    {
      "key": "7.SP.A.2",
      "universeId": "u.math.ccss.7-sp-a-2",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          4,
          5,
          5,
          6,
          6,
          6,
          7,
          7
        ],
        "focus": "random_sample"
      }
    },
    {
      "key": "7.SP.B.3",
      "universeId": "u.math.ccss.7-sp-b-3",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          3,
          4,
          5,
          5,
          6,
          7
        ],
        "other": [
          6,
          7,
          8,
          8,
          9,
          10
        ],
        "focus": "compare"
      }
    },
    {
      "key": "7.SP.B.4",
      "universeId": "u.math.ccss.7-sp-b-4",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "dot_plot",
        "values": [
          3,
          4,
          5,
          5,
          6,
          7
        ],
        "other": [
          6,
          7,
          8,
          8,
          9,
          10
        ],
        "focus": "compare"
      }
    },
    {
      "key": "7.SP.C.5",
      "universeId": "u.math.ccss.7-sp-c-5",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "scale",
        "outcomes": 10,
        "favourable": 7
      }
    },
    {
      "key": "7.SP.C.6",
      "universeId": "u.math.ccss.7-sp-c-6",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "simulation",
        "outcomes": 6,
        "favourable": 2
      }
    },
    {
      "key": "7.SP.C.7",
      "universeId": "u.math.ccss.7-sp-c-7",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "spinner",
        "outcomes": 4,
        "favourable": 1
      }
    },
    {
      "key": "7.SP.C.7a",
      "universeId": "u.math.ccss.7-sp-c-7a",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "spinner",
        "outcomes": 4,
        "favourable": 1
      }
    },
    {
      "key": "7.SP.C.7b",
      "universeId": "u.math.ccss.7-sp-c-7b",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "spinner",
        "outcomes": 4,
        "favourable": 1
      }
    },
    {
      "key": "7.SP.C.8",
      "universeId": "u.math.ccss.7-sp-c-8",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "tree",
        "outcomes": 2,
        "favourable": 1,
        "second": 3
      }
    },
    {
      "key": "7.SP.C.8a",
      "universeId": "u.math.ccss.7-sp-c-8a",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "tree",
        "outcomes": 2,
        "favourable": 1,
        "second": 3
      }
    },
    {
      "key": "7.SP.C.8b",
      "universeId": "u.math.ccss.7-sp-c-8b",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "tree",
        "outcomes": 2,
        "favourable": 1,
        "second": 3
      }
    },
    {
      "key": "7.SP.C.8c",
      "universeId": "u.math.ccss.7-sp-c-8c",
      "grade": "7",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "simulation",
        "outcomes": 6,
        "favourable": 2
      }
    },
    {
      "key": "7.NS.A.1",
      "universeId": "u.math.ccss.7-ns-a-1",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_add",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": 3,
        "jumps": [
          -7
        ]
      }
    },
    {
      "key": "7.NS.A.1a",
      "universeId": "u.math.ccss.7-ns-a-1a",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_add",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": 3,
        "jumps": [
          -7
        ]
      }
    },
    {
      "key": "7.NS.A.1b",
      "universeId": "u.math.ccss.7-ns-a-1b",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_add",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": 3,
        "jumps": [
          -7
        ]
      }
    },
    {
      "key": "7.NS.A.1c",
      "universeId": "u.math.ccss.7-ns-a-1c",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_add",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": 3,
        "jumps": [
          -7
        ]
      }
    },
    {
      "key": "7.NS.A.1d",
      "universeId": "u.math.ccss.7-ns-a-1d",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_add",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": 3,
        "jumps": [
          -7
        ]
      }
    },
    {
      "key": "7.NS.A.2",
      "universeId": "u.math.ccss.7-ns-a-2",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_multiply",
        "min": -12,
        "max": 12,
        "step": 1,
        "start": 0,
        "jumps": [
          -3,
          -3,
          -3
        ]
      }
    },
    {
      "key": "7.NS.A.2a",
      "universeId": "u.math.ccss.7-ns-a-2a",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_multiply",
        "min": -12,
        "max": 12,
        "step": 1,
        "start": 0,
        "jumps": [
          -3,
          -3,
          -3
        ]
      }
    },
    {
      "key": "7.NS.A.2b",
      "universeId": "u.math.ccss.7-ns-a-2b",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_multiply",
        "min": -12,
        "max": 12,
        "step": 1,
        "start": 0,
        "jumps": [
          -3,
          -3,
          -3
        ]
      }
    },
    {
      "key": "7.NS.A.2c",
      "universeId": "u.math.ccss.7-ns-a-2c",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_multiply",
        "min": -12,
        "max": 12,
        "step": 1,
        "start": 0,
        "jumps": [
          -3,
          -3,
          -3
        ]
      }
    },
    {
      "key": "7.NS.A.2d",
      "universeId": "u.math.ccss.7-ns-a-2d",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "place_value",
      "spec": {
        "focus": "repeating_decimal",
        "value": 2,
        "other": 3
      }
    },
    {
      "key": "7.NS.A.3",
      "universeId": "u.math.ccss.7-ns-a-3",
      "grade": "7",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "signed_add",
        "min": -10,
        "max": 10,
        "step": 1,
        "start": -6,
        "jumps": [
          9
        ]
      }
    },
    {
      "key": "8.EE.A.1",
      "universeId": "u.math.ccss.8-ee-a-1",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "expression",
      "spec": {
        "focus": "exponent_rules",
        "a": 2,
        "b": 3,
        "c": 4
      }
    },
    {
      "key": "8.EE.A.2",
      "universeId": "u.math.ccss.8-ee-a-2",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "area_model",
      "spec": {
        "view": "square_root",
        "rows": 7,
        "columns": 7
      }
    },
    {
      "key": "8.EE.A.3",
      "universeId": "u.math.ccss.8-ee-a-3",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "place_value",
      "spec": {
        "focus": "sci_notation",
        "value": 3200000,
        "other": 6
      }
    },
    {
      "key": "8.EE.A.4",
      "universeId": "u.math.ccss.8-ee-a-4",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "place_value",
      "spec": {
        "focus": "sci_notation",
        "value": 3200000,
        "other": 6
      }
    },
    {
      "key": "8.EE.B.5",
      "universeId": "u.math.ccss.8-ee-b-5",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "ratio_table",
      "spec": {
        "focus": "proportional_graph",
        "a": 2,
        "b": 1
      }
    },
    {
      "key": "8.EE.B.6",
      "universeId": "u.math.ccss.8-ee-b-6",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "linear_function",
      "spec": {
        "points": [
          [
            0,
            1
          ],
          [
            2,
            5
          ]
        ]
      }
    },
    {
      "key": "8.EE.C.7",
      "universeId": "u.math.ccss.8-ee-c-7",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 3,
        "rightUnits": 15,
        "xCount": 3
      }
    },
    {
      "key": "8.EE.C.7a",
      "universeId": "u.math.ccss.8-ee-c-7a",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 3,
        "rightUnits": 15,
        "xCount": 3
      }
    },
    {
      "key": "8.EE.C.7b",
      "universeId": "u.math.ccss.8-ee-c-7b",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "balance",
      "spec": {
        "leftUnits": 3,
        "rightUnits": 15,
        "xCount": 3
      }
    },
    {
      "key": "8.EE.C.8",
      "universeId": "u.math.ccss.8-ee-c-8",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "system",
        "a": 1,
        "h": 0,
        "k": 1,
        "b": -1,
        "other": 5
      }
    },
    {
      "key": "8.EE.C.8a",
      "universeId": "u.math.ccss.8-ee-c-8a",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "system",
        "a": 1,
        "h": 0,
        "k": 1,
        "b": -1,
        "other": 5
      }
    },
    {
      "key": "8.EE.C.8b",
      "universeId": "u.math.ccss.8-ee-c-8b",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "system",
        "a": 1,
        "h": 0,
        "k": 1,
        "b": -1,
        "other": 5
      }
    },
    {
      "key": "8.EE.C.8c",
      "universeId": "u.math.ccss.8-ee-c-8c",
      "grade": "8",
      "subDomain": "expressions-equations",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "system",
        "a": 1,
        "h": 0,
        "k": 1,
        "b": -1,
        "other": 5
      }
    },
    {
      "key": "8.F.A.1",
      "universeId": "u.math.ccss.8-f-a-1",
      "grade": "8",
      "subDomain": "functions-8",
      "kind": "pattern",
      "spec": {
        "view": "machine",
        "start": 1,
        "step": 3,
        "rule": "multiply"
      }
    },
    {
      "key": "8.F.A.2",
      "universeId": "u.math.ccss.8-f-a-2",
      "grade": "8",
      "subDomain": "functions-8",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "compare",
        "a": 2,
        "h": 0,
        "k": 1,
        "b": 3
      }
    },
    {
      "key": "8.F.A.3",
      "universeId": "u.math.ccss.8-f-a-3",
      "grade": "8",
      "subDomain": "functions-8",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "linear_vs_nonlinear",
        "a": 1,
        "h": 0,
        "k": 0
      }
    },
    {
      "key": "8.F.B.4",
      "universeId": "u.math.ccss.8-f-b-4",
      "grade": "8",
      "subDomain": "functions-8",
      "kind": "linear_function",
      "spec": {
        "points": [
          [
            0,
            2
          ],
          [
            3,
            5
          ]
        ]
      }
    },
    {
      "key": "8.F.B.5",
      "universeId": "u.math.ccss.8-f-b-5",
      "grade": "8",
      "subDomain": "functions-8",
      "kind": "function_family",
      "spec": {
        "family": "piecewise",
        "focus": "key_features",
        "pieces": [
          [
            0,
            0,
            2,
            2
          ],
          [
            2,
            2,
            5,
            2
          ],
          [
            5,
            2,
            7,
            0
          ]
        ]
      }
    },
    {
      "key": "8.G.A.1",
      "universeId": "u.math.ccss.8-g-a-1",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "reflect",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "axis": "y"
      }
    },
    {
      "key": "8.G.A.1a",
      "universeId": "u.math.ccss.8-g-a-1a",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "reflect",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "axis": "y"
      }
    },
    {
      "key": "8.G.A.1b",
      "universeId": "u.math.ccss.8-g-a-1b",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "reflect",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "axis": "y"
      }
    },
    {
      "key": "8.G.A.1c",
      "universeId": "u.math.ccss.8-g-a-1c",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "reflect",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "axis": "y"
      }
    },
    {
      "key": "8.G.A.2",
      "universeId": "u.math.ccss.8-g-a-2",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "reflect",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "axis": "y"
      }
    },
    {
      "key": "8.G.A.3",
      "universeId": "u.math.ccss.8-g-a-3",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "8.G.A.4",
      "universeId": "u.math.ccss.8-g-a-4",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "8.G.A.5",
      "universeId": "u.math.ccss.8-g-a-5",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "proof_steps",
      "spec": {
        "theorem": "triangle_sum"
      }
    },
    {
      "key": "8.G.B.6",
      "universeId": "u.math.ccss.8-g-b-6",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "proof_steps",
      "spec": {
        "theorem": "pythagorean_area"
      }
    },
    {
      "key": "8.G.B.7",
      "universeId": "u.math.ccss.8-g-b-7",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "right_triangle",
      "spec": {
        "a": 6,
        "b": 8,
        "focus": "pythagorean"
      }
    },
    {
      "key": "8.G.B.8",
      "universeId": "u.math.ccss.8-g-b-8",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "distance"
      }
    },
    {
      "key": "8.G.C.9",
      "universeId": "u.math.ccss.8-g-c-9",
      "grade": "8",
      "subDomain": "geometry-6-8",
      "kind": "solid_figure",
      "spec": {
        "shape": "cylinder",
        "dims": [
          2,
          5
        ],
        "focus": "volume"
      }
    },
    {
      "key": "8.SP.A.1",
      "universeId": "u.math.ccss.8-sp-a-1",
      "grade": "8",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          4,
          4,
          6,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "8.SP.A.2",
      "universeId": "u.math.ccss.8-sp-a-2",
      "grade": "8",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          4,
          4,
          6,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "8.SP.A.3",
      "universeId": "u.math.ccss.8-sp-a-3",
      "grade": "8",
      "subDomain": "statistics-probability-6-8",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          4,
          4,
          6,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "8.SP.A.4",
      "universeId": "u.math.ccss.8-sp-a-4",
      "grade": "8",
      "subDomain": "statistics-probability-6-8",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 50,
        "favourable": 15,
        "second": 20
      }
    },
    {
      "key": "8.NS.A.1",
      "universeId": "u.math.ccss.8-ns-a-1",
      "grade": "8",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "irrational",
        "min": 1,
        "max": 2,
        "step": 0.1,
        "start": 1.4,
        "jumps": [],
        "irrational": "sqrt2"
      }
    },
    {
      "key": "8.NS.A.2",
      "universeId": "u.math.ccss.8-ns-a-2",
      "grade": "8",
      "subDomain": "the-number-system",
      "kind": "open_line",
      "spec": {
        "focus": "irrational",
        "min": 1,
        "max": 2,
        "step": 0.1,
        "start": 1.4,
        "jumps": [],
        "irrational": "sqrt2"
      }
    },
    {
      "key": "HSA-APR.A.1",
      "universeId": "u.math.ccss-m.hsa-apr-a-1",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "polynomial_multiply",
        "a": 1,
        "b": 2,
        "c": 3
      }
    },
    {
      "key": "HSA-APR.B.2",
      "universeId": "u.math.ccss-m.hsa-apr-b-2",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "remainder",
        "a": 1,
        "b": -3,
        "c": 2
      }
    },
    {
      "key": "HSA-APR.B.3",
      "universeId": "u.math.ccss-m.hsa-apr-b-3",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "cubic",
        "focus": "zeros",
        "a": 1,
        "h": 0,
        "k": 0
      }
    },
    {
      "key": "HSA-APR.C.4",
      "universeId": "u.math.ccss-m.hsa-apr-c-4",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "polynomial_identity"
      }
    },
    {
      "key": "HSA-APR.C.5",
      "universeId": "u.math.ccss-m.hsa-apr-c-5",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "binomial",
        "a": 1,
        "b": 1,
        "c": 3
      }
    },
    {
      "key": "HSA-APR.D.6",
      "universeId": "u.math.ccss-m.hsa-apr-d-6",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "rational_divide",
        "a": 1,
        "b": 5,
        "c": 2
      }
    },
    {
      "key": "HSA-APR.D.7",
      "universeId": "u.math.ccss-m.hsa-apr-d-7",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "rational_divide",
        "a": 1,
        "b": 5,
        "c": 2
      }
    },
    {
      "key": "HSA-CED.A.1",
      "universeId": "u.math.ccss-m.hsa-ced-a-1",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "open_line",
      "spec": {
        "focus": "inequality",
        "min": -2,
        "max": 12,
        "step": 1,
        "start": 5,
        "jumps": [],
        "direction": "greater",
        "closed": true
      }
    },
    {
      "key": "HSA-CED.A.2",
      "universeId": "u.math.ccss-m.hsa-ced-a-2",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "linear_function",
      "spec": {
        "points": [
          [
            0,
            -1
          ],
          [
            2,
            3
          ]
        ]
      }
    },
    {
      "key": "HSA-CED.A.3",
      "universeId": "u.math.ccss-m.hsa-ced-a-3",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "open_line",
      "spec": {
        "focus": "inequality",
        "min": -2,
        "max": 12,
        "step": 1,
        "start": 5,
        "jumps": [],
        "direction": "greater",
        "closed": true
      }
    },
    {
      "key": "HSA-CED.A.4",
      "universeId": "u.math.ccss-m.hsa-ced-a-4",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "balance",
      "spec": {
        "leftUnits": 2,
        "rightUnits": 14,
        "xCount": 3
      }
    },
    {
      "key": "HSA-REI.A.1",
      "universeId": "u.math.ccss-m.hsa-rei-a-1",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "linear_equation_steps"
      }
    },
    {
      "key": "HSA-REI.A.2",
      "universeId": "u.math.ccss-m.hsa-rei-a-2",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "sqrt",
        "focus": "intersection",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSA-REI.B.3",
      "universeId": "u.math.ccss-m.hsa-rei-b-3",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "balance",
      "spec": {
        "leftUnits": 5,
        "rightUnits": 17,
        "xCount": 2
      }
    },
    {
      "key": "HSA-REI.B.4",
      "universeId": "u.math.ccss-m.hsa-rei-b-4",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "zeros",
        "a": 1,
        "h": 1,
        "k": -4
      }
    },
    {
      "key": "HSA-REI.B.4a",
      "universeId": "u.math.ccss-m.hsa-rei-b-4a",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "zeros",
        "a": 1,
        "h": 1,
        "k": -4
      }
    },
    {
      "key": "HSA-REI.B.4b",
      "universeId": "u.math.ccss-m.hsa-rei-b-4b",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "zeros",
        "a": 1,
        "h": 1,
        "k": -4
      }
    },
    {
      "key": "HSA-REI.C.5",
      "universeId": "u.math.ccss-m.hsa-rei-c-5",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "system",
        "a": 2,
        "h": 0,
        "k": -1,
        "b": -1,
        "other": 5
      }
    },
    {
      "key": "HSA-REI.C.6",
      "universeId": "u.math.ccss-m.hsa-rei-c-6",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "system",
        "a": 2,
        "h": 0,
        "k": -1,
        "b": -1,
        "other": 5
      }
    },
    {
      "key": "HSA-REI.C.7",
      "universeId": "u.math.ccss-m.hsa-rei-c-7",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "intersection",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSA-REI.C.8",
      "universeId": "u.math.ccss-m.hsa-rei-c-8",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "system",
        "a": [
          [
            2,
            1
          ],
          [
            1,
            -1
          ]
        ],
        "b": [
          [
            5
          ],
          [
            1
          ]
        ]
      }
    },
    {
      "key": "HSA-REI.C.9",
      "universeId": "u.math.ccss-m.hsa-rei-c-9",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "system",
        "a": [
          [
            2,
            1
          ],
          [
            1,
            -1
          ]
        ],
        "b": [
          [
            5
          ],
          [
            1
          ]
        ]
      }
    },
    {
      "key": "HSA-REI.D.10",
      "universeId": "u.math.ccss-m.hsa-rei-d-10",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "linear_function",
      "spec": {
        "points": [
          [
            -2,
            -3
          ],
          [
            2,
            5
          ]
        ]
      }
    },
    {
      "key": "HSA-REI.D.11",
      "universeId": "u.math.ccss-m.hsa-rei-d-11",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "intersection",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSA-REI.D.12",
      "universeId": "u.math.ccss-m.hsa-rei-d-12",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "inequality_region",
        "a": 1,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSA-SSE.A.1",
      "universeId": "u.math.ccss-m.hsa-sse-a-1",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "structure",
        "a": 2,
        "b": 3,
        "c": 5
      }
    },
    {
      "key": "HSA-SSE.A.1a",
      "universeId": "u.math.ccss-m.hsa-sse-a-1a",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "structure",
        "a": 2,
        "b": 3,
        "c": 5
      }
    },
    {
      "key": "HSA-SSE.A.1b",
      "universeId": "u.math.ccss-m.hsa-sse-a-1b",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "structure",
        "a": 2,
        "b": 3,
        "c": 5
      }
    },
    {
      "key": "HSA-SSE.A.2",
      "universeId": "u.math.ccss-m.hsa-sse-a-2",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "difference_squares",
        "a": 1,
        "b": 3
      }
    },
    {
      "key": "HSA-SSE.B.3",
      "universeId": "u.math.ccss-m.hsa-sse-b-3",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "factor",
        "a": 1,
        "b": 5,
        "c": 6
      }
    },
    {
      "key": "HSA-SSE.B.3a",
      "universeId": "u.math.ccss-m.hsa-sse-b-3a",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "factor",
        "a": 1,
        "b": 5,
        "c": 6
      }
    },
    {
      "key": "HSA-SSE.B.3b",
      "universeId": "u.math.ccss-m.hsa-sse-b-3b",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "complete_square",
        "a": 1,
        "b": 6,
        "c": 5
      }
    },
    {
      "key": "HSA-SSE.B.3c",
      "universeId": "u.math.ccss-m.hsa-sse-b-3c",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "expression",
      "spec": {
        "focus": "exponent_rules",
        "a": 2,
        "b": 3,
        "c": 2
      }
    },
    {
      "key": "HSA-SSE.B.4",
      "universeId": "u.math.ccss-m.hsa-sse-b-4",
      "grade": "9",
      "subDomain": "algebra-hs",
      "kind": "pattern",
      "spec": {
        "view": "sequence",
        "start": 3,
        "step": 2,
        "rule": "multiply"
      }
    },
    {
      "key": "HSF-BF.A.1",
      "universeId": "u.math.ccss-m.hsf-bf-a-1",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "machine",
        "start": 1,
        "step": 4,
        "rule": "add"
      }
    },
    {
      "key": "HSF-BF.A.1a",
      "universeId": "u.math.ccss-m.hsf-bf-a-1a",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "machine",
        "start": 1,
        "step": 4,
        "rule": "add"
      }
    },
    {
      "key": "HSF-BF.A.1b",
      "universeId": "u.math.ccss-m.hsf-bf-a-1b",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "combine",
        "a": 1,
        "h": 0,
        "k": 2,
        "b": 2
      }
    },
    {
      "key": "HSF-BF.A.1c",
      "universeId": "u.math.ccss-m.hsf-bf-a-1c",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "compose",
        "f": {
          "rule": "add",
          "by": 3
        },
        "g": {
          "rule": "multiply",
          "by": 2
        },
        "x": 2
      }
    },
    {
      "key": "HSF-BF.A.2",
      "universeId": "u.math.ccss-m.hsf-bf-a-2",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "sequence",
        "start": 5,
        "step": 4,
        "rule": "add"
      }
    },
    {
      "key": "HSF-BF.B.3",
      "universeId": "u.math.ccss-m.hsf-bf-b-3",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "shift",
        "a": 1,
        "h": 2,
        "k": 1
      }
    },
    {
      "key": "HSF-BF.B.4",
      "universeId": "u.math.ccss-m.hsf-bf-b-4",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "inverse",
        "a": 2,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSF-BF.B.4a",
      "universeId": "u.math.ccss-m.hsf-bf-b-4a",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "inverse",
        "a": 2,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSF-BF.B.4b",
      "universeId": "u.math.ccss-m.hsf-bf-b-4b",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "inverse",
        "a": 2,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSF-BF.B.4c",
      "universeId": "u.math.ccss-m.hsf-bf-b-4c",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "inverse",
        "a": 2,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSF-BF.B.4d",
      "universeId": "u.math.ccss-m.hsf-bf-b-4d",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "inverse",
        "a": 2,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSF-BF.B.5",
      "universeId": "u.math.ccss-m.hsf-bf-b-5",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "logarithmic",
        "focus": "inverse",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-IF.A.1",
      "universeId": "u.math.ccss-m.hsf-if-a-1",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "machine",
        "start": 2,
        "step": 5,
        "rule": "add"
      }
    },
    {
      "key": "HSF-IF.A.2",
      "universeId": "u.math.ccss-m.hsf-if-a-2",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "machine",
        "start": 2,
        "step": 5,
        "rule": "add"
      }
    },
    {
      "key": "HSF-IF.A.3",
      "universeId": "u.math.ccss-m.hsf-if-a-3",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "pattern",
      "spec": {
        "view": "sequence",
        "start": 2,
        "step": 3,
        "rule": "add"
      }
    },
    {
      "key": "HSF-IF.B.4",
      "universeId": "u.math.ccss-m.hsf-if-b-4",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "key_features",
        "a": -1,
        "h": 2,
        "k": 4
      }
    },
    {
      "key": "HSF-IF.B.5",
      "universeId": "u.math.ccss-m.hsf-if-b-5",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "key_features",
        "a": -1,
        "h": 2,
        "k": 4
      }
    },
    {
      "key": "HSF-IF.B.6",
      "universeId": "u.math.ccss-m.hsf-if-b-6",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "rate_of_change",
      "spec": {
        "view": "secant",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 1,
        "h": 2
      }
    },
    {
      "key": "HSF-IF.C.7",
      "universeId": "u.math.ccss-m.hsf-if-c-7",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "key_features",
        "a": 1,
        "h": -1,
        "k": -4
      }
    },
    {
      "key": "HSF-IF.C.7a",
      "universeId": "u.math.ccss-m.hsf-if-c-7a",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "key_features",
        "a": 1,
        "h": -1,
        "k": -4
      }
    },
    {
      "key": "HSF-IF.C.7b",
      "universeId": "u.math.ccss-m.hsf-if-c-7b",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "absolute",
        "focus": "key_features",
        "a": 1,
        "h": 1,
        "k": -2
      }
    },
    {
      "key": "HSF-IF.C.7c",
      "universeId": "u.math.ccss-m.hsf-if-c-7c",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "cubic",
        "focus": "zeros",
        "a": 1,
        "h": 0,
        "k": 0
      }
    },
    {
      "key": "HSF-IF.C.7d",
      "universeId": "u.math.ccss-m.hsf-if-c-7d",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "rational",
        "focus": "asymptote",
        "a": 1,
        "h": 1,
        "k": 0
      }
    },
    {
      "key": "HSF-IF.C.7e",
      "universeId": "u.math.ccss-m.hsf-if-c-7e",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "key_features",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-IF.C.8",
      "universeId": "u.math.ccss-m.hsf-if-c-8",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "compare",
        "a": 1,
        "h": 0,
        "k": -1,
        "b": 2
      }
    },
    {
      "key": "HSF-IF.C.8a",
      "universeId": "u.math.ccss-m.hsf-if-c-8a",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "key_features",
        "a": 1,
        "h": -1,
        "k": -4
      }
    },
    {
      "key": "HSF-IF.C.8b",
      "universeId": "u.math.ccss-m.hsf-if-c-8b",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 1.5
      }
    },
    {
      "key": "HSF-IF.C.9",
      "universeId": "u.math.ccss-m.hsf-if-c-9",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "compare",
        "a": 1,
        "h": 0,
        "k": -1,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.1",
      "universeId": "u.math.ccss-m.hsf-le-a-1",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.1a",
      "universeId": "u.math.ccss-m.hsf-le-a-1a",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.1b",
      "universeId": "u.math.ccss-m.hsf-le-a-1b",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.1c",
      "universeId": "u.math.ccss-m.hsf-le-a-1c",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.2",
      "universeId": "u.math.ccss-m.hsf-le-a-2",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.3",
      "universeId": "u.math.ccss-m.hsf-le-a-3",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.A.4",
      "universeId": "u.math.ccss-m.hsf-le-a-4",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "logarithmic",
        "focus": "inverse",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-LE.B.5",
      "universeId": "u.math.ccss-m.hsf-le-b-5",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "exponential",
        "focus": "growth",
        "a": 1,
        "h": 0,
        "k": 0,
        "b": 2
      }
    },
    {
      "key": "HSF-TF.A.1",
      "universeId": "u.math.ccss-m.hsf-tf-a-1",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "unit_circle",
      "spec": {
        "degrees": 60,
        "focus": "radian"
      }
    },
    {
      "key": "HSF-TF.A.2",
      "universeId": "u.math.ccss-m.hsf-tf-a-2",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "unit_circle",
      "spec": {
        "degrees": 30,
        "focus": "coordinates"
      }
    },
    {
      "key": "HSF-TF.A.3",
      "universeId": "u.math.ccss-m.hsf-tf-a-3",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "unit_circle",
      "spec": {
        "degrees": 30,
        "focus": "coordinates"
      }
    },
    {
      "key": "HSF-TF.A.4",
      "universeId": "u.math.ccss-m.hsf-tf-a-4",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "unit_circle",
      "spec": {
        "degrees": 150,
        "focus": "symmetry"
      }
    },
    {
      "key": "HSF-TF.B.5",
      "universeId": "u.math.ccss-m.hsf-tf-b-5",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "sine",
        "focus": "stretch",
        "a": 2,
        "h": 0,
        "k": 0,
        "b": 1
      }
    },
    {
      "key": "HSF-TF.B.6",
      "universeId": "u.math.ccss-m.hsf-tf-b-6",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "sine",
        "focus": "stretch",
        "a": 2,
        "h": 0,
        "k": 0,
        "b": 1
      }
    },
    {
      "key": "HSF-TF.B.7",
      "universeId": "u.math.ccss-m.hsf-tf-b-7",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "function_family",
      "spec": {
        "family": "sine",
        "focus": "stretch",
        "a": 2,
        "h": 0,
        "k": 0,
        "b": 1
      }
    },
    {
      "key": "HSF-TF.C.8",
      "universeId": "u.math.ccss-m.hsf-tf-c-8",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "unit_circle",
      "spec": {
        "degrees": 45,
        "focus": "identity"
      }
    },
    {
      "key": "HSF-TF.C.9",
      "universeId": "u.math.ccss-m.hsf-tf-c-9",
      "grade": "9",
      "subDomain": "functions-hs",
      "kind": "unit_circle",
      "spec": {
        "degrees": 75,
        "focus": "sum_angles"
      }
    },
    {
      "key": "HSG-C.A.1",
      "universeId": "u.math.ccss-m.hsg-c-a-1",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 2,
        "other": 3,
        "focus": "similar"
      }
    },
    {
      "key": "HSG-C.A.2",
      "universeId": "u.math.ccss-m.hsg-c-a-2",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 3,
        "focus": "inscribed",
        "degrees": 80
      }
    },
    {
      "key": "HSG-C.A.3",
      "universeId": "u.math.ccss-m.hsg-c-a-3",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 3,
        "focus": "inscribed",
        "degrees": 80
      }
    },
    {
      "key": "HSG-C.A.4",
      "universeId": "u.math.ccss-m.hsg-c-a-4",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 3,
        "focus": "tangent"
      }
    },
    {
      "key": "HSG-C.B.5",
      "universeId": "u.math.ccss-m.hsg-c-b-5",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 4,
        "focus": "sector",
        "degrees": 90
      }
    },
    {
      "key": "HSG-CO.A.1",
      "universeId": "u.math.ccss-m.hsg-co-a-1",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "shape_attributes",
      "spec": {
        "focus": "definitions",
        "shape": "circle"
      }
    },
    {
      "key": "HSG-CO.A.2",
      "universeId": "u.math.ccss-m.hsg-co-a-2",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "rotate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "turns": 1
      }
    },
    {
      "key": "HSG-CO.A.3",
      "universeId": "u.math.ccss-m.hsg-co-a-3",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "shape_attributes",
      "spec": {
        "focus": "symmetry",
        "shape": "hexagon"
      }
    },
    {
      "key": "HSG-CO.A.4",
      "universeId": "u.math.ccss-m.hsg-co-a-4",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "rotate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "turns": 1
      }
    },
    {
      "key": "HSG-CO.A.5",
      "universeId": "u.math.ccss-m.hsg-co-a-5",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "rotate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "turns": 1
      }
    },
    {
      "key": "HSG-CO.B.6",
      "universeId": "u.math.ccss-m.hsg-co-b-6",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "congruence",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "dx": 3,
        "dy": -2
      }
    },
    {
      "key": "HSG-CO.B.7",
      "universeId": "u.math.ccss-m.hsg-co-b-7",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "congruence",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "dx": 3,
        "dy": -2
      }
    },
    {
      "key": "HSG-CO.B.8",
      "universeId": "u.math.ccss-m.hsg-co-b-8",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "congruence",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            3
          ]
        ],
        "dx": 3,
        "dy": -2
      }
    },
    {
      "key": "HSG-CO.C.10",
      "universeId": "u.math.ccss-m.hsg-co-c-10",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "isosceles_base"
      }
    },
    {
      "key": "HSG-CO.C.11",
      "universeId": "u.math.ccss-m.hsg-co-c-11",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "parallelogram_diagonals"
      }
    },
    {
      "key": "HSG-CO.C.9",
      "universeId": "u.math.ccss-m.hsg-co-c-9",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "vertical_angles"
      }
    },
    {
      "key": "HSG-CO.D.12",
      "universeId": "u.math.ccss-m.hsg-co-d-12",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "construct_perpendicular_bisector"
      }
    },
    {
      "key": "HSG-CO.D.13",
      "universeId": "u.math.ccss-m.hsg-co-d-13",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "proof_steps",
      "spec": {
        "theorem": "construct_perpendicular_bisector"
      }
    },
    {
      "key": "HSG-GMD.A.1",
      "universeId": "u.math.ccss-m.hsg-gmd-a-1",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 3,
        "focus": "area"
      }
    },
    {
      "key": "HSG-GMD.A.2",
      "universeId": "u.math.ccss-m.hsg-gmd-a-2",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "solid_figure",
      "spec": {
        "shape": "cone",
        "dims": [
          3,
          4
        ],
        "focus": "volume"
      }
    },
    {
      "key": "HSG-GMD.A.3",
      "universeId": "u.math.ccss-m.hsg-gmd-a-3",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "solid_figure",
      "spec": {
        "shape": "cone",
        "dims": [
          3,
          4
        ],
        "focus": "volume"
      }
    },
    {
      "key": "HSG-GMD.B.4",
      "universeId": "u.math.ccss-m.hsg-gmd-b-4",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "solid_figure",
      "spec": {
        "shape": "cylinder",
        "dims": [
          2,
          4
        ],
        "focus": "rotation"
      }
    },
    {
      "key": "HSG-GPE.A.1",
      "universeId": "u.math.ccss-m.hsg-gpe-a-1",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "circle_measure",
      "spec": {
        "radius": 5,
        "focus": "equation"
      }
    },
    {
      "key": "HSG-GPE.A.2",
      "universeId": "u.math.ccss-m.hsg-gpe-a-2",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "focus_directrix",
        "a": 0.25,
        "h": 0,
        "k": 0
      }
    },
    {
      "key": "HSG-GPE.A.3",
      "universeId": "u.math.ccss-m.hsg-gpe-a-3",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "focus_directrix",
        "a": 0.25,
        "h": 0,
        "k": 0
      }
    },
    {
      "key": "HSG-GPE.B.4",
      "universeId": "u.math.ccss-m.hsg-gpe-b-4",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "distance"
      }
    },
    {
      "key": "HSG-GPE.B.5",
      "universeId": "u.math.ccss-m.hsg-gpe-b-5",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "function_family",
      "spec": {
        "family": "linear",
        "focus": "perpendicular",
        "a": 2,
        "h": 0,
        "k": 1
      }
    },
    {
      "key": "HSG-GPE.B.6",
      "universeId": "u.math.ccss-m.hsg-gpe-b-6",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "coordinate",
      "spec": {
        "point": [
          4,
          2
        ],
        "givenPoints": [
          [
            1,
            1
          ],
          [
            7,
            3
          ]
        ],
        "focus": "partition"
      }
    },
    {
      "key": "HSG-GPE.B.7",
      "universeId": "u.math.ccss-m.hsg-gpe-b-7",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "distance"
      }
    },
    {
      "key": "HSG-MG.A.1",
      "universeId": "u.math.ccss-m.hsg-mg-a-1",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "solid_figure",
      "spec": {
        "shape": "cylinder",
        "dims": [
          3,
          10
        ],
        "focus": "volume"
      }
    },
    {
      "key": "HSG-MG.A.2",
      "universeId": "u.math.ccss-m.hsg-mg-a-2",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "ratio_table",
      "spec": {
        "focus": "density",
        "a": 300,
        "b": 50
      }
    },
    {
      "key": "HSG-MG.A.3",
      "universeId": "u.math.ccss-m.hsg-mg-a-3",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "solid_figure",
      "spec": {
        "shape": "cylinder",
        "dims": [
          3,
          10
        ],
        "focus": "volume"
      }
    },
    {
      "key": "HSG-SRT.A.1",
      "universeId": "u.math.ccss-m.hsg-srt-a-1",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "HSG-SRT.A.1a",
      "universeId": "u.math.ccss-m.hsg-srt-a-1a",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "HSG-SRT.A.1b",
      "universeId": "u.math.ccss-m.hsg-srt-a-1b",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "HSG-SRT.A.2",
      "universeId": "u.math.ccss-m.hsg-srt-a-2",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "HSG-SRT.A.3",
      "universeId": "u.math.ccss-m.hsg-srt-a-3",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "transformation",
      "spec": {
        "op": "dilate",
        "vertices": [
          [
            1,
            1
          ],
          [
            3,
            1
          ],
          [
            1,
            2
          ]
        ],
        "scale": 2
      }
    },
    {
      "key": "HSG-SRT.B.4",
      "universeId": "u.math.ccss-m.hsg-srt-b-4",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "similar"
      }
    },
    {
      "key": "HSG-SRT.B.5",
      "universeId": "u.math.ccss-m.hsg-srt-b-5",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "similar"
      }
    },
    {
      "key": "HSG-SRT.C.6",
      "universeId": "u.math.ccss-m.hsg-srt-c-6",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "trig_ratio"
      }
    },
    {
      "key": "HSG-SRT.C.7",
      "universeId": "u.math.ccss-m.hsg-srt-c-7",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 5,
        "b": 12,
        "focus": "cofunction"
      }
    },
    {
      "key": "HSG-SRT.C.8",
      "universeId": "u.math.ccss-m.hsg-srt-c-8",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 3,
        "b": 4,
        "focus": "trig_ratio"
      }
    },
    {
      "key": "HSG-SRT.D.10",
      "universeId": "u.math.ccss-m.hsg-srt-d-10",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 7,
        "b": 9,
        "focus": "law_of_cosines"
      }
    },
    {
      "key": "HSG-SRT.D.11",
      "universeId": "u.math.ccss-m.hsg-srt-d-11",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 7,
        "b": 9,
        "focus": "law_of_cosines"
      }
    },
    {
      "key": "HSG-SRT.D.9",
      "universeId": "u.math.ccss-m.hsg-srt-d-9",
      "grade": "9",
      "subDomain": "geometry-hs",
      "kind": "right_triangle",
      "spec": {
        "a": 6,
        "b": 8,
        "focus": "area_sine"
      }
    },
    {
      "key": "HSN-CN.A.1",
      "universeId": "u.math.ccss-m.hsn-cn-a-1",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "complex",
        "a": [
          2,
          3
        ],
        "b": [
          1,
          -1
        ],
        "op": "add"
      }
    },
    {
      "key": "HSN-CN.A.2",
      "universeId": "u.math.ccss-m.hsn-cn-a-2",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "complex",
        "a": [
          2,
          3
        ],
        "b": [
          1,
          -1
        ],
        "op": "add"
      }
    },
    {
      "key": "HSN-CN.A.3",
      "universeId": "u.math.ccss-m.hsn-cn-a-3",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "complex",
        "a": [
          3,
          4
        ],
        "op": "conjugate"
      }
    },
    {
      "key": "HSN-CN.B.4",
      "universeId": "u.math.ccss-m.hsn-cn-b-4",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "complex",
        "a": [
          1,
          2
        ],
        "op": "multiply_i"
      }
    },
    {
      "key": "HSN-CN.B.5",
      "universeId": "u.math.ccss-m.hsn-cn-b-5",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "complex",
        "a": [
          1,
          2
        ],
        "op": "multiply_i"
      }
    },
    {
      "key": "HSN-CN.B.6",
      "universeId": "u.math.ccss-m.hsn-cn-b-6",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "complex",
        "a": [
          3,
          4
        ],
        "op": "conjugate"
      }
    },
    {
      "key": "HSN-CN.C.7",
      "universeId": "u.math.ccss-m.hsn-cn-c-7",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "complex_roots",
        "a": 1,
        "h": 0,
        "k": 4
      }
    },
    {
      "key": "HSN-CN.C.8",
      "universeId": "u.math.ccss-m.hsn-cn-c-8",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "complex_roots",
        "a": 1,
        "h": 0,
        "k": 4
      }
    },
    {
      "key": "HSN-CN.C.9",
      "universeId": "u.math.ccss-m.hsn-cn-c-9",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "function_family",
      "spec": {
        "family": "quadratic",
        "focus": "complex_roots",
        "a": 1,
        "h": 0,
        "k": 4
      }
    },
    {
      "key": "HSN-Q.A.1",
      "universeId": "u.math.ccss-m.hsn-q-a-1",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 60,
        "unit": "h→min"
      }
    },
    {
      "key": "HSN-Q.A.2",
      "universeId": "u.math.ccss-m.hsn-q-a-2",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 60,
        "unit": "h→min"
      }
    },
    {
      "key": "HSN-Q.A.3",
      "universeId": "u.math.ccss-m.hsn-q-a-3",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "ratio_table",
      "spec": {
        "focus": "convert",
        "a": 1,
        "b": 60,
        "unit": "h→min"
      }
    },
    {
      "key": "HSN-RN.A.1",
      "universeId": "u.math.ccss-m.hsn-rn-a-1",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "expression",
      "spec": {
        "focus": "rational_exponent",
        "a": 8,
        "b": 1,
        "c": 3
      }
    },
    {
      "key": "HSN-RN.A.2",
      "universeId": "u.math.ccss-m.hsn-rn-a-2",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "expression",
      "spec": {
        "focus": "rational_exponent",
        "a": 8,
        "b": 1,
        "c": 3
      }
    },
    {
      "key": "HSN-RN.B.3",
      "universeId": "u.math.ccss-m.hsn-rn-b-3",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "open_line",
      "spec": {
        "focus": "irrational",
        "min": 1,
        "max": 4,
        "step": 0.5,
        "start": 1.5,
        "jumps": [],
        "irrational": "sqrt2_plus"
      }
    },
    {
      "key": "HSN-VM.A.1",
      "universeId": "u.math.ccss-m.hsn-vm-a-1",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          4,
          3
        ],
        "op": "magnitude"
      }
    },
    {
      "key": "HSN-VM.A.2",
      "universeId": "u.math.ccss-m.hsn-vm-a-2",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          4,
          3
        ],
        "op": "magnitude"
      }
    },
    {
      "key": "HSN-VM.A.3",
      "universeId": "u.math.ccss-m.hsn-vm-a-3",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          4,
          3
        ],
        "op": "magnitude"
      }
    },
    {
      "key": "HSN-VM.B.4",
      "universeId": "u.math.ccss-m.hsn-vm-b-4",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          3,
          1
        ],
        "b": [
          1,
          2
        ],
        "op": "add"
      }
    },
    {
      "key": "HSN-VM.B.4a",
      "universeId": "u.math.ccss-m.hsn-vm-b-4a",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          3,
          1
        ],
        "b": [
          1,
          2
        ],
        "op": "add"
      }
    },
    {
      "key": "HSN-VM.B.4b",
      "universeId": "u.math.ccss-m.hsn-vm-b-4b",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          3,
          1
        ],
        "b": [
          1,
          2
        ],
        "op": "add"
      }
    },
    {
      "key": "HSN-VM.B.4c",
      "universeId": "u.math.ccss-m.hsn-vm-b-4c",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          4,
          1
        ],
        "b": [
          1,
          3
        ],
        "op": "subtract"
      }
    },
    {
      "key": "HSN-VM.B.5",
      "universeId": "u.math.ccss-m.hsn-vm-b-5",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          2,
          1
        ],
        "op": "scale",
        "scalar": 3
      }
    },
    {
      "key": "HSN-VM.B.5a",
      "universeId": "u.math.ccss-m.hsn-vm-b-5a",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          2,
          1
        ],
        "op": "scale",
        "scalar": 3
      }
    },
    {
      "key": "HSN-VM.B.5b",
      "universeId": "u.math.ccss-m.hsn-vm-b-5b",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "vector_plane",
      "spec": {
        "view": "vector",
        "a": [
          2,
          1
        ],
        "op": "scale",
        "scalar": 3
      }
    },
    {
      "key": "HSN-VM.C.10",
      "universeId": "u.math.ccss-m.hsn-vm-c-10",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "determinant",
        "a": [
          [
            2,
            1
          ],
          [
            1,
            3
          ]
        ]
      }
    },
    {
      "key": "HSN-VM.C.11",
      "universeId": "u.math.ccss-m.hsn-vm-c-11",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "transform",
        "a": [
          [
            0,
            -1
          ],
          [
            1,
            0
          ]
        ],
        "b": [
          [
            2
          ],
          [
            1
          ]
        ]
      }
    },
    {
      "key": "HSN-VM.C.12",
      "universeId": "u.math.ccss-m.hsn-vm-c-12",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "determinant",
        "a": [
          [
            2,
            1
          ],
          [
            1,
            3
          ]
        ]
      }
    },
    {
      "key": "HSN-VM.C.6",
      "universeId": "u.math.ccss-m.hsn-vm-c-6",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "table",
        "a": [
          [
            3,
            1
          ],
          [
            2,
            4
          ]
        ]
      }
    },
    {
      "key": "HSN-VM.C.7",
      "universeId": "u.math.ccss-m.hsn-vm-c-7",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "scale",
        "a": [
          [
            1,
            2
          ],
          [
            3,
            4
          ]
        ],
        "scalar": 3
      }
    },
    {
      "key": "HSN-VM.C.8",
      "universeId": "u.math.ccss-m.hsn-vm-c-8",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "multiply",
        "a": [
          [
            1,
            2
          ],
          [
            0,
            1
          ]
        ],
        "b": [
          [
            3,
            0
          ],
          [
            1,
            2
          ]
        ]
      }
    },
    {
      "key": "HSN-VM.C.9",
      "universeId": "u.math.ccss-m.hsn-vm-c-9",
      "grade": "9",
      "subDomain": "number-quantity-hs",
      "kind": "matrix_grid",
      "spec": {
        "op": "multiply",
        "a": [
          [
            1,
            2
          ],
          [
            0,
            1
          ]
        ],
        "b": [
          [
            3,
            0
          ],
          [
            1,
            2
          ]
        ]
      }
    },
    {
      "key": "HSS-CP.A.1",
      "universeId": "u.math.ccss-m.hss-cp-a-1",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "venn",
        "outcomes": 12,
        "favourable": 5,
        "second": 4,
        "overlap": 2
      }
    },
    {
      "key": "HSS-CP.A.2",
      "universeId": "u.math.ccss-m.hss-cp-a-2",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "tree",
        "outcomes": 2,
        "favourable": 1,
        "second": 2
      }
    },
    {
      "key": "HSS-CP.A.3",
      "universeId": "u.math.ccss-m.hss-cp-a-3",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "tree",
        "outcomes": 2,
        "favourable": 1,
        "second": 2
      }
    },
    {
      "key": "HSS-CP.A.4",
      "universeId": "u.math.ccss-m.hss-cp-a-4",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 100,
        "favourable": 30,
        "second": 40
      }
    },
    {
      "key": "HSS-CP.A.5",
      "universeId": "u.math.ccss-m.hss-cp-a-5",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 100,
        "favourable": 30,
        "second": 40
      }
    },
    {
      "key": "HSS-CP.B.6",
      "universeId": "u.math.ccss-m.hss-cp-b-6",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 100,
        "favourable": 30,
        "second": 40
      }
    },
    {
      "key": "HSS-CP.B.7",
      "universeId": "u.math.ccss-m.hss-cp-b-7",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "venn",
        "outcomes": 20,
        "favourable": 8,
        "second": 6,
        "overlap": 3
      }
    },
    {
      "key": "HSS-CP.B.8",
      "universeId": "u.math.ccss-m.hss-cp-b-8",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "tree",
        "outcomes": 2,
        "favourable": 1,
        "second": 2
      }
    },
    {
      "key": "HSS-CP.B.9",
      "universeId": "u.math.ccss-m.hss-cp-b-9",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "counting",
        "n": 5,
        "r": 2
      }
    },
    {
      "key": "HSS-IC.A.1",
      "universeId": "u.math.ccss-m.hss-ic-a-1",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "HSS-IC.A.2",
      "universeId": "u.math.ccss-m.hss-ic-a-2",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "HSS-IC.B.3",
      "universeId": "u.math.ccss-m.hss-ic-b-3",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          4,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "study_design"
      }
    },
    {
      "key": "HSS-IC.B.4",
      "universeId": "u.math.ccss-m.hss-ic-b-4",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "HSS-IC.B.5",
      "universeId": "u.math.ccss-m.hss-ic-b-5",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "HSS-IC.B.6",
      "universeId": "u.math.ccss-m.hss-ic-b-6",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "HSS-ID.A.1",
      "universeId": "u.math.ccss-m.hss-id-a-1",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "histogram",
        "values": [
          2,
          4,
          4,
          5,
          6,
          6,
          6,
          8,
          9
        ],
        "focus": "read"
      }
    },
    {
      "key": "HSS-ID.A.2",
      "universeId": "u.math.ccss-m.hss-id-a-2",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "box",
        "values": [
          2,
          4,
          5,
          6,
          8,
          9,
          15
        ],
        "other": [
          4,
          5,
          6,
          6,
          7,
          8,
          9
        ],
        "focus": "compare"
      }
    },
    {
      "key": "HSS-ID.A.3",
      "universeId": "u.math.ccss-m.hss-id-a-3",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "box",
        "values": [
          2,
          4,
          5,
          6,
          8,
          9,
          15
        ],
        "other": [
          4,
          5,
          6,
          6,
          7,
          8,
          9
        ],
        "focus": "compare"
      }
    },
    {
      "key": "HSS-ID.A.4",
      "universeId": "u.math.ccss-m.hss-id-a-4",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "normal",
        "values": [
          50,
          10
        ],
        "focus": "normal"
      }
    },
    {
      "key": "HSS-ID.B.5",
      "universeId": "u.math.ccss-m.hss-id-b-5",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 80,
        "favourable": 20,
        "second": 36
      }
    },
    {
      "key": "HSS-ID.B.6",
      "universeId": "u.math.ccss-m.hss-id-b-6",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-ID.B.6a",
      "universeId": "u.math.ccss-m.hss-id-b-6a",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-ID.B.6b",
      "universeId": "u.math.ccss-m.hss-id-b-6b",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-ID.B.6c",
      "universeId": "u.math.ccss-m.hss-id-b-6c",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-ID.C.7",
      "universeId": "u.math.ccss-m.hss-id-c-7",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-ID.C.8",
      "universeId": "u.math.ccss-m.hss-id-c-8",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-ID.C.9",
      "universeId": "u.math.ccss-m.hss-id-c-9",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "HSS-MD.A.1",
      "universeId": "u.math.ccss-m.hss-md-a-1",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.A.2",
      "universeId": "u.math.ccss-m.hss-md-a-2",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.A.3",
      "universeId": "u.math.ccss-m.hss-md-a-3",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.A.4",
      "universeId": "u.math.ccss-m.hss-md-a-4",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.B.5",
      "universeId": "u.math.ccss-m.hss-md-b-5",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.B.5a",
      "universeId": "u.math.ccss-m.hss-md-b-5a",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.B.5b",
      "universeId": "u.math.ccss-m.hss-md-b-5b",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.B.6",
      "universeId": "u.math.ccss-m.hss-md-b-6",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "HSS-MD.B.7",
      "universeId": "u.math.ccss-m.hss-md-b-7",
      "grade": "9",
      "subDomain": "statistics-probability-hs",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 6,
        "favourable": 1
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.11.compare-with-boxplots",
      "universeId": "u.math.aivo.ap-statistics.11.compare-with-boxplots",
      "grade": "11",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "box",
        "values": [
          3,
          5,
          6,
          7,
          9,
          10,
          12
        ],
        "other": [
          1,
          4,
          5,
          8,
          8,
          9,
          15
        ],
        "focus": "compare"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.11.conditional-probability",
      "universeId": "u.math.aivo.ap-statistics.11.conditional-probability",
      "grade": "11",
      "subDomain": "ap-statistics",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 40,
        "favourable": 12,
        "second": 20
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.11.describe-distributions",
      "universeId": "u.math.aivo.ap-statistics.11.describe-distributions",
      "grade": "11",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "histogram",
        "values": [
          1,
          2,
          2,
          3,
          3,
          3,
          4,
          4,
          5,
          8
        ],
        "focus": "shape"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.11.design-random-samples",
      "universeId": "u.math.aivo.ap-statistics.11.design-random-samples",
      "grade": "11",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          4,
          5,
          5,
          6,
          6,
          6,
          7,
          7,
          8
        ],
        "focus": "random_sample"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.11.discrete-random-variables",
      "universeId": "u.math.aivo.ap-statistics.11.discrete-random-variables",
      "grade": "11",
      "subDomain": "ap-statistics",
      "kind": "probability",
      "spec": {
        "view": "expected_value",
        "outcomes": 4,
        "favourable": 1
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.11.fit-regression-line",
      "universeId": "u.math.aivo.ap-statistics.11.fit-regression-line",
      "grade": "11",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "scatter",
        "values": [
          1,
          2,
          2,
          3,
          3,
          5,
          4,
          5,
          5,
          6
        ],
        "focus": "fit"
      }
    },
    {
      "key": "u.math.aivo.calculus.11.basic-derivative-rules",
      "universeId": "u.math.aivo.calculus.11.basic-derivative-rules",
      "grade": "11",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "derivative_rule",
        "rule": "power",
        "coeffs": [
          2,
          -3,
          1
        ],
        "x0": 2
      }
    },
    {
      "key": "u.math.aivo.calculus.11.classify-discontinuities",
      "universeId": "u.math.aivo.calculus.11.classify-discontinuities",
      "grade": "11",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "continuity",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 1
      }
    },
    {
      "key": "u.math.aivo.calculus.11.derivative-as-limit",
      "universeId": "u.math.aivo.calculus.11.derivative-as-limit",
      "grade": "11",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "limit",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 1
      }
    },
    {
      "key": "u.math.aivo.calculus.11.estimate-limits",
      "universeId": "u.math.aivo.calculus.11.estimate-limits",
      "grade": "11",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "limit",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 1
      }
    },
    {
      "key": "u.math.aivo.calculus.11.product-quotient-chain",
      "universeId": "u.math.aivo.calculus.11.product-quotient-chain",
      "grade": "11",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "derivative_rule",
        "rule": "chain",
        "outer": 2,
        "inner": [
          3,
          1
        ],
        "x0": 1
      }
    },
    {
      "key": "u.math.aivo.calculus.11.tangent-line-equation",
      "universeId": "u.math.aivo.calculus.11.tangent-line-equation",
      "grade": "11",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "tangent",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 1
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.12.chi-square-association",
      "universeId": "u.math.aivo.ap-statistics.12.chi-square-association",
      "grade": "12",
      "subDomain": "ap-statistics",
      "kind": "probability",
      "spec": {
        "view": "two_way",
        "outcomes": 60,
        "favourable": 18,
        "second": 30
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.12.construct-confidence-intervals",
      "universeId": "u.math.aivo.ap-statistics.12.construct-confidence-intervals",
      "grade": "12",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.12.errors-and-power",
      "universeId": "u.math.aivo.ap-statistics.12.errors-and-power",
      "grade": "12",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.12.run-significance-tests",
      "universeId": "u.math.aivo.ap-statistics.12.run-significance-tests",
      "grade": "12",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.12.sampling-distributions-clt",
      "universeId": "u.math.aivo.ap-statistics.12.sampling-distributions-clt",
      "grade": "12",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "u.math.aivo.ap-statistics.12.two-sample-inference",
      "universeId": "u.math.aivo.ap-statistics.12.two-sample-inference",
      "grade": "12",
      "subDomain": "ap-statistics",
      "kind": "data_display",
      "spec": {
        "view": "sample_means",
        "values": [
          3,
          4,
          4,
          5,
          5,
          5,
          6,
          6,
          7
        ],
        "focus": "inference"
      }
    },
    {
      "key": "u.math.aivo.calculus.12.evaluate-definite-integrals",
      "universeId": "u.math.aivo.calculus.12.evaluate-definite-integrals",
      "grade": "12",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "definite",
        "coeffs": [
          3,
          0,
          0
        ],
        "a": 0,
        "b": 2
      }
    },
    {
      "key": "u.math.aivo.calculus.12.first-derivative-test",
      "universeId": "u.math.aivo.calculus.12.first-derivative-test",
      "grade": "12",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "extrema",
        "coeffs": [
          -1,
          4,
          0
        ],
        "x0": 2
      }
    },
    {
      "key": "u.math.aivo.calculus.12.motion-derivatives",
      "universeId": "u.math.aivo.calculus.12.motion-derivatives",
      "grade": "12",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "secant",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 1
      }
    },
    {
      "key": "u.math.aivo.calculus.12.riemann-sum-estimates",
      "universeId": "u.math.aivo.calculus.12.riemann-sum-estimates",
      "grade": "12",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "riemann",
        "coeffs": [
          1,
          0,
          0
        ],
        "x0": 2,
        "n": 4
      }
    },
    {
      "key": "u.math.aivo.calculus.12.solve-optimization",
      "universeId": "u.math.aivo.calculus.12.solve-optimization",
      "grade": "12",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "extrema",
        "coeffs": [
          -1,
          4,
          0
        ],
        "x0": 2
      }
    },
    {
      "key": "u.math.aivo.calculus.12.write-antiderivatives",
      "universeId": "u.math.aivo.calculus.12.write-antiderivatives",
      "grade": "12",
      "subDomain": "calculus",
      "kind": "rate_of_change",
      "spec": {
        "view": "antiderivative",
        "coeffs": [
          3,
          0,
          0
        ]
      }
    },
    {
      "key": "prek.math.notice-quantity",
      "universeId": null,
      "grade": "PreK",
      "subDomain": "counting-cardinality",
      "kind": "count_compare",
      "spec": {
        "focus": "subitize",
        "left": 3,
        "right": 2
      }
    }
  ] as const satisfies readonly MathTopicRow[];

const CCSS_PREFIX = /^(?:ccss-math|ccss\.math(?:\.content)?)\./i;
const ELEMENTARY_STANDARD = /^(K|[1-8])\.([A-Z]{1,3})\.([A-Z])\.(\d+[A-Z]?)$/i;
const HIGH_SCHOOL_STANDARD = /^HS([A-Z])(?:-|\.)([A-Z]{1,5})\.([A-Z])\.(\d+[A-Z]?)$/i;

function canonicalStandard(value: string): string | null {
  const elementary = ELEMENTARY_STANDARD.exec(value);
  if (elementary) return `${elementary[1]!.toUpperCase()}.${elementary[2]!.toUpperCase()}.${elementary[3]!.toUpperCase()}.${elementary[4]!.toUpperCase()}`;
  const highSchool = HIGH_SCHOOL_STANDARD.exec(value);
  if (highSchool) return `HS${highSchool[1]!.toUpperCase()}-${highSchool[2]!.toUpperCase()}.${highSchool[3]!.toUpperCase()}.${highSchool[4]!.toUpperCase()}`;
  return null;
}

function topicById(id: string): MathTopicRow | null {
  const normalized = id.toLowerCase();
  return MATH_TOPIC_MAP.find((row) =>
    row.key.toLowerCase() === normalized || row.universeId?.toLowerCase() === normalized,
  ) ?? null;
}

/** Normalize supported CCSS aliases and map identifiers to a canonical topic key. */
export function normalizeMathSkillId(id: string): string | null {
  const trimmed = id.trim().split(/\s+[—–]\s+/, 1)[0]!.trim();
  if (!trimmed) return null;

  const mapped = topicById(trimmed);
  if (mapped) return mapped.key;

  const withoutPrefix = trimmed.replace(CCSS_PREFIX, "");
  const mappedAlias = topicById(withoutPrefix);
  if (mappedAlias) return mappedAlias.key;
  return canonicalStandard(withoutPrefix);
}

function clusterForStandard(standard: string): string | null {
  const elementary = ELEMENTARY_STANDARD.exec(standard);
  if (elementary) return `${elementary[1]!.toUpperCase()}.${elementary[2]!.toUpperCase()}.${elementary[3]!.toUpperCase()}`;
  const highSchool = HIGH_SCHOOL_STANDARD.exec(standard);
  if (highSchool) return `HS${highSchool[1]!.toUpperCase()}-${highSchool[2]!.toUpperCase()}.${highSchool[3]!.toUpperCase()}`;
  return null;
}

function resolveOneMathTopic(id: string): MathTopicRow | null {
  const standard = normalizeMathSkillId(id);
  if (!standard) return null;
  const exact = topicById(standard);
  if (exact) return exact;

  const parent = standard.replace(/(\.\d+)[A-Z]$/i, "$1");
  if (parent !== standard) {
    const parentRow = topicById(parent);
    if (parentRow) return parentRow;
  }

  const cluster = clusterForStandard(standard);
  if (!cluster) return null;
  return MATH_TOPIC_MAP.find((row) => row.key.toUpperCase().startsWith(`${cluster}.`)) ?? null;
}

/** Resolve the first matching graph/template identifier, including standard fallbacks. */
export function resolveMathTopic(ids: readonly string[]): MathTopicRow | null {
  for (const id of ids) {
    const row = resolveOneMathTopic(id);
    if (row) return row;
  }
  return null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function numberPair(value: unknown): [number, number] | null {
  return Array.isArray(value) && value.length === 2 &&
    typeof value[0] === "number" && Number.isFinite(value[0]) &&
    typeof value[1] === "number" && Number.isFinite(value[1])
    ? [value[0], value[1]]
    : null;
}

/** Adapt one authoritative topic row to the shared deterministic generator input. */
export function topicTeachingSpec(row: MathTopicRow): TeachingSpec | null {
  const spec = row.spec;
  const n = (key: string) => numberValue(spec[key]);
  const s = (key: string) => typeof spec[key] === "string" ? spec[key] as string : null;
  const pair = (key: string) => numberPair(spec[key]);
  switch (row.kind) {
    case "count_compare": {
      const left = n("left");
      const right = n("right");
      const focus = s("focus");
      return left !== null && right !== null && focus
        ? { kind: row.kind, focus: focus as Extract<TeachingSpec, { kind: "count_compare" }>["focus"], left, right }
        : null;
    }
    case "shape_attributes": {
      const focus = s("focus");
      const shape = s("shape");
      const shares = n("shares");
      return focus && shape
        ? { kind: row.kind, focus: focus as Extract<TeachingSpec, { kind: "shape_attributes" }>["focus"], shape: shape as Extract<TeachingSpec, { kind: "shape_attributes" }>["shape"], ...(shares !== null ? { shares } : {}) }
        : null;
    }
    case "measurement": {
      const tool = s("tool");
      const value = n("value");
      const other = n("other");
      const unit = s("unit");
      const denominator = n("denominator");
      return tool && value !== null && unit
        ? { kind: row.kind, tool: tool as Extract<TeachingSpec, { kind: "measurement" }>["tool"], value, ...(other !== null ? { other } : {}), unit, ...(denominator !== null ? { denominator: denominator as 1 | 2 | 4 | 8 } : {}) }
        : null;
    }
    case "data_display": {
      const view = s("view");
      const focus = s("focus");
      const values = spec.values;
      const other = spec.other;
      const scale = n("scale");
      return view && focus && Array.isArray(values) && values.every((value) => typeof value === "number") &&
        (other === undefined || (Array.isArray(other) && other.every((value) => typeof value === "number")))
        ? { kind: row.kind, view: view as Extract<TeachingSpec, { kind: "data_display" }>["view"], focus: focus as Extract<TeachingSpec, { kind: "data_display" }>["focus"], values: [...values] as number[], ...(Array.isArray(other) ? { other: [...other] as number[] } : {}), ...(scale !== null ? { scale } : {}) }
        : null;
    }
    case "pattern": {
      const view = s("view");
      const start = n("start");
      const step = n("step");
      const other = n("other");
      const rule = s("rule");
      const core = spec.core;
      const f = spec.f as { rule?: unknown; by?: unknown } | undefined;
      const g = spec.g as { rule?: unknown; by?: unknown } | undefined;
      const x = n("x");
      if (view === "compose" && f && g && x !== null &&
        (f.rule === "add" || f.rule === "multiply") && typeof f.by === "number" &&
        (g.rule === "add" || g.rule === "multiply") && typeof g.by === "number") {
        return { kind: row.kind, view, start: x, step: 1, x, f: { rule: f.rule, by: f.by }, g: { rule: g.rule, by: g.by } };
      }
      return view && start !== null && step !== null
        ? { kind: row.kind, view: view as Extract<TeachingSpec, { kind: "pattern" }>["view"], start, step, ...(rule ? { rule: rule as "add" | "multiply" } : {}), ...(other !== null ? { other } : {}), ...(Array.isArray(core) ? { core: [...core] as string[] } : {}) }
        : null;
    }
    case "open_line": {
      const focus = s("focus");
      const min = n("min");
      const max = n("max");
      const step = n("step");
      const start = n("start");
      const jumps = spec.jumps;
      const roundTo = n("roundTo");
      const other = n("other");
      const direction = s("direction");
      const closed = spec.closed;
      const irrational = s("irrational");
      return focus && min !== null && max !== null && step !== null && start !== null &&
        Array.isArray(jumps) && jumps.every((value) => typeof value === "number")
        ? { kind: row.kind, focus: focus as Extract<TeachingSpec, { kind: "open_line" }>["focus"], min, max, step, start, jumps: [...jumps] as number[], ...(roundTo !== null ? { roundTo } : {}), ...(direction === "less" || direction === "greater" ? { direction } : {}), ...(typeof closed === "boolean" ? { closed } : {}), ...(other !== null ? { other } : {}), ...(irrational ? { irrational } : {}) }
        : null;
    }
    case "place_value": {
      const focus = s("focus");
      const value = n("value");
      const other = n("other");
      return focus && value !== null
        ? { kind: row.kind, focus: focus as Extract<TeachingSpec, { kind: "place_value" }>["focus"], value, ...(other !== null ? { other } : {}) }
        : null;
    }
    case "tape_diagram": {
      const focus = s("focus");
      const a = n("a");
      const b = n("b");
      return focus && a !== null && b !== null
        ? { kind: row.kind, focus: focus as Extract<TeachingSpec, { kind: "tape_diagram" }>["focus"], a, b }
        : null;
    }
    case "fraction_ops": {
      const op = s("op");
      const a = pair("a");
      const b = pair("b");
      const whole = n("whole");
      return op && a
        ? { kind: row.kind, op: op as Extract<TeachingSpec, { kind: "fraction_ops" }>["op"], a, ...(b ? { b } : {}), ...(whole !== null ? { whole } : {}) }
        : null;
    }
    case "area_model": {
      const view = s("view");
      const rows = n("rows");
      const columns = n("columns");
      const depth = n("depth");
      const split = n("split");
      const unitDen = pair("unitDen");
      return view && rows !== null && columns !== null
        ? { kind: row.kind, view: view as Extract<TeachingSpec, { kind: "area_model" }>["view"], rows, columns, ...(depth !== null ? { depth } : {}), ...(split !== null ? { split } : {}), ...(unitDen ? { unitDen } : {}) }
        : null;
    }
    case "fraction_area": {
      const numerator = n("numerator");
      const denominator = n("denominator");
      const compared = pair("compareTo");
      return numerator !== null && denominator !== null
        ? { kind: row.kind, numerator, denominator, scoredNumerator: numerator, ...(compared ? { compareTo: { numerator: compared[0], denominator: compared[1] } } : {}) }
        : null;
    }
    case "number_line": {
      const denominator = n("denominator");
      const scoredNumerator = n("scoredNumerator");
      return denominator !== null && scoredNumerator !== null ? { kind: row.kind, denominator, scoredNumerator } : null;
    }
    case "angle": {
      const scoredTarget = n("scoredTarget");
      const focus = s("focus");
      return scoredTarget !== null
        ? { kind: row.kind, scoredTarget, ...(focus === "additive" || focus === "supplementary" ? { focus } : {}) }
        : null;
    }
    case "balance": {
      const leftUnits = n("leftUnits");
      const rightUnits = n("rightUnits");
      const xCount = n("xCount");
      return leftUnits !== null && rightUnits !== null
        ? { kind: row.kind, scored: { leftUnits, rightUnits }, ...(xCount !== null ? { xCount } : {}) }
        : null;
    }
    case "coordinate": {
      const point = pair("point");
      const givenPoints = spec.givenPoints;
      const signed = spec.signed === true;
      const focus = s("focus");
      const polygon = spec.polygon === true;
      return point
        ? { kind: row.kind, point: { x: point[0], y: point[1] }, scoredPoint: { x: point[0], y: point[1] },
          ...(Array.isArray(givenPoints) ? { givenPoints: givenPoints.flatMap((value) => { const parsed = numberPair(value); return parsed ? [{ x: parsed[0], y: parsed[1] }] : []; }) } : {}),
          ...(signed ? { signed } : {}), ...(focus === "partition" ? { focus } : {}), ...(polygon ? { polygon } : {}) }
        : null;
    }
    case "linear_function": {
      const points = spec.points;
      if (!Array.isArray(points) || points.length !== 2) return null;
      const first = numberPair(points[0]);
      const second = numberPair(points[1]);
      return first && second
        ? { kind: row.kind, points: [first, second], scoredPoints: [first, second] }
        : null;
    }
    case "count_bond": {
      const total = n("total");
      const left = n("left");
      const right = n("right");
      return total !== null && left !== null && right !== null
        ? { kind: row.kind, total, left, right, scored: { total, left, right } }
        : null;
    }
    case "array": {
      const rows = n("rows");
      const columns = n("columns");
      const focus = s("focus");
      const remainder = n("remainder");
      const other = n("other");
      return rows !== null && columns !== null
        ? { kind: row.kind, rows, columns, scored: { rows, columns }, ...(focus ? { focus: focus as Extract<TeachingSpec, { kind: "array" }>["focus"] } : {}), ...(remainder !== null ? { remainder } : {}), ...(other !== null ? { other } : {}) }
        : null;
    }
    case "ratio_table":
    case "expression":
    case "function_family":
    case "probability":
    case "transformation":
    case "solid_figure":
    case "circle_measure":
    case "right_triangle":
    case "proof_steps":
    case "unit_circle":
    case "vector_plane":
    case "matrix_grid":
    case "rate_of_change":
    case "logic_graph":
    case "finance_ledger":
      return { kind: row.kind, ...spec } as TeachingSpec;
    default:
      return null;
  }
}
