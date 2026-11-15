import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { prebuiltWebDistDir, webRedisUrlFor } from "./public-enquiry-stack.ts";

// A stand-in repository root: apps/web/<dir>/BUILD_ID marks a production build.
const root = mkdtempSync(path.join(tmpdir(), "aivo-enquiry-stack-test-"));
mkdirSync(path.join(root, "apps/web/.next-built"), { recursive: true });
writeFileSync(path.join(root, "apps/web/.next-built/BUILD_ID"), "test-build\n");
mkdirSync(path.join(root, "apps/web/.next-empty"), { recursive: true });
after(() => rmSync(root, { recursive: true, force: true }));

describe("prebuiltWebDistDir fails closed", () => {
  it("throws under CI=true when no production build is named", () => {
    assert.throws(() => prebuiltWebDistDir({ CI: "true" }, root), /CI must run the public enquiry journey against a production web build/);
    assert.throws(() => prebuiltWebDistDir({ CI: "true", E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR: "  " }, root), /CI must run/);
  });

  it("allows the dev server outside CI", () => {
    assert.equal(prebuiltWebDistDir({}, root), undefined);
    assert.equal(prebuiltWebDistDir({ CI: "1" }, root), undefined);
  });

  it("rejects an absolute path or one that leaves apps/web", () => {
    for (const dir of [path.join(root, "apps/web/.next-built"), "/tmp/build", "../.next-built", "a/../../x", "a\\..\\x"]) {
      assert.throws(
        () => prebuiltWebDistDir({ CI: "true", E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR: dir }, root),
        /names a directory inside apps\/web/,
        dir,
      );
    }
  });

  it("requires BUILD_ID in the named directory", () => {
    assert.throws(
      () => prebuiltWebDistDir({ CI: "true", E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR: ".next-empty" }, root),
      /apps\/web\/\.next-empty holds no production build \(no BUILD_ID\)/,
    );
    assert.throws(
      () => prebuiltWebDistDir({ E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR: ".next-missing" }, root),
      /no BUILD_ID/,
    );
  });

  it("returns the trimmed directory when it holds a build", () => {
    assert.equal(prebuiltWebDistDir({ CI: "true", E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR: " .next-built " }, root), ".next-built");
  });
});

describe("webRedisUrlFor", () => {
  it("requires Redis when the web app runs a production build", () => {
    assert.throws(() => webRedisUrlFor(".next-built", {}), /E2E_PUBLIC_ENQUIRY_REDIS_URL must name a Redis server/);
    assert.throws(() => webRedisUrlFor(".next-built", { E2E_PUBLIC_ENQUIRY_REDIS_URL: " " }), /must name a Redis server/);
  });

  it("returns the trimmed URL with a build, and needs none for the dev server", () => {
    assert.equal(
      webRedisUrlFor(".next-built", { E2E_PUBLIC_ENQUIRY_REDIS_URL: " redis://127.0.0.1:6379 " }),
      "redis://127.0.0.1:6379",
    );
    assert.equal(webRedisUrlFor(undefined, {}), undefined);
  });
});
