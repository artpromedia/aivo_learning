# aivo-video DV6 acquisition evidence

This folder holds the DV6 acquisition from 2026-12-06. It ran on the RunPod fetch pod `aivo-video-fetch-dv6` (`r7b5l17bw2pulr`, US-KS-2, terminated after the run) against the `aivo-snapshot-store` network volume. The cache root was `/workspace/model-cache`.

- `approvals/<slug>/00-snapshot.json` contains the signed base snapshot (training-receipt key V4, `approvalState: metadata_unverified`). Each snapshot records `capturedByCommit` `60d21e5604e1793bdfc18392f35d7f0e5d5b7dba`.
- `evidence/<slug>.acquire.json`, `.verify.json` and `.verify-offline.json` are the outputs of `ml/scripts/acquire_base_model.py`. All eight acquisitions completed, `verify` returned `verified: true` and `verify-offline` returned `PASS` with the network probe refused.
- `evidence/acquisition-env.txt` lists the pinned hub libraries installed in `/opt/aivo-video-venv` on the pod.
- `evidence/dv6.log` and `evidence/start-status` hold the run log.
- `evidence/failed-1422-missing-hub/` holds the first attempt, which failed before any download because `huggingface_hub` was missing from the pod image.

The pod image was `runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404`. Snapshots record `containerDigest: not-recorded:bare-host-run`. The pod was created directly rather than through the funded supervisor because the deployed supervisor release lacks `runtimeKind: video`. Its provider cost was about $1.13 against the $100 cap.

No credentials are stored here. The HF token and receipt key existed only in process memory and in `/dev/shm` on the pod.
