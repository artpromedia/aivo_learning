"""Resolve a container image reference to an immutable registry digest
(CC-02 §5 / CC-03).

A tag is mutable; only a ``sha256:`` manifest digest confirmed by the
registry is evidence. The gate is therefore FAIL-CLOSED on the REFERENCE
too: the resolver returns ``PASS`` only when the reference itself carries
a digest AND the registry confirms that exact digest. A bare repository
(implicit ``latest``) or a tag-only reference is resolved for the
operator's convenience but recorded ``HOLD`` — the digest it resolves to
today says nothing about what the Pod runs. ``:latest`` is refused
outright (``FAIL``). The resolver tries the registry tools in order
(``crane``, ``skopeo``, ``docker buildx imagetools``); with none present —
or with no registry access — the result is BLOCKED_REAL_ENV carrying the
exact operator commands, never an invented digest.

:func:`pod_record_cross_check` closes the last gap: on a Pod, the digest
the reference names must equal the digest the CONTROL PLANE reports for
the running Pod (``runpod-pod-qualification.redacted.json``); without a
measured Pod record the image gate cannot pass. Stdlib-only.
"""

from __future__ import annotations

import re
from typing import Any

from aivo_runpod.probe import CommandResult, CommandRunner

_DIGEST_RE = re.compile(r"sha256:[0-9a-f]{64}")
_PINNED_REF_RE = re.compile(r"@sha256:[0-9a-f]{64}$")
#: The all-zero digest is a PLACEHOLDER pin: syntactically a digest, but an
#: image that cannot exist. A Dockerfile still carrying it is HOLD (the
#: operator has not substituted the reviewed base digest), never clean.
PLACEHOLDER_DIGEST = "sha256:" + "0" * 64
POSTURE_PLACEHOLDER_ISSUE = "base-image-placeholder-digest"


def tool_commands(ref: str) -> list[list[str]]:
    return [
        ["crane", "digest", ref],
        ["skopeo", "inspect", "--format", "{{.Digest}}", f"docker://{ref}"],
        ["docker", "buildx", "imagetools", "inspect", ref, "--format", "{{.Manifest.Digest}}"],
    ]


def operator_commands(ref: str) -> list[str]:
    return [" ".join(argv) for argv in tool_commands(ref)]


def is_digest_pinned(ref: str) -> bool:
    """True only for ``<repository>@sha256:<64 hex>`` (no tag, no bare repo)."""
    return bool(_PINNED_REF_RE.search((ref or "").strip()))


#: Static posture every AIVO Dockerfile must show (mirrors
#: scripts/ci/check-model-serving-manifests.mjs scanDockerfile, extended for
#: the training image; the digest rule here is STRICTER — it must sit on a
#: FROM/ARG line, where the JS mirror still accepts the substring anywhere).
def dockerfile_posture(text: str, require_offline: bool = True) -> list[str]:
    """Issue list over a Dockerfile's text; empty = posture holds."""
    issues: list[str] = []
    # The pin must sit on a FROM/ARG line itself: a `@sha256:` mentioned in
    # a header comment (the build recipe) never counts as pinning the base.
    if not re.search(r"^(FROM|ARG)\s+[^\n#]*@sha256:[0-9a-f]{64}\b", text, re.M):
        issues.append("base-image-not-pinned-by-digest")
    # `latest` through an ARG indirection (ARG X=img:latest / FROM ${X}) is
    # the same mutable pin, so ARG lines are scanned too.
    if re.search(r"^(FROM|ARG)\s+[^\n#]*:latest\b", text, re.M):
        issues.append("latest-base-image-tag")
    if re.search(r"^(FROM|ARG)\s+[^\n#]*@" + re.escape(PLACEHOLDER_DIGEST) + r"\b", text, re.M):
        issues.append(POSTURE_PLACEHOLDER_ISSUE)
    for line in text.splitlines():
        if not re.search(r"\b(openssh|sshd)\b", line, re.I):
            continue
        if re.search(r"(^|\s)!\s*command\s+-v", line):
            continue  # absence assertion, not an install
        if line.lstrip().startswith("#"):
            continue
        issues.append("ssh-daemon-in-runtime-layer")
    if not re.search(r"^USER\s+10001", text, re.M):
        issues.append("runtime-user-not-10001")
    if re.search(r"^\s*ADD\s+https?://", text, re.M) or re.search(r"curl[^\n]*\|\s*(ba)?sh", text):
        issues.append("remote-script-execution-at-build")
    if re.search(r"pip\s+install[^\n]*(git\+|@main|@master)", text):
        issues.append("dependency-from-mutable-branch")
    if require_offline:
        for env in ("HF_HUB_OFFLINE=1", "TRANSFORMERS_OFFLINE=1"):
            if env not in text:
                issues.append(f"offline-env-missing:{env.split('=')[0]}")
        if "AIVO_TRUST_REMOTE_CODE=0" not in text:
            issues.append("trust-remote-code-not-disabled")
    return issues


def posture_status(issues: list[str]) -> str:
    """``PASS`` when clean; ``HOLD`` when the ONLY issue is the placeholder
    base digest (buildable once the operator pins the reviewed base);
    ``FAIL`` for anything else."""
    if not issues:
        return "PASS"
    if set(issues) == {POSTURE_PLACEHOLDER_ISSUE}:
        return "HOLD"
    return "FAIL"


