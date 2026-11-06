/**
 * New school year: move every learner up one grade (dry run by default).
 *
 *   pnpm --filter @aivo/identity-svc run rollover:school-year            # plan only
 *   pnpm --filter @aivo/identity-svc run rollover:school-year -- --apply # write
 *
 * Options: --apply, --tenant <uuid>, --today YYYY-MM-DD (dry run only),
 * --json. Reads DATABASE_URL and AIVO_SCHOOL_YEAR_START (MM-DD, default
 * 08-01). The logic lives in src/lib/school-year-rollover.ts and the entry
 * point in src/jobs/school-year-rollover.ts, which the image ships as
 * dist/jobs/school-year-rollover.js for the (suspended) CronJob in
 * infra/k8s/base/identity-school-year-rollover.yaml.
 */
import { runRolloverCli } from "../src/jobs/school-year-rollover.js";

runRolloverCli(process.argv.slice(2), {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
  env: process.env,
}).then((code) => process.exit(code));
