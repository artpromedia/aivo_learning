import { RELEASE_EVIDENCE } from "@/lib/platform-api/compliance-evidence";
import { ReleaseLedger } from "./ReleaseLedger";
import type { ComponentProps } from "react";

export function ReleaseEvidence(
  props: Partial<ComponentProps<typeof ReleaseLedger>> = {},
) {
  return (
    <>
      {props.candidates ? (
        <ReleaseLedger
          candidates={props.candidates}
          selected={props.selected}
          blockers={props.blockers}
        />
      ) : null}
      {props.selected && props.blockers?.state === "ok" ? null : (
        <section
          aria-label="Release evidence"
          className="my-6 space-y-3 text-sm"
        >
          <h2 className="text-lg font-bold text-ink">Release evidence</h2>
          <p>
            Generic CI success is not release readiness. These qualification
            inputs are unavailable to this console.
          </p>
          <ul className="space-y-3">
            {RELEASE_EVIDENCE.map((item) => (
              <li
                key={item.label}
                className="rounded-card border border-ws-border bg-ws-surface p-4"
              >
                <h3 className="font-bold">{item.label} — Unavailable</h3>
                <p>{item.basis}</p>
                <p>Dependency: {item.dependency}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
