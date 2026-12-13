import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAppPath } from "next/dist/shared/lib/router/utils/app-paths";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { prepareDestination } from "next/dist/shared/lib/router/utils/prepare-destination";
import { getRouteRegex } from "next/dist/shared/lib/router/utils/route-regex";
import ts from "typescript";
import { expect, test } from "vitest";
import nextConfig from "../next.config.mjs";
import { stripLocalePrefix } from "../src/i18n/config";

const webRoot = fileURLToPath(new URL("../", import.meta.url));
const srcRoot = path.join(webRoot, "src");
const appRoot = path.join(srcRoot, "app");
const publicRoot = path.join(webRoot, "public");
const parameter = "__navigation_param__";
const webHosts = new Set(["aivolearning.com", "www.aivolearning.com", "app.aivolearning.com"]);

// These runtime-built URLs need extra context to identify the routes to check.
const exceptions: Readonly<Record<string, { reason: string; routes: string[] }>> = {
  "src/components/admin/SchoolLearnerDirectory.tsx /admin/school/learners[param]": {
    reason: "paramsFromQuery generates a query string or an empty suffix.",
    routes: ["/admin/school/learners"],
  },
  "src/components/learner/LearnerAppShell.tsx /[param]/learner/studio/offline-reserve": {
    reason: "The prefix comes from stripLocalePrefix and middleware strips it on entry.",
    routes: ["/learner/studio/offline-reserve"],
  },
  "src/components/parent/learner-profile/LearnerTabs.tsx /parent/learners/[param]/[param]": {
    reason: "The runtime tab suffix comes from the TABS list and the conditional Holiday tab.",
    routes: ["/parent/learners/[param]", ...[
      "learning-profile", "iep", "progress", "gradebook", "curriculum", "classwork", "homework",
      "work", "brain-profile", "team", "readiness", "holiday",
    ].map((tab) => `/parent/learners/[param]/${tab}`)],
  },
};

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(filename) : [filename];
  });
}

function appRoute(filename: string): string | undefined {
  const relative = path.relative(appRoot, filename);
  const segments = relative.split(path.sep);
  const basename = segments.pop();
  if (segments.some((segment) => segment.startsWith("_") || /^\(\.{1,3}\)/.test(segment))) {
    return undefined;
  }
  if (basename !== "page.tsx" && basename !== "route.ts") return undefined;
  return normalizeAppPath(`/${[...segments, basename.split(".")[0]].join("/")}`).replaceAll("%5F", "_");
}

function pathname(target: string): string | undefined {
  if (!target.startsWith("/") && !/^https?:\/\//i.test(target)) return undefined;
  const url = URL.parse(target, "https://app.aivolearning.com");
  return url && webHosts.has(url.hostname)
    ? stripLocalePrefix(url.pathname.replace(/\/+$/, "") || "/").path
    : undefined;
}

function navigateArgument(node: ts.Node): ts.Expression | undefined {
  if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && /href$/i.test(node.name.text)) {
    const value = node.initializer;
    if (value && ts.isStringLiteral(value)) return value;
    if (value && ts.isJsxExpression(value)) return value.expression;
  }
  if (ts.isPropertyAssignment(node) && /href$/i.test(node.name.getText().replace(/^['"]|['"]$/g, ""))) {
    return node.initializer;
  }
  if (ts.isShorthandPropertyAssignment(node) && /href$/i.test(node.name.text)) {
    return node.name;
  }
  if (!ts.isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (ts.isIdentifier(callee) && ["redirect", "permanentRedirect"].includes(callee.text)) {
    return node.arguments[0];
  }
  if (ts.isPropertyAccessExpression(callee)) {
    const method = callee.name.text;
    if (method === "redirect" ||
      (ts.isIdentifier(callee.expression) && callee.expression.text === "router" &&
        (method === "push" || method === "replace"))) {
      return node.arguments[0];
    }
  }
}

function concatenate(left: string[], right: string[]): string[] {
  return left.flatMap((prefix) => right.map((suffix) => prefix + suffix));
}

function interpolatedStrings(values: string[]): string[] {
  // An opaque value and an empty fallback describe a single runtime value. A
  // placeholder tests the route shape without generating an empty ID segment.
  return values.includes(parameter) ? values.filter((value) => value !== "") : values;
}

// Follow constants and the string-building expressions we use for navigation. Runtime
// data stays symbolic, so a URL with an ID still has to fit a matching route pattern.
function staticStrings(node: ts.Expression, checker: ts.TypeChecker, seen = new Set<ts.Node>()): string[] {
  if (seen.has(node)) return [parameter];
  seen.add(node);
  const read = (part: ts.Expression) => staticStrings(part, checker, seen);
  const values = evaluate();
  seen.delete(node);
  return values;

  function evaluate(): string[] {
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) ||
      ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
      return read(node.expression);
    }
    if (ts.isConditionalExpression(node)) return [...read(node.whenTrue), ...read(node.whenFalse)];
    if (ts.isTemplateExpression(node)) {
      return node.templateSpans.reduce(
        (result, span) => concatenate(result, interpolatedStrings(read(span.expression)))
          .map((value) => value + span.literal.text),
        [node.head.text],
      );
    }
    if (ts.isBinaryExpression(node)) {
      switch (node.operatorToken.kind) {
        case ts.SyntaxKind.PlusToken:
          return concatenate(read(node.left), interpolatedStrings(read(node.right)));
        case ts.SyntaxKind.QuestionQuestionToken:
        case ts.SyntaxKind.BarBarToken:
          return [...read(node.left), ...read(node.right)];
        case ts.SyntaxKind.AmpersandAmpersandToken:
          return read(node.right);
      }
    }
    if (ts.isObjectLiteralExpression(node)) {
      const value = node.properties.find((prop): prop is ts.PropertyAssignment =>
        ts.isPropertyAssignment(prop) && prop.name.getText() === "pathname");
      if (value) return read(value.initializer);
    }
    if (ts.isNewExpression(node) && node.expression.getText() === "URL" && node.arguments?.[0]) {
      return read(node.arguments[0]);
    }
    if (ts.isCallExpression(node) && node.expression.getText() === "encodeURIComponent" && node.arguments[0]) {
      return read(node.arguments[0]).map(encodeURIComponent);
    }
    if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      let symbol = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      const declaration = symbol?.valueDeclaration;
      if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer &&
        declaration.parent.flags & ts.NodeFlags.Const) {
        return read(declaration.initializer);
      }
      if (declaration && ts.isPropertyAssignment(declaration)) return read(declaration.initializer);
    }
    return [parameter];
  }
}

