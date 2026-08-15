# AIVO EduCore — Base-Model Approval Plan

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companion: [OPEN_WEIGHT_STRATEGY.md](OPEN_WEIGHT_STRATEGY.md) (why these
  candidates), [GAP_LEDGER.md](GAP_LEDGER.md) (EP rows cited below).
- **No candidate is registered, no approval exists, no revision or digest is
  known.** The registry has zero rows (CURRENT_STATE_AUDIT §1) and this
  document deliberately contains **no HF revision hashes and no weight
  digests** — inventing them would violate rule 30. Real values enter the
  registry only through an operator run of the acquisition CLI
  (blocked-external — EP-8/EP-X1).

## 1. Current machinery vs planned machinery

Verified current (executable at the audited base):

- Table `base_model_registry`
  (`packages/db/drizzle/0214_model_training_governance.sql:158-178`): model_ref
  (unique), display_name, weights_digest, license_identifier, terms jsonb,
  provenance jsonb, status default `'candidate'`, evaluation_report(+digest),
  approved_by/at, rejection_reason, created_by. **Zero rows.**
- Lifecycle in service code: register → `candidate`
  (`services/model-serving-svc/src/model_serving_svc/routes/model_program.py:808-855`),
  evaluation recording → `evaluating` (`model_program.py:859-911`; requires an
  `evaluationReport` object and a well-formed `sha256:` weights digest,
  `model_program.py:869-875`), decision → `approved | rejected`
  (`model_program.py:915-977`). Approval refuses without evaluating-status,
  weights digest, and evaluation report; rejection requires a reason
  (`model_program.py:940-949`).
- Two-person rule: `two-person-rule:approver-must-differ-from-registrar`
  (`model_program.py:948`).
- Consumer gate: `APPROVED_BASE_MODELS` is empty and Track-A validation rejects
  everything (`ml/src/aivo_ml/training/config.py:32,170-178`).

Verified absent (CURRENT_STATE_AUDIT §1 "Base-model registry", §3): columns for
tokenizer/config/model-card/license-text digests, typed license flags,
restrictions (attribution, naming, geographic, field-of-use, scale), approval
expiration, security review, compatibility report, revocation, immutable
decision history (single mutable row, updated in place); any acquisition
tooling; any weight-loading code.

Planned (this program): registry extension (EP-2), lifecycle states below
(EP-1/EP-2), acquisition CLI (EP-5/EP-8), adapters and refusal proofs (EP-6),
per-candidate legal decisions (**blocked-external** — EP-9/EP-X2).

## 2. Candidate lifecycle — planned (this program)

```
candidate ──▶ metadata_unverified ──▶ terms_review ──▶ security_review ──▶ evaluating ──▶ approved_base
                                          │                  │                 │              │
                                          ├──▶ rejected      ├──▶ rejected     ├──▶ rejected   ├──▶ revoked
                                          └──▶ commercially_blocked (re-enterable on recorded agreement)
```

| State | Meaning |
|---|---|
| `candidate` | Named intent only. A seed spec (id, official source, family role) exists; nothing fetched, nothing trusted. |
| `metadata_unverified` | The default resting state after seeding. No official metadata has been captured by an operator; every field that could carry a revision or digest is empty. **A candidate cannot leave this state by software alone** (blocked-external — EP-X1). |
| `terms_review` | Official metadata captured (§3 row T). Legal review of license text, AUP, and restrictions is in progress. |
| `security_review` | Terms cleared. Security review of the checkpoint and its loading posture in progress (§3 row S). |
| `evaluating` | Terms + security cleared. Compatibility report and candidate evaluation (QLoRA screen under recipe `candidate_qlora_screen`) in progress. |
| `approved_base` | Two-person approval recorded against one pinned revision + digest set, with expiration (§5). The only state Track A may consume. |
| `rejected` | Terminal for that (candidate, revision) with a recorded reason. A new revision restarts from `metadata_unverified`. |
| `commercially_blocked` | Terms review found commercial use barred or unresolved (EduChat default). Evaluation-only use may be separately authorized; training/serving use is refused. Exit only by recording a commercial agreement, which re-enters `terms_review`. |
| `revoked` | Post-approval withdrawal (§6). Never deleted; the row and its history remain. |

Transitions are append-only decision records (planned — the current single
mutable row is a named gap, CURRENT_STATE_AUDIT §1). No transition is
automatic; every arrow above is a human act with recorded actor and evidence.

## 3. Evidence required per transition — planned (this program)