def resolve_image_digest(ref: str, runner: CommandRunner) -> dict[str, Any]:
    """{ref, digest|None, method, status, referenceDigest, referencePinned,
    operatorCommands, reasons}.

    Status rule (fail-closed):
      * ``FAIL`` — empty ref, ``:latest``, registry output without a digest,
        or a registry digest that differs from the reference's digest;
      * ``PASS`` — the reference is digest-pinned AND the registry confirms
        that digest;
      * ``HOLD`` — the registry answered but the reference carries no
        digest (bare repository or tag): the resolved digest is recorded
        so the operator can re-run with the pinned reference;
      * ``BLOCKED_REAL_ENV`` — no registry tool could answer.
    """
    ref = (ref or "").strip()
    pinned = is_digest_pinned(ref)
    result: dict[str, Any] = {
        "kind": "image-digest-resolution",
        "ref": ref,
        "digest": None,
        "method": None,
        "status": "BLOCKED_REAL_ENV",
        "referenceDigest": None,
        "referencePinned": pinned,
        "operatorCommands": operator_commands(ref),
        "reasons": [],
        "rule": "PASS only when the reference is digest-pinned and the registry confirms that "
        "digest; a bare repository or tag resolves to HOLD; latest is FAIL",
    }
    if not ref:
        result.update(status="FAIL", reasons=["empty-image-reference"])
        return result
    if ":latest" in ref.lower() or ref.lower().endswith("latest"):
        result.update(
            status="FAIL", reasons=["latest-tag-refused: a mutable tag is never an image pin"]
        )
        return result
    match = _DIGEST_RE.search(ref)
    if match:
        result["referenceDigest"] = match.group(0)
    unpinned_reason = (
        "reference-not-digest-pinned: a bare repository or tag is mutable; "
        "re-run with the digest-pinned reference the Pod actually runs"
    )
    tried: list[str] = []
    for argv in tool_commands(ref):
        outcome: CommandResult = runner(argv)
        if outcome.returncode == 127:
            tried.append(f"{argv[0]}:not-found")
            continue
        if not outcome.ok:
            tried.append(f"{argv[0]}:exit-{outcome.returncode}")
            continue
        found = _DIGEST_RE.search(outcome.stdout.strip().strip('"'))
        if not found:
            result.update(status="FAIL", method=argv[0], reasons=[f"{argv[0]}:no-digest-in-output"])
            return result
        digest = found.group(0)
        if result["referenceDigest"] and digest != result["referenceDigest"]:
            result.update(
                status="FAIL",
                method=argv[0],
                digest=digest,
                reasons=[
                    "reference-digest-mismatch: registry digest differs from the pinned reference"
                ],
            )
            return result
        if not pinned:
            repository = ref.split("@", 1)[0].rsplit(":", 1)[0] if "/" in ref else ref
            result.update(
                status="HOLD",
                method=argv[0],
                digest=digest,
                reasons=[
                    f"{unpinned_reason} ({repository}@{digest})",
                ],
            )
            return result
        result.update(status="PASS", method=argv[0], digest=digest, reasons=[])
        return result
    reasons = ["no registry tool succeeded: " + ", ".join(tried)]
    if result["referenceDigest"]:
        reasons.append("reference carries a digest but it is unconfirmed against the registry")
    else:
        reasons.append(unpinned_reason)
    result["reasons"] = reasons
    return result


def pod_record_cross_check(
    resolution: dict[str, Any], pod_record: dict[str, Any] | None
) -> dict[str, Any]:
    """Does the CONTROL PLANE say the Pod runs the digest the reference names?

    ``pod_record`` is the ``control-plane`` step record
    (``runpod-pod-qualification.redacted.json``). Rule:
      * no record / record not measured → ``BLOCKED_REAL_ENV`` (the running
        image is unknown; the image gate cannot pass);
      * measured but the Pod's image is not digest-pinned → ``FAIL``;
      * reference not digest-pinned → ``HOLD`` (nothing to compare against);
      * digests equal → ``PASS``; different → ``FAIL``.
    """
    reference_digest = resolution.get("referenceDigest")
    out: dict[str, Any] = {
        "kind": "pod-image-digest-cross-check",
        "referenceDigest": reference_digest,
        "podImageDigest": None,
        "podRecordMeasured": False,
        "status": "BLOCKED_REAL_ENV",
        "detail": "",
    }
    if not isinstance(pod_record, dict):
        out["detail"] = (
            "no control-plane record: run qualification_steps.py control-plane first; "
            "the Pod's running image digest is unknown"
        )
        return out
    measured = bool(pod_record.get("measured"))
    live = pod_record.get("liveFields") if isinstance(pod_record.get("liveFields"), dict) else {}
    image = live.get("image") if isinstance(live, dict) else None
    pod_digest = image.get("digest") if isinstance(image, dict) else None
    out["podRecordMeasured"] = measured
    out["podImageDigest"] = pod_digest if isinstance(pod_digest, str) else None
    if not measured:
        out["detail"] = (
            "control-plane record is not a measurement (status "
            f"{pod_record.get('status')}); the Pod's running image digest is unknown"
        )
        return out
    if not out["podImageDigest"]:
        out.update(
            status="FAIL",
            detail="pod-image-not-digest-pinned: the control plane reports a tag-only image",
        )
        return out
    if not reference_digest:
        out.update(
            status="HOLD",
            detail="reference-not-digest-pinned: re-run with the Pod's digest-pinned reference "
            f"(control plane reports {out['podImageDigest']})",
        )
        return out
    if out["podImageDigest"] != reference_digest:
        out.update(
            status="FAIL",
            detail="pod-image-digest-mismatch: the Pod runs a different image than the "
            "reference names",
        )
        return out
    out.update(status="PASS", detail="the Pod runs exactly the digest the reference names")
    return out
