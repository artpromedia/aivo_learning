import type { SourceProps } from "./types";

export function SourceLine({ source, period, asOf }: SourceProps) {
  return (
    <div className="adu-source">
      <span>{source}</span>
      <span>{period}</span>
      <time dateTime={asOf.at}>{asOf.label}</time>
    </div>
  );
}
