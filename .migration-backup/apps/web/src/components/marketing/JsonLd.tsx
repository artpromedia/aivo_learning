import * as React from "react";
import { SITE_URL } from "@/lib/seo";

/**
 * Emits a JSON-LD <script> for search engines and generative engines (GEO).
 * Pass any node or an array of nodes; they are wrapped in a schema.org @graph.
 * `<` is escaped so the payload can never break out of the script element.
 */
export function JsonLd({ graph }: { graph: unknown[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@id": `${SITE_URL}/#graph`, "@graph": graph });
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}
