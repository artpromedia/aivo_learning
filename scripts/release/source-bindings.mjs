import { createRequire } from "node:module";

const ts = createRequire(new URL("../../apps/web/package.json", import.meta.url))("typescript");

export function blankSourceBindingBrackets(source, { jsx = false } = {}) {
  const file = ts.createSourceFile("claims.tsx", source, ts.ScriptTarget.Latest, true, jsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  if (file.parseDiagnostics.length) return source;
  const out = source.split("");
  const visit = (node) => {
    if (ts.isArrayBindingPattern(node)) {
      out[node.getStart(file)] = " ";
      out[node.end - 1] = " ";
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out.join("");
}
