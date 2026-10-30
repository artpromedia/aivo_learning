import { RELEASE_EVIDENCE } from "@/lib/platform-api/compliance-evidence";

export function ReleaseEvidence() {
  return (
    <section aria-label="Release evidence" className="my-6 space-y-3 text-sm">
      <h2 className="text-lg font-bold text-ink">Release evidence</h2>
      <p>Generic CI success is not release readiness. These qualification inputs are unavailable to this console.</p>
      <ul className="space-y-3">
        {RELEASE_EVIDENCE.map((item) => (
          <li key={item.label} className="rounded-card border border-ws-border bg-ws-surface p-4">
            <h3 className="font-bold">{item.label} — Unavailable</h3>
            <p>{item.basis}</p>
            <p>Dependency: {item.dependency}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
