import assert from "node:assert/strict";
import test from "node:test";
import { contextSourcePaths } from "../check-docker-build-context.mjs";

test("collects plain COPY and ADD sources", () => {
  const dockerfile = `
FROM scratch
COPY package.json /app/package.json
ADD assets/ ./assets/
ADD https://example.com/archive.tar.gz /tmp/archive.tar.gz
`;

  assert.deepEqual(contextSourcePaths(dockerfile), ["package.json", "assets"]);
});

test("collects every source from multi-source COPY", () => {
  assert.deepEqual(
    contextSourcePaths("FROM scratch\nCOPY first.txt second.txt /app/"),
    ["first.txt", "second.txt"],
  );
});

test("parses JSON-array COPY form", () => {
  assert.deepEqual(
    contextSourcePaths(
      'FROM scratch\nCOPY ["first file.txt", "second.txt", "/app/"]',
    ),
    ["first file.txt", "second.txt"],
  );
});

test("skips COPY flags while collecting its sources", () => {
  assert.deepEqual(
    contextSourcePaths(
      "FROM scratch\nCOPY --chown=1000:1000 --chmod=755 scripts/start.sh /app/start.sh",
    ),
    ["scripts/start.sh"],
  );
});

test("maps --from builder sources under the builder WORKDIR after COPY dot", () => {
  const dockerfile = `
FROM node AS base
WORKDIR /app
FROM base AS builder
COPY . .
FROM node AS runner
COPY --from=builder /app/apps/mobile/scripts/e2e-test-plan.mjs /app/apps/mobile/scripts/e2e-test-plan.mjs
`;

  assert.deepEqual(contextSourcePaths(dockerfile), [
    ".",
    "apps/mobile/scripts/e2e-test-plan.mjs",
  ]);
});

test("does not map --from sources from stages without COPY dot", () => {
  const dockerfile = `
FROM node AS builder
WORKDIR /app
COPY --from=builder /app/generated/client.js /app/client.js
`;

  assert.deepEqual(contextSourcePaths(dockerfile), []);
});

test("skips dynamic and globbed sources", () => {
  const dockerfile = `
FROM scratch
COPY \${VAR}/generated.js /app/generated.js
COPY assets/*.json /app/assets/
COPY assets/[ab].txt /app/assets/
`;

  assert.deepEqual(contextSourcePaths(dockerfile), []);
});

test("skips heredoc instructions and their body", () => {
  const dockerfile = `
FROM scratch
COPY <<EOF /app/generated.js
COPY should-not-be-a-context-source.txt /app/file.txt
EOF
COPY tracked.txt /app/tracked.txt
`;

  assert.deepEqual(contextSourcePaths(dockerfile), ["tracked.txt"]);
});

test("web image fixture maps the shared mobile E2E plan from the builder stage", () => {
  const dockerfile = `
FROM node:22-bookworm-slim AS base
WORKDIR /app
FROM base AS builder
COPY . .
FROM node:22-bookworm-slim AS runner
WORKDIR /app
COPY --from=builder /app/apps/mobile/scripts/e2e-test-plan.mjs ./apps/mobile/scripts/e2e-test-plan.mjs
`;

  assert.ok(
    contextSourcePaths(dockerfile).includes(
      "apps/mobile/scripts/e2e-test-plan.mjs",
    ),
  );
});
