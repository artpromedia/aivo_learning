// Shared by the workflow-condition tests (migrations-workflow-events.test.mjs,
// scripts/__tests__/check-branch-protection.test.mjs): evaluates a job's `if:`
// so a test states the behaviour, not the string.
import assert from "node:assert/strict";

/**
 * A small evaluator for the GitHub expression subset these conditions use:
 * string literals, context lookups, == != && || !, parentheses,
 * contains(fromJSON('[…]'), x). A missing context value is null, and null
 * compares equal to '' as in GitHub's loose equality.
 */
export function evaluate(expression, context) {
  const source = String(expression).trim().replace(/^\$\{\{([\s\S]*)\}\}$/, "$1");
  const tokens = [...source.matchAll(/\s*('(?:[^']|'')*'|[A-Za-z_][\w.-]*|==|!=|&&|\|\||[()!,])/gy)].map((m) => m[1]);
  assert.equal(tokens.join("").length, source.replace(/\s+/g, "").length, `unsupported syntax in: ${source}`);
  let at = 0;
  const peek = () => tokens[at];
  const take = (expected) => {
    const token = tokens[at++];
    if (expected !== undefined) assert.equal(token, expected, `expected ${expected} in: ${source}`);
    return token;
  };
  const lookup = (path) => path.split(".").reduce((value, key) => (value == null ? null : value[key] ?? null), context);
  const loose = (value) => (value == null ? "" : value);
  const truthy = (value) => !(value === null || value === undefined || value === false || value === "" || value === 0);
  const primary = () => {
    const token = take();
    if (token === "(") {
      const value = or();
      take(")");
      return value;
    }
    if (token === "!") return !truthy(primary());
    if (token.startsWith("'")) return token.slice(1, -1).replace(/''/g, "'");
    if (peek() === "(") {
      take("(");
      const args = [];
      while (peek() !== ")") {
        args.push(or());
        if (peek() === ",") take(",");
      }
      take(")");
      if (token === "fromJSON") return JSON.parse(args[0]);
      if (token === "contains") return Array.isArray(args[0]) ? args[0].includes(args[1]) : String(loose(args[0])).includes(String(loose(args[1])));
      throw new Error(`unsupported function ${token}`);
    }
    if (token === "true") return true;
    if (token === "false") return false;
    return lookup(token);
  };
  const comparison = () => {
    let left = primary();
    while (peek() === "==" || peek() === "!=") {
      const op = take();
      const right = primary();
      const equal = loose(left) === loose(right);
      left = op === "==" ? equal : !equal;
    }
    return left;
  };
  const and = () => {
    let left = comparison();
    while (peek() === "&&") {
      take();
      const right = comparison();
      left = truthy(left) ? right : left;
    }
    return left;
  };
  function or() {
    let left = and();
    while (peek() === "||") {
      take();
      const right = and();
      left = truthy(left) ? left : right;
    }
    return left;
  }
  const value = or();
  assert.equal(at, tokens.length, `trailing tokens in: ${source}`);
  return truthy(value);
}
