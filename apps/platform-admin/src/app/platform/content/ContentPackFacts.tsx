import { Badge } from "@/components/primitives";
import { CONTENT_RUNTIME_NOTICE, CONTENT_QUALIFICATION_NOTICE, type ContentPackFacts as PackFacts } from "@/lib/platform-api/content-lifecycle";

export function ContentPackFacts({ pack }: { pack: PackFacts }) {
  return <li className="space-y-2 rounded-card border border-ws-border bg-ws-surface p-4 text-sm">
    <h3 className="font-bold text-ink">{pack.title}</h3>
    <p>ID: {pack.id} · Version: {pack.version}</p>
    <p>Subject: {pack.subject} · Grade band: {pack.gradeBand}</p>
    <Badge tone="neutral">Lifecycle: {pack.lifecycle}</Badge>
    <p>Validation: {pack.validation}</p>
    <p>Review: {pack.review}</p>
    <p>Origin: {pack.origin}</p>
    <p>Runtime: {CONTENT_RUNTIME_NOTICE}</p>
    <p>Qualified: {CONTENT_QUALIFICATION_NOTICE}</p>
    <p>Updated: {pack.updatedAt}</p>
  </li>;
}