| # | Transition | Required evidence (all content-addressed where applicable) |
|---|---|---|
| M | seed → `metadata_unverified` | Seed spec: canonical id, provider (must be on the provider allowlist), family role (general / specialist / restricted-reference). Nothing else — emphatically no revision. |
| T | → `terms_review` | Operator acquisition-CLI run against the **official** source: pinned immutable revision; official model card (bytes + digest); full license text digest; AUP digest where the license references one (Llama); provenance record (URLs, fetch timestamps, operator identity); per-file digests for weights, tokenizer, and config files. Quota-bounded HTTPS fetch, content-addressed cache, fetch receipt (CLI planned — EP-5). |
| S | → `security_review` | Legal sign-off on T evidence, plus: recorded determinations for commercial use, derivative creation, redistribution, output-training, attribution/naming/field-of-use/scale restrictions (typed terms, not prose). |
| E | → `evaluating` | Security review record: `trust_remote_code` posture (**default false**; any model requiring remote code needs a separate security review, a pinned code revision, vendored/isolated code, and no unrestricted network — pinned decision); weight-format check (safetensors expected; pickle formats need explicit justification); scanner results over repo files; digest re-verification against T. |
| A | → `approved_base` | Compatibility report (tokenizer/architecture/chat-template/context-length vs AIVO adapters and serving plan) + candidate evaluation report from a `candidate_qlora_screen` run with hard gates, `not_run` blocking (blocked-external for real runs — GPU, EP-X5) + two named approvals (§4) + expiration date. |
| R | any → `rejected` | Written reason (already enforced for the current decision route, `model_program.py:944-945`). |
| B | `terms_review` → `commercially_blocked` | Legal determination naming the blocking term. Exit requires a recorded commercial agreement (id + digest of the agreement record). |
| V | `approved_base` → `revoked` | §6. |

Digest discipline everywhere follows the existing convention: `sha256:` +
64 hex, validated as in `model_program.py:869-871`.

## 4. Who approves

- **Two-person rule, structurally enforced**: the approver must differ from the
  registrar (current code: `model_program.py:948`; campaign approval already
  has the analogous check at `model_program.py:680` and a DB CHECK,
  CURRENT_STATE_AUDIT §2.1).
- Planned role split (this program): transition T is any credentialed operator;
  S requires **Legal & Compliance**; E requires **Security**; A requires one
  Legal/Compliance-or-Security reviewer **plus** one platform-engineering
  owner, neither of whom performed the acquisition run. Roles are recorded on
  the decision record. These human reviews are **blocked-external** (EP-X2) —
  the registry can represent the states but decisions cannot be manufactured
  in-repo (GAP_LEDGER EP-9).
- Apache-2.0 does **not** waive review: Qwen3 and Mistral still require the
  full T→A chain and AIVO human approval (doctrine: open weight ≠ approved,
  OPEN_WEIGHT_STRATEGY.md §9).

## 5. Approval expiration and re-review

- Every `approved_base` record carries an expiration (planned default: 12
  months). Expiration does not stop already-RUNNING campaigns; it blocks
  **new** campaign approvals against the base until re-review.
- Re-review re-verifies: license text digest unchanged at the pinned revision
  (upstream relicensing happens), AUP changes, new security advisories against
  the checkpoint or its loader, and whether the pinned revision is still the
  one being consumed. Re-approval is a fresh two-person decision appended to
  history — never an edit of the old record.
- Approval binds **one revision + digest set**. A new upstream revision is a
  new candidate lifecycle from `metadata_unverified`, not an amendment.

## 6. Revocation semantics

Revocation exists for: license withdrawal or adverse legal determination,
security findings (poisoned/backdoored weights, loader vulnerability), or
integrity failure (digest mismatch discovered anywhere downstream).

- Revocation is append-only: state → `revoked` with reason, actor, timestamp;
  the approval history remains readable.
- **Downstream flagging is mandatory and mechanical**, via the permanent
  lineage obligation (OPEN_WEIGHT_STRATEGY.md §7): every campaign whose
  lineage names the revoked base is flagged; every artifact, binding, and
  descendant (quantized, distilled) inherits the flag.
- Flag ≠ automatic un-deploy. A flag opens a mandatory human disposition per
  artifact — continue (with recorded justification), freeze promotions, or
  roll back via the existing one-call rollback (CURRENT_STATE_AUDIT §2.3).
  Legal-basis revocations bias to freeze; security revocations bias to
  rollback. No new campaign may name a revoked base, ever.
- All of this is planned (this program); today revocation is unrepresentable
  (CURRENT_STATE_AUDIT §1 "Base-model registry").

## 7. Per-candidate review notes (the six named candidates)

