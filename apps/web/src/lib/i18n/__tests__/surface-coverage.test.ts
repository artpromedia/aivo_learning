import { describe, expect, it } from "vitest";
import {
  clientSurfaceForLocalizedPath,
  surfaceMessagesCover,
  type ClientSurface,
} from "../client-namespaces";

describe("clientSurfaceForLocalizedPath", () => {
  it.each([
    ["/", "marketing"],
    ["/pricing", "marketing"],
    ["/es/pricing", "marketing"],
    ["/es", "marketing"],
    ["/welcome", "auth"],
    ["/es/signin", "auth"],
    ["/context", "auth"],
    ["/parent/home", "app"],
    ["/es/parent/home", "app"],
    ["/onboarding/learner/new", "app"],
    ["/learner/pin", "app"],
  ] as const)("classifies %s as %s", (pathname, expected) => {
    expect(clientSurfaceForLocalizedPath(pathname)).toBe(expected);
  });
});

describe("surfaceMessagesCover", () => {
  it.each<[ClientSurface, ClientSurface, boolean]>([
    // The full catalog covers everything.
    ["app", "app", true],
    ["app", "auth", true],
    ["app", "marketing", true],
    // The auth slice also ships the marketing namespaces.
    ["auth", "auth", true],
    ["auth", "marketing", true],
    // The demo regression: /welcome → /parent/home kept the auth slice.
    ["auth", "app", false],
    ["marketing", "marketing", true],
    ["marketing", "auth", false],
    ["marketing", "app", false],
  ])("%s messages cover a %s page: %s", (provided, needed, expected) => {
    expect(surfaceMessagesCover(provided, needed)).toBe(expected);
  });
});
