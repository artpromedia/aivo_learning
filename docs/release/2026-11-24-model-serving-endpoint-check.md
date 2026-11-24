# Model-serving endpoint check, 2026-11-24

Purpose: establish what model serving is actually deployed before running the
Homework Helper withholding suite (order C4) and the generated-lesson
evaluation against a live model. This file records the attempts only. It is
not model evidence and it changes no qualification status.

## What was attempted

Read-only requests to the RunPod management API, through the backend session's
authenticated proxy. No pod, endpoint or template was created, started, stopped
or changed, and no inference endpoint was called.

| Time (UTC) | Request | Result |
| --- | --- | --- |
| about 11:33 | `GET rest.runpod.io/v1/endpoints` | HTTP 502, body `upstream request failed` |
| about 11:33 | `GET rest.runpod.io/v1/pods` | HTTP 502, body `upstream request failed` |
| about 11:40 | `GET rest.runpod.io/v1/pods`, `/v1/endpoints` | HTTP 502 both |
| 11:46:53 | `GET rest.runpod.io/v1/pods`, `/v1/endpoints`, `/v1/templates` | HTTP 502 all three, each in under half a second |
| about 11:48 | `GET rest.runpod.io/v1/pods` | HTTP 502 |

In every case the proxy accepted the connection and returned the 502 itself.
The request did not reach a RunPod response that could be read.

## What this does and does not show

- It shows that, from this session, the management API could not be read at
  those times. It says nothing about whether a model is deployed, which
  snapshot is serving, or how it behaves.
- A 502 is evidence about each request, not about the service. The check is to
  be repeated when live model evidence is next called for.

## What a live check still needs

1. A reachable gateway with the snapshot deployed, and its artifact digest.
2. A gateway credential for ai-svc and an authorization record for the run.
3. For the Homework Helper suite: the inputs listed in
   `ml/evals/model-stack-2026-11/homework-helper-heldout/README.md`. Homework
   traffic is declared as real-learner traffic, and the signed serving ceiling
   admits the OmniEdu roles for synthetic traffic only, so an evaluation run
   also needs either the harness's synthetic-traffic declaration to be approved
   or a new signed ceiling verdict.
4. For generated lessons: the steps in
   `docs/runbooks/generated-lesson-pilot.md`.

## Status of live evidence

| Evidence | Status |
| --- | --- |
| Homework Helper withholding suite on the configured model | not run |
| Generated-lesson evaluation and sealed scorecard | not run |
| `aivo.lesson.v1` generation on an approved model | not run |
| Effective staging and production configuration | not inspected; committed source and rendered Helm only |
