# DV8 review packet: security and legal rungs

This packet asks two reviewers to sign the security and legal rungs for the six artifacts the DV8 evaluation loads. A signed security and legal rung (`license_reviewed`) is enough for the worker's `--evaluation-only` mode. Normal serving still needs the educational and release rungs after DV8.

| Reviewer | Rung | Signs |
| --- | --- | --- |
| Nnamdi Uzokwe | security (`metadata_unverified` → `security_reviewed`) | `01-security.draft.json` |
| Patrick Ukata | legal (`security_reviewed` → `license_reviewed`) | `02-legal.draft.json` |

Security signs first. The legal record only applies to a snapshot that is already at `security_reviewed`. The tooling refuses a reviewer who is the acquiring operator (Ofem Ofem) or who already signed another rung of the same snapshot.

## Artifacts

| Slug | Upstream @ revision | Snapshot | Weights digest | Files |
| --- | --- | --- | --- | --- |
| `wan-video` | Wan-AI/Wan2.2-I2V-A14B-Diffusers @ `596658fd9ca6b7b71d5057529bbf319ecbc61d74` | `snap-183cf8c15f73c422` | `sha256:0ff02f1e024ac1187ef516c9357186ecffb41ef35a059704e54a58f35e6a687c` | 42 (126.2 GB) |
| `wan-video-lora-i2v-high` | lightx2v/Wan2.2-Lightning @ `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-24dd46f266eadb23` | `sha256:88bfe115427e4fc71029a4664a3ee4a56970077c79fdb615e3ef88184d28201c` | 2 (1.2 GB) |
| `wan-video-lora-i2v-low` | lightx2v/Wan2.2-Lightning @ `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-799602bbb792c2dc` | `sha256:611bc55fa970045ae64682de54c34b2ea0340062d32b54c1950a47b22cbdc85a` | 2 (1.2 GB) |
| `wan-video-t2v` | Wan-AI/Wan2.2-T2V-A14B-Diffusers @ `5be7df9619b54f4e2667b2755bc6a756675b5cd7` | `snap-d31041695b0dee57` | `sha256:36c82a1d77846181699263ea9702a7a54bd92e60749f8fd5affedaad61e0413e` | 42 (126.2 GB) |
| `wan-video-lora-t2v-high` | lightx2v/Wan2.2-Lightning @ `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-0528bc45119d11b5` | `sha256:366c9b11a3ce496a3ffeccadf64c1f5823b0681b7aef86d741ae06b090afd1d3` | 2 (1.2 GB) |
| `wan-video-lora-t2v-low` | lightx2v/Wan2.2-Lightning @ `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-93b0ba5128791163` | `sha256:246c3c25bace6c9cac3da2eec680c5048c231c1b178691e1961a86629285b40f` | 2 (1.2 GB) |

`wan-video-ti2v` and `longcat-video` are not loaded by DV8 and are not part of this packet.

## Evidence for the security reviewe

- The manifests list safetensors weights and metadata; the base snapshots also contain tokenizer data. No listed pickle-family files (`.bin`, `.pt`, `.pth`, `.ckpt`, `.pkl`) or Python files were present.
- Acquisition re-hashed every file against the signed manifest (`verify`: `verified: true`). The offline check inspected configuration and safetensors headers with sockets disabled; it did not load weights on a GPU. The logs are in [evidence/](evidence/).
- Each snapshot document is signed with the acquisition receipt key V4.
- The worker is designed to load the weights through the Diffusers Wan pipeline. The image was built locally without weights, but its supply-chain signing and GPU qualification are still pending.

### Open decision: verification-key exposure on the worke

The worker verifies each snapshot's ladder with `keyring_from_env()`. That keyring is HMAC-based, so the key that verifies can also sign. The [template README](../../../../infra/runpod/templates/README.md) forbids delivering acquisition signing material to a serving pod. The text workers use the same pattern today, and the ES256 verifier-only design is recorded as not implemented. Choose one before DV8:

