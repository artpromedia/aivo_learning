import { afterEach, describe, expect, it } from "vitest";
import robots from "./robots";

const previous = process.env.AIVO_DEPLOY_ENV;

afterEach(() => {
  if (previous === undefined) delete process.env.AIVO_DEPLOY_ENV;
  else process.env.AIVO_DEPLOY_ENV = previous;
});

describe("robots", () => {
  it("disallows all crawling outside production without publishing a sitemap", () => {
    process.env.AIVO_DEPLOY_ENV = "preview";
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("preserves production crawl rules and sitemap", () => {
    process.env.AIVO_DEPLOY_ENV = "production";
    expect(robots()).toMatchObject({
      rules: [{ userAgent: "*", allow: "/", disallow: expect.arrayContaining(["/api/", "/signup"]) }],
      sitemap: expect.stringMatching(/\/sitemap\.xml$/),
    });
  });
});