function visit(node: ts.Node, callback: (node: ts.Node) => void): void {
  callback(node);
  ts.forEachChild(node, (child) => visit(child, callback));
}

async function configuredRoutes() {
  const redirects = await nextConfig.redirects?.() ?? [];
  const rewrites = await nextConfig.rewrites?.() ?? [];
  const rules = [...redirects, ...(Array.isArray(rewrites) ? rewrites : [
    ...(rewrites.beforeFiles ?? []),
    ...(rewrites.afterFiles ?? []),
    ...(rewrites.fallback ?? []),
  ])];
  return rules.map((rule) => ({ ...rule, match: getPathMatch(rule.source) }));
}

test("static internal navigation targets resolve to web routes", async () => {
  const routes = new Set(filesUnder(appRoot).map(appRoute).filter((entry) => entry !== undefined));
  const patterns = [...routes].filter((route) => route.includes("[")).map((route) => getRouteRegex(route).re);
  const aliases = await configuredRoutes();
  function resolves(target: string, seen = new Set<string>()): boolean {
    if (seen.has(target)) return false;
    seen.add(target);
    for (const rule of aliases) {
      // A rule requiring particular headers, cookies, hosts or query values does not cover
      // a general navigation link by itself. A rule that only excludes hosts (the www
      // canonical hosts, which links never target) still does.
      if (rule.has?.length || rule.missing?.some((item) => item.type !== "host")) continue;
      const params = rule.match(target);
      if (!params) continue;
      const { newUrl, parsedDestination } = prepareDestination({
        destination: rule.destination,
        params,
        query: {},
        appendParamsToQuery: false,
      });
      if (parsedDestination.hostname && !webHosts.has(parsedDestination.hostname)) return true;
      const local = pathname(newUrl);
      return local === undefined || resolves(local, seen);
    }
    return routes.has(target) || patterns.some((pattern) => pattern.test(target)) ||
      statSync(path.join(publicRoot, target), { throwIfNoEntry: false })?.isFile() === true;
  }

  // Compile only web source for scope-aware constant lookup. Fixtures and tests do not
  // issue navigation in the app, and can intentionally contain unknown paths.
  const sources = filesUnder(srcRoot).filter((filename) =>
    /\.[jt]sx?$/.test(filename) && !/\.(test|spec|d)\.[jt]sx?$/.test(filename) &&
    !path.relative(srcRoot, filename).split(path.sep).some((part) => ["__mocks__", "__tests__"].includes(part)),
  );
  const program = ts.createProgram(sources, {
    allowJs: true,
    jsx: ts.JsxEmit.Preserve,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    baseUrl: webRoot,
    paths: { "@/*": ["src/*"] },
    noLib: true,
    noResolve: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const failures = new Set<string>();
  const unusedExceptions = new Set(Object.keys(exceptions));
  for (const source of program.getSourceFiles()) {
    const filename = path.relative(webRoot, source.fileName).split(path.sep).join("/");
    visit(source, (node) => {
      const argument = navigateArgument(node);
      if (!argument) return;
      for (const value of staticStrings(argument, checker)) {
        const target = pathname(value);
        if (target === undefined || resolves(target)) continue;
        const readable = target.replaceAll(parameter, "[param]");
        const key = `${filename} ${readable}`;
        const exception = exceptions[key];
        if (exception) {
          unusedExceptions.delete(key);
          for (const route of exception.routes) {
            if (!resolves(route.replaceAll("[param]", parameter))) {
              failures.add(`${key} → ${route} (${exception.reason})`);
            }
          }
          continue;
        }
        const { line } = source.getLineAndCharacterOfPosition(argument.getStart(source));
        failures.add(`${filename}:${line + 1} → ${readable}`);
      }
    });
  }
  expect([...failures].sort(), "Unresolved internal navigation targets").toEqual([]);
  expect([...unusedExceptions], "Remove obsolete route exceptions").toEqual([]);
});