1. **Time-boxed V4 exposure for the loopback DV8 pod only.** The reviewer signatures are V4 HMACs, so only V4 can verify them. Stage V4 in the pod's memory (`/dev/shm`) the same way as the DV6 fetch pod, use no public ingress, and terminate the pod when DV8 ends. Accept and record the residual risk that the pod could sign while it runs.
2. **Verify on the operator host.** Verify the ladders on the operator host before the pod starts. The pod gets no key, which needs a small worker change to accept pre-verified, digest-pinned documents.
3. **Block until ES256 verifier-only support lands.**

Record the choice in the security rationale or as a separate signed note.

**Chosen: option 2 (verify on the operator host).** The V4 exception is no
longer requested; the [exception draft](DV8-KEY-EXCEPTION-DRAFT.md) is
superseded. In `--evaluation-only` mode the worker now:

- refuses to start if any `*RECEIPT_KEY*` variable is present, so V4 neve
  reaches the pod;
- loads an approval document only if its SHA-256 matches the pin in
  `AIVO_VIDEO_SNAPSHOT_DOCUMENT_DIGEST` o
  `AIVO_VIDEO_LORA_{HIGH,LOW}_DOCUMENT_DIGEST`;
- rechecks the approval chain's structure (`license_reviewed` or higher) and
  re-hashes every weight file against the signed manifest.

The pins come from `ml/scripts/attest_video_ladders.py`, run where V4 already
lives (the Vault host). It verifies every signature and prints the document
digests; the key is read from stdin and never leaves that host. Normal
(non-evaluation) startup is unchanged and still requires verified signatures.
Nnamdi's security sign-off on this design is still required before launch.

## Evidence for the legal reviewe

- None of these repositories ships a standalone LICENSE file. Each frozen model card declares `license: apache-2.0`. The card digest is in each snapshot's `modelCardDigest` field and in the draft rationale.
- Review basis: the canonical SPDX Apache-2.0 text plus the frozen card. Use is reviewed for the US, UK and EU.
- The LightX2V LoRAs are adapters for the Apache-2.0 Wan 2.2 bases and declare Apache-2.0 themselves.

## How to sign

You need a checkout of `fix/lesson-video-runpod-provisioning`, Python 3.11 with `ml/requirements-dev.txt` installed, and your own copy of the active receipt key `AIVO_TRAINING_RECEIPT_KEY_V4`. Read the key into your shell yourself. Never paste it into chat, a file or a command argument.

1. Open each `approvals/<slug>/0N-<rung>.draft.json`. Read the rationale and edit it so it states your own conclusion. Set `decidedAt` to the current UTC time, for example `2026-12-07T15:00:00Z`.
2. From the repository root, run this once per slug. Use `01-security` for security or `02-legal` for legal:

```bash
read -rs AIVO_TRAINING_RECEIPT_KEY_V4 && export AIVO_TRAINING_RECEIPT_KEY_V4
RUNG=01-security   # or 02-legal
A=docs/aivo-model-program/evidence/aivo-video-acquisition/approvals
for SLUG in wan-video wan-video-lora-i2v-high wan-video-lora-i2v-low \
            wan-video-t2v wan-video-lora-t2v-high wan-video-lora-t2v-low; do
  python3 ml/scripts/sign_approval.py --record "$A/$SLUG/$RUNG.draft.json" \
    --snapshot "$A/$SLUG/00-snapshot.json" --out "$A/$SLUG/$RUNG.json" || break
  python3 ml/scripts/acquire_base_model.py approve --snapshot "$A/$SLUG/00-snapshot.json" \
    --record "$A/$SLUG/$RUNG.json" --out "$A/$SLUG/00-snapshot.json" || break
  python3 ml/scripts/acquire_base_model.py verify-ladder --snapshot "$A/$SLUG/00-snapshot.json" \
    --registry-record "ml/acquisition-candidates/$SLUG.json"
done
unset AIVO_TRAINING_RECEIPT_KEY_V4
```

`sign_approval.py` prints the claim and asks you to confirm before signing. `verify-ladder` should report `security_reviewed` after the security pass and `license_reviewed` after the legal pass, with no issues.

3. Delete the used `.draft.json` files, then commit the signed records and the advanced `00-snapshot.json` files.
