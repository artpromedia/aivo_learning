# Credential-exposure report — learner PIN digits in Mobile E2E job logs

**Incident class:** credential exposure (CI log disclosure) · **Severity:** P0
**Credential:** the staging E2E learner sign-in PIN (repository secret `MAESTRO_LEARNER_PIN`)
**Status:** contained in code (this branch) · **ROTATION OUTSTANDING — requires an authorized maintainer** (see §5)

This report deliberately never repeats an exposed value. No digit of the PIN
appears anywhere in this document, in the remediation code, or in its tests.

## 1. What was exposed, and how

`mobile-e2e.yml` derived the four PIN-pad digit variables from the single
`MAESTRO_LEARNER_PIN` secret **in shell** and appended them to `$GITHUB_ENV`:

```
echo "MAESTRO_LEARNER_PIN_D1=${MAESTRO_LEARNER_PIN:0:1}"   # …D2..D4 likewise
} >> "$GITHUB_ENV"
```

GitHub Actions echoes every `GITHUB_ENV`-accumulated variable into the `env:`
header of **every later step's log group** in that job. The full PIN was
registered with `::add-mask::`, so `MAESTRO_LEARNER_PIN` printed as `***` —
but the four **one-character digit values were never masked** (masking single
characters corrupts unrelated output, which is exactly why the old
one-character digit secrets were retired). The result, verbatim in the logs
(values elided here):

```
MAESTRO_LEARNER_PIN: ***
MAESTRO_LEARNER_PIN_D1: <digit>
MAESTRO_LEARNER_PIN_D2: <digit>
MAESTRO_LEARNER_PIN_D3: <digit>
MAESTRO_LEARNER_PIN_D4: <digit>
```

The digits appear **in order**, so the full PIN is trivially reconstructable
by anyone able to read the job log.

## 2. Affected runs and jobs

- **Confirmed by direct log inspection:** run **33433327407**
  (post-deploy lane for release `74f74879fb77de2316f9446d614751b0090b1cbd`,
  2026-08-31). The ordered digit values appear in clear text in the env
  headers of at least: `android-e2e (shard 3)`'s failure-evidence step,
  `ios-e2e (shard 1)` and `ios-e2e (shard 2)`'s Maestro/scrub/upload steps —
  and structurally in **every step after the derive step of every job that
  ran it** (`seed-preflight`, all `android-e2e` shards, `android-device-e2e`,
  all `ios-e2e` shards, `ios-device-e2e`).
- **Structurally affected:** every run of `mobile-e2e.yml` since the
  derive-and-split step landed (the "gap F" change that replaced the
  one-character digit secrets). Every lane — PR, post-deploy, nightly,
  dispatch — ran the same derive step. Treat the current PIN as exposed for
  that entire window.

## 3. Where the exposed material is retained

| Location | Retention | Notes |
|---|---|---|
| GitHub Actions **job logs** of every affected run | 90 days (default) from each run | The primary exposure surface; readable by anyone with Actions read access to the repository. |
| **Maestro debug artifacts** (`maestro-*-debug-*`) | 7 days | Maestro embeds the child process env in `commands-*.json` and logs typed text (`Inputting text: <digit>`) in `maestro.log`. The pre-upload scrub only replaced values ≥ 4 characters, so single-digit values survived in these artifacts until natural expiry. |
| Shard result artifacts (`maestro-*-shard*`) | 30 days | Journals/JUnit only — no env dump; failure messages carry assertion text, not credentials. Low risk, listed for completeness. |
| Any operator-downloaded copies of the above | indefinite | Cannot be centrally expired; covered by the rotation action. |

## 4. Blast-radius assessment

The PIN authenticates the **synthetic staging learner** (`learner.alpha` /
"Alpha E2E") through identity-svc's PIN login, scoped to the E2E fixture
tenant on `staging.aivolearning.com`. It grants no production access and
touches no real family's data. The realistic abuse is a repository-read
insider signing in as the fixture learner on staging (and burning
identity-svc's brute-force budget for that learner). Severity is P0 because
the *mechanism* — secrets material republished unmasked in logs — is
categorical, not because of this credential's individual reach.

## 5. Required rotation and retention actions — **authorized maintainer**

The credential is **NOT remediated until rotation is performed**. This
branch neither reads nor writes repository secrets, so these are recorded as
the authorized outstanding actions (acceptance #1):

1. **Rotate the PIN**: set repository secret `MAESTRO_LEARNER_PIN` to a new
   random four-digit value (Settings → Secrets and variables → Actions). No
   staging-side manual step is needed: the next protected run's controller
   `converge` writes the configured PIN through the guardian PIN route
   unconditionally (the route upserts and resets lockout counters), so the
   learner credential re-arms itself on the first run after rotation.
2. **Delete the job logs** of affected `mobile-e2e.yml` runs (at minimum
   run 33433327407 and the runs since the derive step landed):
   `DELETE /repos/{owner}/{repo}/actions/runs/{run_id}/logs`.
3. **Delete lingering debug artifacts** early rather than waiting out the
   7-day expiry: `DELETE /repos/{owner}/{repo}/actions/artifacts/{id}` for
   the `maestro-*-debug-*` artifacts of affected runs.
4. Confirm no other system consumed the exposed PIN (it is read only by
   `mobile-e2e.yml` and the fixture controller; nothing else references the
   secret in this repository).

## 6. Remediation shipped in this change (code)

- **Secure PIN transport** (`scripts/ci/run-maestro-with-secure-pin.mjs`):
  the only path from the secret to the digit variables. Digits are derived in
  process memory and exist **only in the spawned Maestro child's
  environment**; the full PIN is stripped from the child; env-dumping
  commands/flags and shell xtrace are refused; the diagnostic child-env
  listing redacts every sensitive name; the child's exit status is preserved.
  Eleven unit tests prove redaction end-to-end.
- **All five shell derive-and-split steps removed** from `mobile-e2e.yml`;
  no PIN material is written toward `$GITHUB_ENV` anywhere.
- **Key-aware artifact scrub**: the pre-upload scrub now redacts
  `MAESTRO_LEARNER_PIN*` entries **by key** (safe for one-character values)
  in JSON and env-format text, plus single-digit `Inputting text` trace
  lines.
- **Regression gate** (`scripts/ci/check-pin-exposure.mjs`):
  - `--source` runs in the plan job's harness self-test and fails the run on
    any reintroduction of the incident shapes (substring expansion of the
    PIN, digit writes toward `GITHUB_ENV`, digit env mappings, echoed PIN);
  - `--artifacts` runs after every scrub, before every upload, and fails the
    job if any PIN material survives in the outgoing evidence.
  Deliberately **not** `::add-mask::` on individual digits: masking
  one-character values suppresses unrelated log output and leaves the unsafe
  architecture in place.

## 7. Verification

- `node scripts/ci/check-pin-exposure.mjs --source .` — clean on this branch
  (it flags the parent commit's workflow with all three incident shapes).
- `node --test scripts/ci/__tests__/run-maestro-with-secure-pin.test.mjs` —
  11/11: digits only in the child env, nothing on the wrapper's streams,
  malformed values refused without echo, env-dump refusal, exit-status
  preservation, diagnostic redaction.
- `node --test scripts/ci/__tests__/check-pin-exposure.test.mjs` — 6/6: the
  exact incident block is caught; the healthy post-fix shape passes; artifact
  scanning catches live digit keys, full-PIN keys, typed-digit traces, and
  the literal PIN, and passes a scrubbed tree.
