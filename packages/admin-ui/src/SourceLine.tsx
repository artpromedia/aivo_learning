import type { SourceProps } from "./types";

// A stale snapshot can lack a localized label. Keep its source and period
// visible without substituting a timestamp from a different read.
type SourceLineProps = Omit<SourceProps, "asOf"> & { asOf: SourceProps["asOf"] | undefined };
export function SourceLine({ source, period, asOf }: SourceLineProps) {
  return (
    <div className="adu-source">
      <span>{source}</span>
      <span>{period}</span>
      {asOf && <time dateTime={asOf.at}>{asOf.label}</time>}
    </div>
  );
}
