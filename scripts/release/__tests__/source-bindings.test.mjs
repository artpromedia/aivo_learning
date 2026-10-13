import { test } from "node:test";
import assert from "node:assert/strict";
import { blankSourceBindingBrackets } from "../source-bindings.mjs";

test("binding punctuation is not copy, but literal placeholders and initializers remain visible", () => {
  const source = 'const [confirm, setConfirm] = useState("");\nconst [label = "[confirm rights]"] = values;\nconst text = "[confirm license]";\nconst view = <p>[confirm release]</p>;\n';
  const result = blankSourceBindingBrackets(source, { jsx: true });
  assert.equal(result.length, source.length);
  assert.equal(result.split("\n").length, source.split("\n").length);
  assert.ok(!result.includes("[confirm,"));
  for (const placeholder of ["[confirm rights]", "[confirm license]", "[confirm release]"]) assert.ok(result.includes(placeholder));
});

test("ambiguous unparsable source is retained, never exempted", () => {
  const source = 'const [confirm = "[confirm license]";';
  assert.equal(blankSourceBindingBrackets(source), source);
});
