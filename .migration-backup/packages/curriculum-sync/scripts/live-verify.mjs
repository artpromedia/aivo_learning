#!/usr/bin/env node
/**
 * Live-connector verification (dry run, no database, no persistence).
 *
 * Exercises a registered connector against its REAL authority endpoints
 * through the full hardened pipeline — discover → safeFetch every part →
 * bundle → parse → normalize → validation gates — and prints an evidence
 * report. Nothing is stored and nothing enters review; this is the
 * separately-triggered verification the ordinary PR CI never performs.
 *
 * Usage:
 *   node scripts/live-verify.mjs us-ccss-csp
 *   node scripts/live-verify.mjs gb-national-curriculum
 *
 * Exit codes: 0 verified · 2 blocked (expected for rights-blocked
 * sources) · 1 failure.
 *
 * Requires a prior `pnpm build` (imports the compiled dist output).
 */
import { createHash } from "node:crypto";

const [, , sourceId] = process.argv;
if (!sourceId) {
  console.error("usage: live-verify.mjs <sourceId>");
  process.exit(1);
}

const {
  connectorForSource,
  registeredSourceIds,
  safeFetch,
  ConnectorBlockedError,
  validateCanonicalDraft,
} = await import("../dist/index.js");
const { SOURCE_DESCRIPTOR_FIXTURES } = await import(
  "@aivo/curriculum-source-contract/fixtures"
);

const connector = connectorForSource(sourceId);
const descriptor = SOURCE_DESCRIPTOR_FIXTURES[sourceId];
if (!connector || !descriptor) {
  console.error(
    `unknown sourceId '${sourceId}' — registered: ${registeredSourceIds().join(", ")}`,
  );
  process.exit(1);
}

// Live verification is a dry run of the PIPELINE, not of the human gates:
// verification/pause state is reported, not bypassed — but the license
// gates still apply (a rights-blocked source must exit blocked here too).
const evidence = {
  sourceId,
  descriptorVerificationState: descriptor.verification.state,
  descriptorPaused: descriptor.pause.paused,
  startedAt: new Date().toISOString(),
  parts: [],
  outcome: "unverified",
};

const ctx = {
  descriptor,
  safeFetch: (req) =>
    safeFetch(req, {
      allowedHosts: descriptor.sourceHostAllowlist,
      expectedMediaTypes: descriptor.expectedMediaTypes,
      maxBytes: descriptor.maximumArtifactBytes,
    }),
  previous: { etag: null, lastModified: null, upstreamVersion: null, artifactSha256: null },
  log: {
    info: (meta, msg) => console.error(`[info] ${msg} ${JSON.stringify(meta)}`),
    warn: (meta, msg) => console.error(`[warn] ${msg} ${JSON.stringify(meta)}`),
  },
  nowIso: () => new Date().toISOString(),
};

try {
  if (descriptor.license.licenseIdentifier === "rights-not-established") {
    evidence.outcome = "blocked";
    evidence.blockedReason =
      "rights-not-established — live retrieval must not run until a rights agreement is recorded";
    console.log(JSON.stringify(evidence, null, 2));
    process.exit(2);
  }

  const discovered = await connector.discover(ctx);
  const parts = [];
  for (const d of discovered) {
    const started = Date.now();
    const part = await connector.fetch(d, ctx);
    parts.push(part);
    evidence.parts.push({
      partKey: part.partKey,
      url: part.url,
      sha256: part.sha256,
      byteSize: part.byteSize,
      mediaType: part.mediaType,
      etag: part.etag ?? null,
      lastModified: part.lastModified ?? null,
      upstreamVersion: part.upstreamVersion ?? null,
      fetchMs: Date.now() - started,
    });
  }
  const bundle = {
    bundleVersion: 1,
    sourceId,
    retrievedAt: new Date().toISOString(),
    parts,
  };
  const contentSha = createHash("sha256")
    .update(
      [...parts]
        .sort((a, b) => (a.partKey < b.partKey ? -1 : 1))
        .map((p) => `${p.partKey}:${p.sha256}`)
        .join("\n"),
    )
    .digest("hex");
  evidence.bundleContentSha256 = contentSha;

  const parsed = await connector.parse(bundle, ctx);
  evidence.statements = parsed.statements.length;
  evidence.parserVersion = parsed.parserVersion;
  evidence.upstreamVersion = parsed.upstreamVersion ?? null;

  const draft = await connector.normalize(parsed, ctx);
  evidence.subjects = draft.subjects.map((s) => ({
    subject: s.subject,
    gradeLevel: s.gradeLevel,
    gradeLevelHigh: s.gradeLevelHigh ?? null,
    units: s.units.length,
    objectives: s.units.reduce((n, u) => n + u.objectives.length, 0),
  }));
  const issues = validateCanonicalDraft(draft, {
    descriptor,
    parsed,
    previousDraft: null,
    nowIso: new Date().toISOString(),
  });
  evidence.gateIssues = issues;
  evidence.outcome = issues.length === 0 ? "verified" : "gate_failures";
  evidence.finishedAt = new Date().toISOString();
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(issues.length === 0 ? 0 : 1);
} catch (err) {
  if (err instanceof ConnectorBlockedError) {
    evidence.outcome = "blocked";
    evidence.blockedReason = err.requirement;
    console.log(JSON.stringify(evidence, null, 2));
    process.exit(2);
  }
  evidence.outcome = "failed";
  evidence.error = { name: err.name, message: err.message, code: err.code ?? null, meta: err.meta ?? null };
  console.log(JSON.stringify(evidence, null, 2));
  process.exit(1);
}