Nothing below asserts a license fact as verified. Each row lists what the
terms_review must confirm from the captured license text at the pinned
revision. Revisions/digests: none exist; all six are blocked at
`metadata_unverified` pending an operator run (EP-X1).

**meta-llama/Llama-3.1-8B-Instruct — custom license; mandatory legal review.**
Under the "Llama 3.1 Community License", counsel must verify at minimum:
(i) the **700M MAU clause** — the license grant is conditional; an entity whose
products/services exceeded 700 million monthly active users on the release date
must request a separate license from Meta. AIVO is far below this today, but
the determination (including how the clause reads for AIVO's institutional
customers) must be recorded, not assumed. (ii) The **"Built with Llama"**
display requirement and the requirement to include **"Llama"** at the beginning
of the name of any distributed derivative AI model — directly in tension with
serving the artifact as `aivo-educore`; counsel must determine whether
internal-only serving triggers the naming/display obligations and what the
model card must state either way. (iii) The **Llama 3.1 Acceptable Use Policy**
(incorporated by reference; digest captured at row T) — reviewed specifically
against AIVO's minors-focused education context. (iv) Attribution/notice-file
obligations and any restrictions on using outputs to improve non-Llama models.
Approval, if any, records the resolution of each item.

**Qwen/Qwen3-8B — expected Apache-2.0; verify per-repo.** Terms review
confirms the LICENSE file at the pinned revision is Apache-2.0, captures its
digest, and records NOTICE-preservation obligations. Standard AIVO human
approval still required (§4).

**mistralai/Mistral-7B-Instruct-v0.3 — expected Apache-2.0; verify per-repo.**
Same procedure as Qwen3. Compatibility review notes: tokenizer (v3) and
sliding-window attention behavior vs the serving plan belong in the
compatibility report, not assumed.

**Qwen/Qwen2.5-Math-7B-Instruct and Qwen/Qwen2.5-Coder-7B-Instruct — license
MUST be verified per-repo; do not assert.** The Qwen2.5 family is not
uniformly licensed: some repos are Apache-2.0 while other size variants have
shipped under Qwen-specific research/custom licenses. No approval note may say
"Qwen2.5 is Apache-2.0"; the only acceptable evidence is the LICENSE file of
the exact repo at the pinned revision, captured with digest. Both are
specialist candidates (aivo-math / aivo-code respectively): their approval
scope is limited to specialist campaigns and they are never on the educore or
IEP-Agent path (OPEN_WEIGHT_STRATEGY.md §6).

**EduChat — restricted reference; `commercially_blocked` by default.** Enters
terms_review only to record the block: no commercial training or serving use
unless a commercial agreement is recorded (transition B, §3). Permissible use
before that, if separately authorized, is evaluation-only comparison under a
pinned revision — never a training input, never a serving artifact. Its repo
composition (weights, licenses, any remote code) is verified per-repo at row T
like every other candidate.

## 8. Registration procedure (acquisition CLI) — planned (this program)

No acquisition code exists at the audited base (CURRENT_STATE_AUDIT §3.1; the
`ml/src/aivo_ml/acquisition/` package is EP-5, in-flight on this branch).
Procedure once landed:

1. **Seed** (offline, in-repo): candidate seed specs for the six candidates
   with id, provider, family role — status `candidate` → `metadata_unverified`.
   No revision fields exist to fill.
2. **Operator run** (blocked-external — credentialed network egress):
   `aivo-ml acquire <candidate-id>` resolves the official repo through the
   provider allowlist over HTTPS, pins the current immutable revision, fetches
   model card + license + AUP + config + tokenizer (+ weights when instructed),
   writes everything to a content-addressed cache with per-file sha256, and
   emits a fetch receipt. `trust_remote_code` is hard-false; quota limits
   bound the fetch; a digest mismatch on re-fetch aborts.
3. **Register**: the CLI posts the captured evidence to the registry
   (extending the current `register_base_model_candidate` route,
   `model_program.py:808`), populating T-row evidence and advancing
   `metadata_unverified` → `terms_review`.
4. Humans take over: §3 rows S/E/A, §4 approvers. Software cannot advance any
   further state.
5. Only after `approved_base` does the base become consumable — by populating
   the Track-A gate that today rejects everything
   (`ml/src/aivo_ml/training/config.py:32,170-178`), from registry state,
   never by hand-editing the dict.

**Rule 30 note.** Until step 2 has actually run, every statement anywhere in
this repo about these candidates' revisions, digests, sizes-on-disk, or
license file contents is unverified. This plan contains none, and reviews must
reject any PR that introduces one without a fetch receipt.
