"use client";

import type { SciencePatternProps } from "./types";
import { PunnettSquare } from "./PunnettSquare";
import { PedigreeChart } from "./PedigreeChart";
import { CodonChain } from "./CodonChain";

export { PunnettSquare } from "./PunnettSquare";
export { PedigreeChart } from "./PedigreeChart";
export { CodonChain } from "./CodonChain";

export function GeneticsActivity(props: SciencePatternProps<"genetics">) {
  switch (props.activity.mode) {
    case "punnett":
      return <PunnettSquare {...props} activity={props.activity} />;
    case "pedigree":
      return <PedigreeChart {...props} activity={props.activity} />;
    case "codon":
      return <CodonChain {...props} activity={props.activity} />;
  }
}
