/** Render a JSON-LD @graph. Escapes `<` so the inline script can't break out. */
export function JsonLd({ graph }: { graph: unknown[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}
