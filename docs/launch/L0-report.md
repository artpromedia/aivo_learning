# L0 report: launch register, gates and current status

- **Packet:** L0 (read-only).
- **Audited tree:** `main` at `e636cec9e95f67517d6c447fe5fba9c9f491a362`. The prompt pack named `eab26ef0`. The two commits since then touch only homepage marketing code and its e2e test, so no finding depends on them.
- **Date:** 2026-11-03.

## What changed

- **Product code:** none.
- **Configuration:** none.
- **Migrations:** none.
- **New documents:**
  - `docs/launch/launch-register.md`: 61 rows, the certificate mapping and the open decisions.
  - `docs/launch/launch-gates.md`: Stage 1, 2 and 3 criteria, and the proposed machine-checkable form.
  - This report.
- **Rollback:** delete `docs/launch/`.

## Method

I re-checked each finding the L1 to L10 packets state, at `e636cec9`, and recorded file and line evidence for each one. I ran four read-only searches in parallel, one per group of packets. I then re-read the lines behind the highest-stakes rows myself:

- LG-01, the safety pattern;
- LG-05, the moderator address default, and its absence from the credential matrix;
- LG-09, the client-chosen consent method;
- LG-10, family-svc consent;
- LG-19, the legacy model chain, which no route calls;
- LG-20, the IEP prompt;
- LG-26, pack selection;
- LG-28, silent repeat;
- LG-41, the restore claim;
- LG-45, the requirements hash;
- LG-53, the listing copy.

I read open PR state from GitHub. I ran no tests, because L0 changes no code. The commands in launch-gates.md were checked for existence, not run.

## Limits of this register

1. **`AIVO-PLATFORM-GAPS-REVIEW.md` was not attached to this session.** It is not in the repository, and a Drive search found nothing. I verified the findings as the packet texts state them. Any finding that appears only in the review is not in this register. When the review is supplied, its findings should be added as new `LG` rows, or mapped to existing ones.
2. I did not re-verify the 106 rows of the October red-team register (`docs/launch-redteam-2026-10-27/02-gap-register.md`). Where a row overlaps, the RT column names it. Change records exist in `docs/launch-redteam-2026-10-27/changes/` for these prompts:
   - B01 to B06, B13, B21, B23 and B24
   - BX01 to BX11
   - IX01 to IX04
   
   No change record exists for B07 to B12 or B14 to B20. Those cover:
   - DSAR fan-out
   - self-hosted inference and consent
   - AI output safety
   - cost controls
   - identity hardening
   - impersonation
   - database capacity
   - billing refunds
   - event delivery
   - operations, alerts and backups
   - supply chain
   - test lanes
   - retention
   
   Their gaps should be treated as open until someone checks them.
3. The production certificate's candidate, `e940c7a6`, is not in this clone's history (the clone is shallow), so I could not compare it with HEAD.

## Findings that change the plan

- **LG-03.** Three typed chat channels are screened, but only by the narrow pattern of LG-01. Voice transcripts, free-text answers and portfolio text are not screened at all. Speech Buddy has a stronger, separate engine that L1 could reuse as a starting point.
- **LG-19.** The hosted multi-vendor model chain and the hosted speech-to-text chain are now unreachable from routes. What remains is configuration-reachable:
  - Speech Buddy Whisper;
  - Google Vision OCR in homework-svc;
  - one operator-enabled Anthropic fallback.
  
  L3 is smaller than its packet text implies.
- **LG-23.** A parent view and delete for tutor-agent memories already exists on web and mobile. L4 needs to confirm it covers every memory store.
- **LG-25.** Responsible-AI guardrails are forced on in production by the configmap and a boot check. One question is left for the owner (N2).
- **LG-33.** The recommended D6 cell, English and math grades 3 to 8, is mostly unauthored:
  - writing has no authored lesson at any grade;
  - reading has grades K to 3 only;
  - math is missing grades 5, 7 and 8.
- **LG-41 (new).** The public claim "Restore jobs run on a schedule" is marked `verified`. But the restore CronJob is installed suspended, and no restore receipt exists.
- **LG-45 (new).** The certificate requirements file changed (sha256 `013da0e5…` to `a74434a2…`) while keeping its version label `2026-09-24.int`. It gained three conditions. The 2026-09-24 certificate therefore no longer describes the current requirements.
- **LG-53.** Both store listings still say "Focus & devices". The scope gate misses it, because it searches only for "AIVO Focus" and "Focus Center".
- **D4 conflict.** L3 asks to add Google and OpenAI to the registry "as fallback models". The owner decided on 2026-10-25 that Aivo runs only its own models and should wind those vendors down (red-team D-01). The registry still lists Anthropic as active and verified, and RunPod is absent. Before L3 starts, the owner and counsel should confirm which of these is current.

## Operator steps

None for L0.

## Next

L1, L2 and L3 can start from this register. Each packet updates its rows and the status column. Before L7 builds the stage evaluator in launch-gates.md section 5, the owner should answer N3 to N5. Those answers decide which conditions Stage 1 contains.
