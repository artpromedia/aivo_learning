/**
 * The Prometheus scrape credential opens GET /metrics and nothing else
 * (src/metrics-scrape.ts). Synthetic values only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAuthorizedMetricsScrape, metricsScrapeToken, METRICS_SCRAPE_TOKEN_ENV } from "../src/metrics-scrape.js";

const TOKEN = "synthetic-metrics-scrape-token-0123456789";
const BEARER = `Bearer ${TOKEN}`;

describe("isAuthorizedMetricsScrape", () => {
  it("accepts GET /metrics with the configured bearer, query ignored", () => {
    assert.equal(isAuthorizedMetricsScrape("GET", "/metrics", BEARER, TOKEN), true);
    assert.equal(isAuthorizedMetricsScrape("GET", "/metrics?x=1", BEARER, TOKEN), true);
  });

  it("refuses every other path, including look-alikes", () => {
    for (const url of ["/metrics/", "/metricsx", "/metrics-export", "/api/learning/metrics", "/", "/health", undefined]) {
      assert.equal(isAuthorizedMetricsScrape("GET", url, BEARER, TOKEN), false, String(url));
    }
  });

  it("refuses every method but GET", () => {
    for (const method of ["POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS", "get", undefined]) {
      assert.equal(isAuthorizedMetricsScrape(method, "/metrics", BEARER, TOKEN), false, String(method));
    }
  });

  it("refuses a wrong, missing or malformed credential", () => {
    for (const header of [`Bearer ${TOKEN}x`, `Bearer ${TOKEN.slice(1)}`, TOKEN, `Basic ${TOKEN}`, "Bearer ", "", undefined, [BEARER]]) {
      assert.equal(isAuthorizedMetricsScrape("GET", "/metrics", header, TOKEN), false, JSON.stringify(header));
    }
  });

  it("never matches when no token is configured", () => {
    assert.equal(isAuthorizedMetricsScrape("GET", "/metrics", "Bearer ", ""), false);
    assert.equal(isAuthorizedMetricsScrape("GET", "/metrics", "Bearer x", ""), false);
  });
});

describe("metricsScrapeToken", () => {
  it(`reads ${METRICS_SCRAPE_TOKEN_ENV}, "" when unset`, () => {
    const saved = process.env[METRICS_SCRAPE_TOKEN_ENV];
    try {
      delete process.env[METRICS_SCRAPE_TOKEN_ENV];
      assert.equal(metricsScrapeToken(), "");
      process.env[METRICS_SCRAPE_TOKEN_ENV] = TOKEN;
      assert.equal(metricsScrapeToken(), TOKEN);
    } finally {
      if (saved === undefined) delete process.env[METRICS_SCRAPE_TOKEN_ENV];
      else process.env[METRICS_SCRAPE_TOKEN_ENV] = saved;
    }
  });
});
