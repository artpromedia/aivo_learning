import { describe, expect, it } from "vitest";
import { metadataRobotsForDeployEnv } from "./robots-policy";

describe("metadata robots policy", () => {
  it("allows indexing only in production", () => {
    expect(metadataRobotsForDeployEnv("production")).toEqual({ index: true, follow: true });
    expect(metadataRobotsForDeployEnv("staging")).toEqual({ index: false, follow: false });
    expect(metadataRobotsForDeployEnv(undefined)).toEqual({ index: false, follow: false });
  });
});
