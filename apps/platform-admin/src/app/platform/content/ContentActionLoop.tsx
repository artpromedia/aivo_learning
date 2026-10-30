import Link from "next/link";

export function ContentActionLoop() {
  return <section aria-label="Content action loop" className="my-6 space-y-3 rounded-card border border-ws-border bg-ws-surface p-4 text-sm">
    <h2 className="text-lg font-bold text-ink">Content action loop</h2>
    <ol className="list-decimal space-y-3 pl-5">
      <li><strong>Missing coverage cell — available:</strong> <Link href="/platform/content/sufficiency" className="text-aivo-primary underline">Inspect content sufficiency</Link>. Forecast cells are planning inputs, not qualification.</li>
      <li><strong>Author / review task — unavailable:</strong> no CMS author/review task contract — B02. Sufficiency replenishment tasks do not establish independent pack approval.</li>
      <li><strong>Reviewed version — import + validate available:</strong> use the existing Import pack dialog below (content managers only). Structural validation and any pack-declared review are not independent approval.</li>
      <li><strong>Publish — unavailable in console:</strong> publish route is not proxied; no server-enforced reviewer ≠ publisher — B02/B08.</li>
      <li><strong>Runtime eligibility + exact serving version evidence — unavailable:</strong> the tutor objective-plan resolver reads seeded packs and the static starter registry, not CMS publications; no serving-version/runtime-eligibility read contract — B02/BR11.</li>
      <li><strong>Correction / withdrawal / quarantine:</strong> <Link href="/platform/corrections" className="text-aivo-primary underline">Review content-version correction incidents</Link>. This is a learning-svc correction workflow, not proof that a CMS publication is serving or withdrawn. CMS serving linkage remains unavailable — B08.</li>
    </ol>
  </section>;
}
