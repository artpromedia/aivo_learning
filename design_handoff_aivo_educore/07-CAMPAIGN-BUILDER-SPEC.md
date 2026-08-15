# Campaign-Builder Specification (10-step flow)

Entry: Campaigns → "New campaign" (also Overview → "New training campaign"). Modal wizard, 1020×700, left step rail (free navigation between steps; validation surfaces at Review, never silently blocks browsing). Draft id assigned at open (TC-2026-015); a draft discards silently, a submission is audited.

## Steps → contract fields
1. **Purpose & model family** — purpose (required ≥8 chars, lands on audit event); family ∈ {educore (shared), educore·iep (stricter cert), specialist-math (optional)}.
2. **Base-model candidate** — only approval=approved_base selectable; rejected/blocked candidates stay visible with reason (msmall: per-tutor floors; mlarge: commercially_blocked). Pin: base revision + weights digest.
3. **Training recipe** — one of 8 (candidate_qlora_screen, continued_pretraining, supervised_fine_tuning, preference_training, distillation, full_parameter_finalist, quantization, evaluation_only). Recipe pins the 14-stage plan run detail reports against.
4. **Dataset manifests** — multi-select; only dataset_approved selectable (DM-IEP-2026-01 disabled while dataset_review). Pin: manifest digests; revocation-impact later names this campaign.
5. **Evaluation suite** — suite version + corpus digest + runtime image + code SHA pinned at launch; superseded suite selectable-with-reason; custom suite blocked pending Responsible AI approval.
6. **GPU profile** — 6 profiles (CPU proof, 1×H100 QLoRA, 1×H100 eval, 4×H100, 4×H200, custom-reviewed[blocked until SRE review]). Shows model memory, precision, sharding, effective batch, ctx. **Estimates only when measured from suite history; otherwise "no measured estimate — backend supplies at queue time". Never an invented completion time.**
7. **Checkpoint policy** — cadence (15 min default / 30 min / 1,000 steps) + retention (last 6 + stage boundaries, 30d post-campaign).
8. **Artifact & storage policy** — bf16+AWQ int4 (default, int4 re-evaluated post-quant) / bf16 only / int4 only (caution: no source retained). Storage fixed to s3://aivo-models/educore/.
9. **Cost guardrails** — USD cap; behavior: auto-cancel at cap, checkpoint retained, approver notified, spend recorded as failed-job cost (precedent TC-2026-013).
10. **Review & approval** — full pin summary; live blocker list; acknowledgment checkbox; "Submit for approval".

## Blocker rules (client mirrors, server enforces)
- purpose < 8 chars · no manifest selected
- recipe=preference_training without DM-SAFE-2026-01
- family=iep without an APPROVED DM-IEP manifest (in-review manifests cannot satisfy)
- cost cap < measured maximum estimate for the profile

## Approval model
Submission ≠ launch: state `awaiting human approval` (0 of 2). Requires ML Platform lead + Release Approver, two distinct humans; requester cannot self-approve (server-enforced). GPU reservation held only after both approvals; then state `queued`. Receipt rendered from server response: campaign id, action campaign.submitted_for_approval, pins (base digest, manifests, suite), reservation state, actor, timestamp, receipt id.

## Roles
Draft/browse: any model-ops read role (read-only sees the flow, Review shows "read-only" note, submit disabled). Submit: ML Platform manage. Approve: the two named approver roles. All mutations audited.

## States
loading (profiles/manifests reads), unavailable (a source read failure disables ONLY its step with reason + retry), blocked (per-option reasons inline), awaiting human approval, success (server-confirmed only).
