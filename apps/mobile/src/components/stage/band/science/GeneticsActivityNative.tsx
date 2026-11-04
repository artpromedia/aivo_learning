import type { NativeScienceActivity, NativeScienceProps } from "./types";
import { CodonChainNative } from "./CodonChainNative";
import { PedigreeChartNative } from "./PedigreeChartNative";
import { PunnettSquareNative } from "./PunnettSquareNative";

export function GeneticsActivityNative(props: NativeScienceProps<"genetics">) {
  if (props.activity.mode === "codon") {
    return (
      <CodonChainNative
        {...props}
        activity={props.activity as Extract<NativeScienceActivity, { mode: "codon" }>}
      />
    );
  }
  if (props.activity.mode === "pedigree") {
    return (
      <PedigreeChartNative
        {...props}
        activity={props.activity as Extract<NativeScienceActivity, { mode: "pedigree" }>}
      />
    );
  }
  return (
    <PunnettSquareNative
      {...props}
      activity={props.activity as Extract<NativeScienceActivity, { mode: "punnett" }>}
    />
  );
}
