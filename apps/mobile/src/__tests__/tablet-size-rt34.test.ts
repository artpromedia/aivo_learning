import { test } from "node:test";
import assert from "node:assert/strict";
import { isTabletSize } from "../lib/tabletSize.ts";

test("RT-34: tablet is decided on the shorter side", () => {
  assert.equal(isTabletSize(932, 430), false);
  assert.equal(isTabletSize(852, 393), false);
  assert.equal(isTabletSize(393, 852), false);
  assert.equal(isTabletSize(750, 1334), false);
  assert.equal(isTabletSize(1024, 768), true);
  assert.equal(isTabletSize(820, 1180), true);
});
