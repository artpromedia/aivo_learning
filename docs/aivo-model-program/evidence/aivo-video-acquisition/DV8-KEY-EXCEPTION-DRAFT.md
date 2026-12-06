# Draft: DV8 verification-key exception (superseded)

**Superseded: this exception is not needed.** DV8 uses option 2 in the
[review packet](REVIEW-PACKET.md): signatures are verified on the Vault host
and the evaluation pod receives no key. Kept for the record only.

**Status: not signed or authorized. Do not launch a pod on the basis of this
draft.** The operator reports that Nnamdi Uzokwe and Patrick Ukata personally
approved a temporary key exception. Their separate signed decisions and
confirmation of the precise scope and controls have not yet been recorded.
The existing model-approval signatures do not cover it.

## Proposed scope

- One private, loopback-only DV8 evaluation pod, using the reviewed, signed
  video image and the six artifacts in the [review packet](REVIEW-PACKET.md).
- Temporarily provide the V4 acquisition receipt HMAC key to that pod to
  verify the existing model-approval signatures. Keep it in memory, not in
  the image, repository, command arguments, or persistent volume.
- No public ingress and no production serving. Terminate the pod when the
  evaluation ends or the exception is revoked.
- The signed decision must specify an expiry or maximum duration and any
  additional controls. The existing $100 DV8 budget remains unchanged.

## Risk and required decisions

The same HMAC key can create signatures, not just verify them. Anyone who
copies it may forge other approvals, including after the pod is terminated;
terminating the pod or deleting its in-memory copy cannot undo a leak.
Reviewers must explicitly accept this residual risk and determine the
appropriate incident response if exposure is suspected.

Nnamdi's security decision and Patrick's legal decision must be recorded
separately, with their own signatures over the agreed scope and controls.
Any policy owner authorization required to override the prohibition in the
[template README](../../../../infra/runpod/templates/README.md) is also
required. This draft does not supply or substitute for those decisions.
