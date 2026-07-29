/**
 * GEN-ED Curriculum Alignment — malware scanning verdicts from the REAL
 * clamd daemon over the INSTREAM protocol (services/family-svc/src/lib/
 * curriculum-storage.ts scanForMalware).
 *
 * Scanner-gated: the live verdict tests run only when CLAMAV_HOST points at
 * a running clamd (same env contract as assessment-svc av-scan). Locally:
 *   apt install clamav-daemon && freshclam && clamd   # TCPSocket 3310
 *   CLAMAV_HOST=127.0.0.1 pnpm --filter @aivo/family-svc test
 * In compose: `--profile av` starts clamav/clamav:stable_base (see
 * docker-compose.e2e.yml) and family-svc gets CLAMAV_HOST=clamav.
 *
 * The "unavailable" tests always run — no scanner configured or scanner
 * unreachable must degrade honestly, never claim "clean".
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { scanForMalware } from "../src/lib/curriculum-storage.js";

const LIVE = !!process.env.CLAMAV_HOST;

// EICAR test string (eicar.org) assembled from parts so this source file's
// own bytes never contain the contiguous signature (keeps dev-machine AV
// from flagging the repo checkout).
const EICAR =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS" + "-TEST-FILE!$H+H*";

test("no scanner configured → unavailable (never claims clean)", async () => {
  const savedHost = process.env.CLAMAV_HOST;
  delete process.env.CLAMAV_HOST;
  try {
    assert.equal(await scanForMalware(Buffer.from("plain text")), "unavailable");
  } finally {
    if (savedHost !== undefined) process.env.CLAMAV_HOST = savedHost;
  }
});

test("unreachable scanner → unavailable (fail-honest, not fail-clean)", async () => {
  const savedHost = process.env.CLAMAV_HOST;
  const savedPort = process.env.CLAMAV_PORT;
  process.env.CLAMAV_HOST = "127.0.0.1";
  process.env.CLAMAV_PORT = "1"; // nothing listens here
  try {
    assert.equal(await scanForMalware(Buffer.from("plain text")), "unavailable");
  } finally {
    if (savedHost !== undefined) process.env.CLAMAV_HOST = savedHost;
    else delete process.env.CLAMAV_HOST;
    if (savedPort !== undefined) process.env.CLAMAV_PORT = savedPort;
    else delete process.env.CLAMAV_PORT;
  }
});

test("live clamd: EICAR test file → infected", { skip: !LIVE }, async () => {
  assert.equal(await scanForMalware(Buffer.from(EICAR, "ascii")), "infected");
});

test("live clamd: clean document → clean", { skip: !LIVE }, async () => {
  const body = Buffer.from(
    "%PDF-1.4\nWeek 1: Fractions and decimals.\nWeek 2: Ratios.\n%%EOF\n",
    "utf8",
  );
  assert.equal(await scanForMalware(body), "clean");
});

test("live clamd: multi-chunk stream (1 MiB) → clean", { skip: !LIVE }, async () => {
  // Larger than a single TCP segment so the INSTREAM chunk framing is
  // exercised with a realistic syllabus-scan payload size.
  assert.equal(await scanForMalware(Buffer.alloc(1024 * 1024, 0x41)), "clean");
});
