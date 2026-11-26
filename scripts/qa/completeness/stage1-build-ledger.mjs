#!/usr/bin/env node
/**
 * Stage 1h — Generates docs/qa/completeness/LEDGER.csv (one row per screen
 * across all 5 apps) strictly from live crawl evidence, static code scan,
 * Stage 0 receipts, and verified code-level findings.
 *
 * Strictly truthful grading policy:
 *   - Complete: verified live (HTTP 200, non-empty content, zero pageerrors,
 *     zero HTTP 5xx API failures, zero rendered error/placeholder markers,
 *     no open static stub/no-op defects).
 *   - Broken: HTTP 5xx, nav failure, uncaught pageerror, rendered error/404 on
 *     a valid route, or live API 500 failure.
 *   - Partial: renders HTTP 200 with live UI, but has an open verified defect
 *     (e.g. unconfigured microservice 503 on local stack, hardcoded English
 *     copy bypassing i18n, co-parent /welcome redirect, mobile Privacy export
 *     discard, dead href="#" links, etc.).
 *   - Redirect: thin redirect route or flag-disabled legacy route that
 *     cleanly redirects to its canonical destination (verified live).
 *   - Unverified: cannot be live-verified yet for an explicit documented
 *     reason ("workforce SSO not configured" for authenticated platform-admin
 *     staff screens; "local iOS Simulator and Android Emulator unavailable;
 *     hosted Mobile E2E pending exact-release dispatch" for mobile runtime).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const DOCS = path.join(ROOT, "docs", "qa", "completeness");

const inventory = JSON.parse(fs.readFileSync(path.join(DOCS, "inventory.json"), "utf8"));
const staticScan = JSON.parse(fs.readFileSync(path.join(DOCS, "static-scan.json"), "utf8"));
const webCrawl = JSON.parse(fs.readFileSync(path.join(DOCS, "web-crawl-evidence.json"), "utf8"));

const staticByKey = new Map();
for (const s of staticScan.screens) {
  staticByKey.set(`${s.app}|${s.route_or_screen}`, s);
}

const crawlByKey = new Map();
for (const c of webCrawl.results) {
  crawlByKey.set(`${c.app}|${c.route}`, c);
}

// Verified code-level findings from Stage 1 code inspection (exact file:line)
const HARDCODED_ENGLISH_ROUTES = new Set([
  "/parent/home",
  "/caregiver",
  "/therapist",
  "/teacher",
  "/teacher/students",
]);

const FLAG_REDIRECTED_V2_WEB_ROUTES = new Set([
  "/signin/email",
  "/signin/password",
  "/signin/phone",
  "/signin/phone/verify",
  "/signin/sso",
  "/forgot-password",
]);

const MOBILE_KNOWN_DEFECTS = {
  "mobile:Privacy": {
    status: "Partial",
    severity: "Major",
    failed: "export_discarded_no_share_sheet;lifecycle_276_tables_review_required",
    evidence: "apps/mobile/src/screens/Privacy.tsx:69 calls api.exportLearnerData(id) inside run() and discards the returned payload without saving or opening a share sheet; runtime unverified (no local simulator/emulator)",
  },
  "mobile:ClerkAuth": {
    status: "Unverified",
    severity: "Minor",
    failed: "legacy_flag_off_screen_shipped;mobile_runtime_unverified",
    evidence: "Flag-OFF legacy auth surface retained behind EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=false; runtime unverified (no local iOS Simulator / Android Emulator)",
  },
  "mobile:AuthScreens": {
    status: "Unverified",
    severity: "Minor",
    failed: "legacy_flag_off_screen_shipped;mobile_runtime_unverified",
    evidence: "Flag-OFF legacy signup/forgot/reset screens retained behind EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=false; runtime unverified (no local iOS Simulator / Android Emulator)",
  },
  "mobile:AccountEntry": {
    status: "Unverified",
    severity: "Minor",
    failed: "mobile_runtime_unverified",
    evidence: "Unit tests pass (account-entry.test.ts, launch-state.test.ts 5/5); local iOS Simulator & Android Emulator unavailable; hosted Mobile E2E pending exact-release dispatch after PR #504 run 45857872219",
  },
  "mobile:AccountInvitation": {
    status: "Unverified",
    severity: "Major",
    failed: "pr504_android_invite_accept_button_missing_history;mobile_runtime_unverified",
    evidence: "Merged 902655e6c/5736d281e invitation token forwarding fixes; PR #504 Mobile E2E run 45857872219 still in_progress; release-branch native runtime unverified",
  },
};

function csvEscape(val) {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const INTENTIONAL_PROD_404_ROUTES = new Set([
  "apps/web|/design-system",
  "apps/web|/design-system/adaptive-approvals",
  "apps/web|/design-system/learning-patterns",
  "apps/web|/design-system/approved-family/[page]",
  "apps/web|/learner/studio-preview",
  "apps/web|/admin/district/whole-learner-content",
  "apps/help-center|/e2e-render-error",
]);

const LEGACY_308_REDIRECT_ROUTES = new Set([
  "apps/web|/admin/school/sped",
  "apps/web|/admin/school/sped/interventions",
  "apps/web|/admin/school/sped/reviews",
]);

const SHOP_DRAFT_POLICY_ROUTES = new Set([
  "apps/shop|/policies/[slug]",
  "apps/shop|/help",
]);

const rows = [];
const counts = {
  byStatus: {},
  bySeverity: {},
  byAppAndStatus: {},
};

for (const screen of inventory.screens) {
  const key = `${screen.app}|${screen.route_or_screen}`;
  const st = staticByKey.get(key);
  const cr = crawlByKey.get(key);

  const rolesStr = screen.roles.join("|");
  const flagsStr = screen.feature_flags.length ? screen.feature_flags.join("|") : "none";

  let status = "Unverified";
  let failed = [];
  let evidence = [];
  let severity = "None";

  if (screen.app === "apps/platform-admin") {
    if (screen.route_or_screen === "/login") {
      if (cr && cr.httpStatus === 200 && !cr.error) {
        status = "Complete";
        evidence.push("Stage 0 & 1c live: /login HTTP 200, workforce SSO gate active, POST /api/auth/login password rejected HTTP 403 under AIVO_AUTH_ENTRY_V2=true");
      } else {
        status = "Broken";
        severity = "Blocker";
        failed.push("login_screen_failed");
        evidence.push(`Live check failed: ${cr?.error ?? cr?.httpStatus}`);
      }
    } else if (screen.route_or_screen === "/") {
      status = "Redirect";
      evidence.push("Thin root redirect to /platform (unauth -> /login); authenticated staff dashboard Unverified (workforce SSO not configured)");
      failed.push("workforce_sso_not_configured");
    } else {
      status = "Unverified";
      severity = "None";
      failed.push("workforce_sso_not_configured");
      if (cr) {
        evidence.push(`Unauth gate verified (${cr.httpStatus} -> ${cr.finalPath}); authenticated staff view Unverified: workforce SSO not configured (see docs/qa/completeness/workforce-oidc-setup.md)`);
      } else {
        evidence.push("Authenticated staff screen Unverified: workforce SSO not configured (see docs/qa/completeness/workforce-oidc-setup.md)");
      }
    }
  } else if (screen.app === "apps/mobile") {
    const known = MOBILE_KNOWN_DEFECTS[screen.route_or_screen];
    if (known) {
      status = known.status;
      severity = known.severity;
      failed.push(known.failed);
      evidence.push(known.evidence);
    } else {
      status = "Unverified";
      severity = "None";
      failed.push("mobile_runtime_unverified");
      evidence.push("Static scan clean; local iOS Simulator (Linux VM) and Android Emulator (no /dev/kvm) unavailable; EAS Workflows unconfigured; hosted Mobile E2E pending exact-release dispatch");
    }
  } else if (INTENTIONAL_PROD_404_ROUTES.has(key)) {
    status = "Gated";
    severity = screen.route_or_screen === "/e2e-render-error" ? "Minor" : "None";
    failed.push("prod_gated_not_found_review_remove");
    evidence.push(`Live HTTP 404 in NODE_ENV=production by design (dev/test/unshipped route); review in triage whether to keep gated or remove`);
  } else if (LEGACY_308_REDIRECT_ROUTES.has(key)) {
    status = "Redirect";
    severity = "None";
    evidence.push("Retired legacy school SPED route issues permanent 308 redirect via legacySchoolSpedPageRedirect to canonical /admin/school/[schoolId]/sped");
  } else if (SHOP_DRAFT_POLICY_ROUTES.has(key)) {
    status = "Partial";
    severity = "Minor";
    failed.push("prelaunch_draft_policy_notice_visible");
    evidence.push("Verified live HTTP 200 on /policies/privacy/ and /help/; ships DraftPolicyNotice ('Prelaunch policy status / Draft updated 27 October 2026')");
  } else {
    // Web apps: apps/web, apps/shop, apps/help-center
    if (!cr) {
      status = "Unverified";
      failed.push("not_crawled");
      evidence.push("Not included in crawl results");
    } else {
      const api500s = (cr.failedApis ?? []).filter((a) => a.status >= 500 && a.status !== 503);
      const api503s = (cr.failedApis ?? []).filter((a) => a.status === 503);
      const api404s = (cr.failedApis ?? []).filter((a) => a.status === 404);
      const isThinRedirect = st?.hits?.some((h) => h.pattern === "redirect_only_page");
      const isV2Redirected = screen.app === "apps/web" && FLAG_REDIRECTED_V2_WEB_ROUTES.has(screen.route_or_screen);

      if (cr.error || (cr.httpStatus ?? 0) >= 500 || (cr.pageErrorCount ?? 0) > 0) {
        status = "Broken";
        severity = "Blocker";
        if (cr.error) failed.push("nav_error");
        if ((cr.httpStatus ?? 0) >= 500) failed.push(`http_${cr.httpStatus}`);
        if ((cr.pageErrorCount ?? 0) > 0) failed.push("uncaught_pageerror");
        evidence.push(`role=${cr.role} http=${cr.httpStatus} path=${cr.finalPath} err=${cr.error ?? cr.pageErrors?.[0] ?? "5xx"}`);
      } else if (cr.httpStatus === 404 && cr.resolvedParams) {
        status = "Broken";
        severity = "Major";
        failed.push("http_404_on_concrete_route");
        evidence.push(`role=${cr.role} http=404 at ${cr.crawledPath} (bodyLen=${cr.bodyLength})`);
      } else if (cr.httpStatus === 404 && !cr.resolvedParams) {
        status = "Unverified";
        severity = "None";
        failed.push("dynamic_param_requires_live_record");
        evidence.push(`Dynamic route ${screen.route_or_screen} probed with synthetic sample-id -> HTTP 404 (requires live entity record for full proof)`);
      } else if (api500s.length > 0) {
        status = "Broken";
        severity = "Major";
        failed.push("api_500_failure");
        evidence.push(`role=${cr.role} http=${cr.httpStatus} api500=${api500s.map((a) => `${a.status}:${a.path}`).join(";")}`);
      } else if (isV2Redirected && cr.redirected) {
        status = "Redirect";
        severity = "None";
        evidence.push(`AIVO_AUTH_ENTRY_V2=true redirects legacy route ${screen.route_or_screen} -> ${cr.finalPath} (HTTP ${cr.httpStatus})`);
      } else if (isThinRedirect && cr.redirected) {
        status = "Redirect";
        severity = "None";
        evidence.push(`Thin redirect route ${screen.route_or_screen} -> ${cr.finalPath} (HTTP ${cr.httpStatus})`);
      } else {
        // Rendered HTTP 200 (or 3xx->200) — check for partial defects
        if (screen.app === "apps/web" && screen.route_or_screen === "/assessment/[learnerId]") {
          status = "Broken";
          severity = "Major";
          failed.push("missing_learner_role_guard_renders_error");
          evidence.push("apps/web/src/app/assessment/[learnerId]/page.tsx:31 falls back non-assessor session (including learner) to role='caregiver' instead of redirecting, rendering 'Something went wrong' live");
        } else {
          if (cr.errorMarker) {
            failed.push(`rendered_error_or_placeholder:${cr.errorMarker}`);
          }
          if (api503s.length > 0) {
            failed.push(`unconfigured_local_svc_503:${api503s.map((a) => a.path).slice(0, 3).join("|")}`);
          }
          if (api404s.length > 0 && cr.resolvedParams) {
            failed.push(`api_404:${api404s.map((a) => a.path).slice(0, 3).join("|")}`);
          }
          if ((cr.deadHashLinks ?? 0) > 0) {
            failed.push(`dead_hash_links:${cr.deadHashLinks}`);
          }
          if ((cr.brokenImages ?? 0) > 0) {
            failed.push(`broken_images:${cr.brokenImages}`);
          }
          if (screen.app === "apps/web" && HARDCODED_ENGLISH_ROUTES.has(screen.route_or_screen)) {
            failed.push("hardcoded_english_workspace_copy");
          }
          if (screen.app === "apps/web" && screen.route_or_screen === "/welcome") {
            failed.push("coparent_misrouted_to_welcome_via_clerk_exchange");
          }
          if (screen.app === "apps/web" && screen.route_or_screen === "/signin") {
            failed.push("missing_main_landmark_wcag");
          }

          if (failed.length > 0) {
            status = "Partial";
            if (failed.some((f) => f.startsWith("coparent_misrouted"))) {
              severity = "Blocker";
            } else if (failed.some((f) => f.startsWith("rendered_error_or_placeholder") || f.startsWith("unconfigured_local_svc_503") || f.startsWith("api_404"))) {
              severity = "Major";
            } else {
              severity = "Minor";
            }
            evidence.push(`role=${cr.role} http=${cr.httpStatus} final=${cr.finalPath} bodyLen=${cr.bodyLength} controls=${cr.interactiveCount}`);
          } else {
            status = "Complete";
            severity = "None";
            evidence.push(`role=${cr.role} http=${cr.httpStatus} final=${cr.finalPath} bodyLen=${cr.bodyLength} controls=${cr.interactiveCount} zero 5xx/pageerrors`);
          }
        }
      }
    }
  }

  counts.byStatus[status] = (counts.byStatus[status] ?? 0) + 1;
  counts.bySeverity[severity] = (counts.bySeverity[severity] ?? 0) + 1;
  const appKey = `${screen.app}:${status}`;
  counts.byAppAndStatus[appKey] = (counts.byAppAndStatus[appKey] ?? 0) + 1;

  rows.push([
    screen.app,
    screen.platform,
    screen.route_or_screen,
    rolesStr,
    screen.journey,
    screen.source_branch,
    flagsStr,
    status,
    failed.join(";"),
    evidence.join(" | "),
    severity,
  ]);
}

const header = "app,platform,route_or_screen,roles,journeys,source_branch,feature_flag,status,failed_criteria,evidence,severity";
const csv = [header, ...rows.map((r) => r.map(csvEscape).join(","))].join("\n") + "\n";
fs.writeFileSync(path.join(DOCS, "LEDGER.csv"), csv);
console.log(JSON.stringify({ totalRows: rows.length, ...counts }, null, 2));
