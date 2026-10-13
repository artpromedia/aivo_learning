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

test("only simple code bindings are exempt; comments, strings, templates, regex, JSX and properties are retained", () => {
  const source = '// const [confirm, x] = values;\n' +
    'const text = "const [confirm, x] = values;";\n' +
    'const pattern = /const [confirm, x] = values;/;\n' +
    'const template = `const [confirm, x] = values;`;\n' +
    'const view = <p title="const [confirm, x] = values;">const [confirm, x] = values;</p>;\n' +
    'obj.const[confirm, x] = value;\n';
  assert.equal(blankSourceBindingBrackets(source, { jsx: true }), source);
  assert.equal(blankSourceBindingBrackets('let [confirm, value] = values;'), 'let  confirm, value  = values;');
  assert.equal(blankSourceBindingBrackets('const [confirm = "[confirm rights]"] = values;'), 'const [confirm = "[confirm rights]"] = values;');
});
