"""ADR 0024 — the dual-model serving layer, end to end at the file level.

Covers the pieces that must agree with each other and with the governed
registry: the gateway-side runtime adapter (thinking modes, private-reasoning
redaction, bounded inline images), the RunPod pod adapter (the same rules,
stdlib-only, imported with a pool environment), the hardened vLLM argv
(quantization / reasoning parser), the pool profiles derived from
``ml/model-registry`` and the committed manifests that must match them
(k8s runtime-bounds ConfigMaps + vLLM args, RunPod deployment templates,
the RunPod fleet). Nothing here needs a GPU, a network or a credential.
"""

from __future__ import annotations

import base64
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "ml" / "runtime",):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import adapter  # noqa: E402
import pool_profiles  # noqa: E402
import vllm_config  # noqa: E402

POD_ADAPTER = REPO_ROOT / "infra" / "runpod" / "serving" / "adapter.py"
POOL_MANIFEST = REPO_ROOT / "infra" / "k8s" / "model-serving" / "dual-model-pools.yaml"
RUNPOD_DUAL = REPO_ROOT / "infra" / "runpod" / "deployments" / "dual-model"
FLEET = REPO_ROOT / "infra" / "runpod" / "fleet.json"
START_SH = REPO_ROOT / "infra" / "runpod" / "serving" / "start.sh"
PNG_1PX = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).decode()
DATA_URL = f"data:image/png;base64,{PNG_1PX}"

THINKING_BOUNDS = adapter.RuntimeBounds(
    thinking_modes=("non_thinking", "thinking"), default_thinking_mode="non_thinking"
)
CTX = {"requestId": "r", "cacheSalt": "salt"}


# ── Gateway-side adapter: thinking modes ────────────────────────────────


def test_default_pool_never_emits_thinking_kwargs_and_refuses_a_thinking_ask():
    bounds = adapter.RuntimeBounds()  # non_thinking only (the contract default)
    _, payload = adapter.build_runtime_payload(
        {"messages": [{"role": "user", "content": "hi"}]}, "aivo-tutor", bounds, CTX
    )
    assert "chat_template_kwargs" not in payload
    with pytest.raises(adapter.AdapterRefused, match="thinking-mode-not-allowed:thinking"):
        adapter.build_runtime_payload(
            {
                "messages": [{"role": "user", "content": "hi"}],
                "runtimeOptions": {"thinking": "thinking"},
            },
            "aivo-tutor",
            bounds,
            CTX,
        )


@pytest.mark.parametrize(
    ("ask", "expected"),
    [(None, False), ("non_thinking", False), ("thinking", True)],
)
def test_thinking_capable_pool_states_the_mode_on_every_chat_call(ask, expected):
    body = {"messages": [{"role": "user", "content": "prove it"}]}
    if ask is not None:
        body["runtimeOptions"] = {"thinking": ask}
    _, payload = adapter.build_runtime_payload(body, "aivo-reasoner", THINKING_BOUNDS, CTX)
    assert payload["chat_template_kwargs"] == {"enable_thinking": expected}
    # the option block itself is never forwarded
    assert "runtimeOptions" not in payload


def test_unknown_thinking_mode_is_refused_not_coerced():
    with pytest.raises(adapter.AdapterRefused, match="thinking-mode-unknown"):
        adapter.build_runtime_payload(
            {"prompt": "x", "runtimeOptions": {"thinking": "deep"}}, "m", THINKING_BOUNDS, CTX
        )


def test_gateway_output_cap_alias_is_honoured_and_clamped():
    bounds = adapter.RuntimeBounds(max_output_tokens=300)
    _, payload = adapter.build_runtime_payload(
        {"prompt": "x", "maxNewTokens": 120}, "m", bounds, CTX
    )
    assert payload["max_tokens"] == 120
    _, payload = adapter.build_runtime_payload(
        {"prompt": "x", "maxNewTokens": 9999}, "m", bounds, CTX
    )
    assert payload["max_tokens"] == 300
    with pytest.raises(adapter.AdapterRefused, match="invalid-maxOutputTokens"):
        adapter.build_runtime_payload({"prompt": "x", "maxNewTokens": True}, "m", bounds, CTX)


# ── Gateway-side adapter: private reasoning never leaves the runtime ───


@pytest.mark.parametrize(
    ("raw", "visible", "redacted"),
    [
        ("plain answer", "plain answer", False),
        ("<think>secret plan</think>\n\nThe answer is 4.", "The answer is 4.", True),
        ("<THINK>upper</THINK>  4", "4", True),
        ("A<think>x</think>B<think>y</think>C", "ABC", True),
        ("<think>budget ran out mid-thou", "", True),
        ("stray </think> tag", "stray  tag", True),
        ("", "", False),
    ],
)
def test_strip_private_reasoning_variants(raw, visible, redacted):
    assert adapter.strip_private_reasoning(raw) == (visible, redacted)


def test_normalized_response_drops_reasoning_content_and_counts_it():
    normalized = adapter.normalize_runtime_response(
        {
            "choices": [
                {
                    "message": {
                        "content": "<think>never shown</think>Final: 42",
                        "reasoning_content": "step 1 ... step 9",
                    },
                    "finish_reason": "stop",
                }
            ],
            "usage": {
                "prompt_tokens": 10,
                "completion_tokens": 50,
                "total_tokens": 60,
                "completion_tokens_details": {"reasoning_tokens": 37},
            },
        }
    )
    assert normalized["text"] == "Final: 42"
    assert normalized["reasoningRedacted"] is True
    assert normalized["usage"]["reasoningTokens"] == 37
    flat = json.dumps(normalized)
    assert "never shown" not in flat and "step 1" not in flat and "reasoning_content" not in flat


def test_reasoning_presence_is_flagged_even_when_content_is_clean():
    normalized = adapter.normalize_runtime_response(
        {"choices": [{"message": {"content": "4", "reasoning": "because"}}], "usage": {}}
    )
    assert normalized == {
        "text": "4",
        "finishReason": None,
        "reasoningRedacted": True,
        "usage": {"inputTokens": 0, "outputTokens": 0, "totalTokens": 0, "reasoningTokens": 0},
    }


def test_private_reasoning_guard_refuses_a_leaking_result():
    with pytest.raises(adapter.AdapterRefused, match="private-reasoning-would-leak"):
        adapter.assert_no_private_reasoning({"text": "ok", "extra": {"thinking": "..."}})
    with pytest.raises(adapter.AdapterRefused, match="private-reasoning-would-leak"):
        adapter.assert_no_private_reasoning({"text": "<think>x</think>y"})
    adapter.assert_no_private_reasoning({"text": "clean", "usage": {"reasoningTokens": 3}})


# ── Gateway-side adapter: bounded inline images ─────────────────────────


def test_images_attach_to_the_last_user_turn_as_data_url_parts():
    body = {
        "messages": [
            {"role": "system", "content": "tutor"},
            {"role": "user", "content": "what is this?"},
        ],
        "images": [DATA_URL, {"dataUrl": DATA_URL}, {"base64": PNG_1PX, "mimeType": "image/png"}],
    }
    endpoint, payload = adapter.build_runtime_payload(body, "aivo-reasoner", THINKING_BOUNDS, CTX)
    assert endpoint == "/v1/chat/completions"
    content = payload["messages"][-1]["content"]
    assert content[0] == {"type": "text", "text": "what is this?"}
    assert [part["type"] for part in content[1:]] == ["image_url"] * 3
    assert payload["messages"][0] == {"role": "system", "content": "tutor"}


def test_prompt_with_images_becomes_one_multimodal_user_turn():
    _, payload = adapter.build_runtime_payload(
        {"prompt": "read the worksheet", "images": [DATA_URL]}, "m", THINKING_BOUNDS, CTX
    )
    assert payload["messages"] == [
        {
            "role": "user",
            "content": [
                {"type": "text", "text": "read the worksheet"},
                {"type": "image_url", "image_url": {"url": DATA_URL}},
            ],
        }
    ]
    assert "prompt" not in payload


@pytest.mark.parametrize(
    ("image", "code"),
    [
        ("https://example.org/worksheet.png", "image-type-or-reference-refused"),
        ("data:image/svg+xml;base64,PHN2Zz4=", "image-type-or-reference-refused"),
        ("data:text/html;base64,PGh0bWw+", "image-type-or-reference-refused"),
        ({"url": "http://169.254.169.254/"}, "image-not-inline"),
        (42, "image-not-inline"),
    ],
)
def test_remote_or_non_raster_images_are_refused(image, code):
    with pytest.raises(adapter.AdapterRefused, match=code):
        adapter.build_runtime_payload({"prompt": "x", "images": [image]}, "m", THINKING_BOUNDS, CTX)


def test_oversized_image_is_refused_by_decoded_size():
    bounds = adapter.RuntimeBounds(max_image_bytes=32)
    with pytest.raises(adapter.AdapterRefused, match="image-too-large"):
        adapter.build_runtime_payload({"prompt": "x", "images": [DATA_URL]}, "m", bounds, CTX)


def test_images_without_a_user_turn_are_refused():
    with pytest.raises(adapter.AdapterRefused, match="images-without-a-user-turn"):
        adapter.build_runtime_payload(
            {"messages": [{"role": "system", "content": "s"}], "images": [DATA_URL]},
            "m",
            THINKING_BOUNDS,
            CTX,
        )


def test_identity_guard_still_covers_multimodal_payloads():
    with pytest.raises(adapter.AdapterRefused, match="identity-claim-would-be-forwarded"):
        adapter.build_runtime_payload(
            {
                "messages": [{"role": "user", "content": "x", "studentName": "Jane"}],
                "images": [DATA_URL],
            },
            "m",
            THINKING_BOUNDS,
            CTX,
        )


# ── RunPod pod adapter: the same rules, stdlib-only ─────────────────────


def _load_pod_adapter(monkeypatch, **env):
    base = {
        "AIVO_MODEL_ID": "aivo-reasoner",
        "AIVO_MODEL_VERSION": "1.0.0+test",
        "AIVO_ARTIFACT_DIGEST": "sha256:" + "a" * 64,
        "AIVO_VLLM_MODEL": "Acme/Tiny",
        "AIVO_THINKING_MODES": "non_thinking,thinking",
        "AIVO_DEFAULT_THINKING_MODE": "thinking",
        "AIVO_MAX_IMAGES": "4",
        "AIVO_MAX_OUTPUT_TOKENS": "4096",
        "AIVO_MAX_PROMPT_CHARS": "196608",
    }
    base.update(env)
    for key, value in base.items():
        monkeypatch.setenv(key, value)
    spec = importlib.util.spec_from_file_location("aivo_pod_adapter_under_test", POD_ADAPTER)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def test_pod_adapter_redaction_is_in_parity_with_the_gateway_adapter(monkeypatch):
    pod = _load_pod_adapter(monkeypatch)
    corpus = [
        "plain",
        "<think>a</think>b",
        "<THINK>A</THINK>\n\nB",
        "x<think>1</think>y<think>2</think>z",
        "<think>unterminated",
        "stray </think> tag",
        "",
    ]
    for text in corpus:
        assert pod.strip_private_reasoning(text) == adapter.strip_private_reasoning(text), text
    assert pod.REASONING_RESPONSE_KEYS == adapter.REASONING_RESPONSE_KEYS
    assert pod.THINKING_MODES == adapter.THINKING_MODES
    assert pod.IMAGE_DATA_URL_RE.pattern == adapter.IMAGE_DATA_URL_RE.pattern


def test_pod_adapter_builds_thinking_requests_and_drops_reasoning(monkeypatch):
    pod = _load_pod_adapter(monkeypatch)
    payload, mode = pod.build_completion_request(
        {
            "messages": [{"role": "user", "content": "prove"}],
            "images": [DATA_URL],
            "maxNewTokens": 99999,
        }
    )
    assert mode == "thinking"
    assert payload["chat_template_kwargs"] == {"enable_thinking": True}
    assert payload["max_tokens"] == 4096
    assert payload["messages"][0]["content"][1]["type"] == "image_url"
    payload, mode = pod.build_completion_request(
        {"prompt": "hi", "runtimeOptions": {"thinking": "non_thinking"}}
    )
    assert mode == "non_thinking" and payload["chat_template_kwargs"] == {"enable_thinking": False}
    result = pod.normalize_completion(
        {
            "choices": [
                {
                    "message": {
                        "content": "<think>hidden</think>42",
                        "reasoning_content": "hidden",
                    },
                    "finish_reason": "stop",
                }
            ],
            "usage": {
                "prompt_tokens": 1,
                "completion_tokens": 9,
                "completion_tokens_details": {"reasoning_tokens": 7},
            },
        },
        "thinking",
        0.5,
    )
    assert result["text"] == "42" and result["reasoningRedacted"] is True
    assert result["usage"]["reasoningTokens"] == 7 and result["thinkingMode"] == "thinking"
    assert result["artifactDigest"] == "sha256:" + "a" * 64
    assert "hidden" not in json.dumps(result)


def test_pod_adapter_refuses_disallowed_mode_and_images_on_a_text_only_pool(monkeypatch):
    pod = _load_pod_adapter(
        monkeypatch,
        AIVO_THINKING_MODES="non_thinking",
        AIVO_DEFAULT_THINKING_MODE="non_thinking",
        AIVO_MAX_IMAGES="0",
    )
    with pytest.raises(ValueError, match="thinking-mode-not-allowed"):
        pod.build_completion_request({"prompt": "x", "runtimeOptions": {"thinking": "thinking"}})
    with pytest.raises(ValueError, match="images exceed the pool limit"):
        pod.build_completion_request({"prompt": "x", "images": [DATA_URL]})
    payload, _ = pod.build_completion_request({"prompt": "x"})
    assert "chat_template_kwargs" not in payload


def test_pod_adapter_refuses_to_start_with_an_inconsistent_thinking_posture(monkeypatch):
    with pytest.raises(SystemExit):
        _load_pod_adapter(
            monkeypatch, AIVO_THINKING_MODES="non_thinking", AIVO_DEFAULT_THINKING_MODE="thinking"
        )
    with pytest.raises(SystemExit):
        _load_pod_adapter(monkeypatch, AIVO_THINKING_MODES="deep")


# ── Hardened vLLM argv: closed precision / parser vocabularies ──────────


def _config(**over):
    base = {
        "model_snapshot_dir": "/models/current",
        "served_model_name": "aivo-tutor",
        "weights_digest": "sha256:" + "b" * 64,
    }
    base.update(over)
    return vllm_config.VllmRuntimeConfig(**base)


def test_fp8_and_reasoning_parser_are_emitted_and_validated():
    config = _config(quantization="fp8", reasoning_parser="qwen3", vision_enabled=True)
    args = config.to_args()
    assert args[args.index("--quantization") + 1] == "fp8"
    assert args[args.index("--reasoning-parser") + 1] == "qwen3"
    assert "--tensor-parallel-size" not in args
    assert vllm_config.validate_runtime_config(config) == []
    report = vllm_config.runtime_posture_report(config)
    assert report["quantization"] == "fp8" and report["reasoningParser"] == "qwen3"
    assert vllm_config.runtime_posture_report(_config())["quantization"] is None


@pytest.mark.parametrize(
    ("over", "code"),
    [
        ({"quantization": "awq"}, "quantization-not-allowed:'awq'"),
        ({"quantization": "int4"}, "quantization-not-allowed:'int4'"),
        ({"reasoning_parser": "deepseek_r1"}, "reasoning-parser-not-allowed:'deepseek_r1'"),
        ({"tensor_parallel_size": 0}, "tensor-parallel-size-invalid:0"),
    ],
)
def test_vocabularies_outside_the_closed_sets_are_refused(over, code):
    assert code in vllm_config.validate_runtime_config(_config(**over))


def test_forbidden_flags_still_refused_beside_the_new_ones():
    issues = vllm_config.validate_runtime_config(
        _config(quantization="fp8", extra_args=("--trust-remote-code",))
    )
    assert "forbidden-arg:--trust-remote-code" in issues


# ── Pool profiles: derived from the registry, never asserted ───────────


@pytest.fixture(scope="module")
def profiles():
    return pool_profiles.load_pool_profiles(REPO_ROOT / "ml" / "model-registry")


def test_registry_yields_exactly_the_two_isolated_pools(profiles):
    assert set(profiles) == {"default-tutoring", "advanced-reasoning"}
    tutor, reasoner = profiles["default-tutoring"], profiles["advanced-reasoning"]
    assert (tutor.model_id, tutor.precision, tutor.quantization) == ("aivo-tutor", "fp8", "fp8")
    assert (reasoner.model_id, reasoner.precision, reasoner.quantization) == (
        "aivo-reasoner",
        "bf16",
        "",
    )
    assert tutor.max_model_len == 32768 and reasoner.max_model_len == 65536
    assert (
        tutor.default_thinking_mode == "non_thinking"
        and reasoner.default_thinking_mode == "thinking"
    )
    assert tutor.multimodal and reasoner.multimodal
    assert tutor.revision != reasoner.revision and len(tutor.revision) == 40
    assert pool_profiles.pool_isolation_issues(profiles) == []


def test_pool_runtime_configs_pass_the_hardening_validator(profiles):
    for profile in profiles.values():
        config = vllm_config.VllmRuntimeConfig(
            **pool_profiles.runtime_config_kwargs(
                profile,
                "/models/current",
                "sha256:" + "c" * 64,
                model_version="1.0.0",
                deployment_id="dep-x",
                bundle_digest="sha256:" + "d" * 64,
            )
        )
        assert vllm_config.validate_runtime_config(config) == [], profile.pool
        assert config.quantization == profile.quantization
        assert config.reasoning_parser == "qwen3"
        bounds = adapter.RuntimeBounds(**pool_profiles.runtime_bounds_kwargs(profile))
        assert bounds.max_output_tokens == profile.max_output_tokens
        assert bounds.thinking_modes == profile.thinking_modes
        assert bounds.max_images == 4


def test_pool_profile_vocabularies_are_twins_of_the_runtime_layer():
    assert pool_profiles.THINKING_MODES == adapter.THINKING_MODES
    assert pool_profiles.ALLOWED_QUANTIZATIONS == vllm_config.ALLOWED_QUANTIZATIONS
    assert pool_profiles.ALLOWED_REASONING_PARSERS == vllm_config.ALLOWED_REASONING_PARSERS


def test_a_colocated_or_floating_record_is_refused(tmp_path):
    src = REPO_ROOT / "ml" / "model-registry"
    for path in src.glob("*.json"):
        (tmp_path / path.name).write_text(path.read_text())
    record = json.loads((tmp_path / "aivo-tutor.json").read_text())
    record["servingProfile"]["colocateWithOtherPool"] = True
    record["servingProfile"]["gpuProfiles"] = ["l40s-48gb"]
    (tmp_path / "aivo-tutor.json").write_text(json.dumps(record))
    with pytest.raises(pool_profiles.PoolProfileError) as excinfo:
        pool_profiles.load_pool_profiles(tmp_path)
    assert any("colocateWithOtherPool:must-be-false" in i for i in excinfo.value.issues)
    assert any("gpu-profiles-outside-the-80gb-class" in i for i in excinfo.value.issues)


def test_thinking_without_a_parser_is_refused():
    record = json.loads((REPO_ROOT / "ml" / "model-registry" / "aivo-reasoner.json").read_text())
    record["servingProfile"]["reasoningParser"] = ""
    with pytest.raises(
        pool_profiles.PoolProfileError, match="thinking-mode-without-a-reasoning-parser"
    ):
        pool_profiles.profile_from_record(record)


# ── The committed manifests match the derived profiles ─────────────────


@pytest.fixture(scope="module")
def pool_docs():
    return [d for d in yaml.safe_load_all(POOL_MANIFEST.read_text()) if isinstance(d, dict)]


def test_k8s_runtime_bounds_configmaps_equal_the_derived_data(profiles, pool_docs):
    by_name = {d["metadata"]["name"]: d for d in pool_docs if d.get("kind") == "ConfigMap"}
    for short, pool in (("tutor", "default-tutoring"), ("reasoner", "advanced-reasoning")):
        cm = by_name[f"aivo-ali-runtime-bounds-{short}"]
        assert cm["data"] == pool_profiles.runtime_bounds_configmap(profiles[pool]), short
        assert cm["metadata"]["labels"]["aivo.dev/pool"] == pool


def test_k8s_pool_deployments_serve_the_registry_model_isolated_on_the_80gb_class(
    profiles, pool_docs
):
    deployments = {d["metadata"]["name"]: d for d in pool_docs if d.get("kind") == "Deployment"}
    assert set(deployments) == {
        "aivo-ali-inference-tutor-a",
        "aivo-ali-inference-tutor-b",
        "aivo-ali-inference-reasoner-a",
        "aivo-ali-inference-reasoner-b",
    }
    for name, deployment in deployments.items():
        short = "tutor" if "tutor" in name else "reasoner"
        profile = profiles["default-tutoring" if short == "tutor" else "advanced-reasoning"]
        spec = deployment["spec"]["template"]["spec"]
        labels = deployment["metadata"]["labels"]
        assert (
            labels["aivo.dev/pool"] == profile.pool and labels["aivo.dev/model"] == profile.model_id
        )
        vllm = next(c for c in spec["containers"] if c["name"] == "vllm")
        args = vllm["args"]
        assert f"--served-model-name={profile.model_id}" in args
        assert ("--quantization=fp8" in args) == (profile.quantization == "fp8")
        assert f"--reasoning-parser={profile.reasoning_parser}" in args
        # dotted dict-key form: the `image=N` value form does not parse on the pinned vLLM
        assert f"--limit-mm-per-prompt.image={profile.max_images}" in args
        assert "--host=127.0.0.1" in args and "--no-enable-log-requests" in args
        assert not any(a.startswith("--limit-mm-per-prompt=") for a in args)
        assert "--disable-log-requests" not in args
        assert vllm["envFrom"] == [{"configMapRef": {"name": f"aivo-ali-runtime-bounds-{short}"}}]
        assert vllm["resources"]["limits"]["nvidia.com/gpu"] == 1
        # never two pool replicas on one node; only the 80 GB class
        anti = spec["affinity"]["podAntiAffinity"]["requiredDuringSchedulingIgnoredDuringExecution"]
        assert anti[0]["topologyKey"] == "kubernetes.io/hostname"
        assert set(anti[0]["labelSelector"]["matchExpressions"][0]["values"]) == set(
            pool_profiles.POOLS
        )
        node = spec["affinity"]["nodeAffinity"]["requiredDuringSchedulingIgnoredDuringExecution"]
        products = node["nodeSelectorTerms"][0]["matchExpressions"][0]["values"]
        assert products == ["NVIDIA-A100-PCIE-80GB", "NVIDIA-A100-SXM4-80GB"]
        # each pool reads ITS OWN read-only cache
        cache = next(v for v in spec["volumes"] if v["name"] == "model-cache")
        assert cache["persistentVolumeClaim"] == {
            "claimName": f"aivo-model-cache-{short}",
            "readOnly": True,
        }
    pdbs = {d["metadata"]["name"]: d for d in pool_docs if d.get("kind") == "PodDisruptionBudget"}
    assert {p["spec"]["selector"]["matchLabels"]["aivo.dev/pool"] for p in pdbs.values()} == set(
        pool_profiles.POOLS
    )


def test_runpod_dual_model_templates_carry_the_derived_bounds(profiles):
    docs = {p.name: json.loads(p.read_text()) for p in sorted(RUNPOD_DUAL.glob("*.json"))}
    # the aivo-reasoner campaign training template lives beside the pools; it is
    # a training workload and carries the training image, not the pool bounds
    training = {n: c for n, c in docs.items() if c["workload"] == "training"}
    assert set(training) == {"aivo-ali-training-reasoner-a100.json"}
    assert training["aivo-ali-training-reasoner-a100.json"]["env"]["AIVO_POOL"] == (
        "advanced-reasoning"
    )
    configs = {n: c for n, c in docs.items() if c["workload"] == "inference"}
    assert set(configs) == {
        "aivo-ali-inference-tutor-a.json",
        "aivo-ali-inference-tutor-b.json",
        "aivo-ali-inference-reasoner-a.json",
        "aivo-ali-inference-reasoner-b.json",
    }
    supply_chain = json.loads(
        (REPO_ROOT / "infra/k8s/model-serving/supply-chain-record.json").read_text()
    )
    inference_image = supply_chain["image"]["imageDigest"]
    assert inference_image is not None
    ladder_slug = {"default-tutoring": "qwen3.5-35b-a3b-fp8", "advanced-reasoning": "qwen3.8-27b"}
    seen_dcs = {}
    for name, config in configs.items():
        pool = "default-tutoring" if "tutor" in name else "advanced-reasoning"
        expected = pool_profiles.runtime_bounds_configmap(profiles[pool])
        assert {k: config["env"][k] for k in expected} == expected, name
        assert config["gpuProfile"] in pool_profiles.POOL_GPU_CLASS
        assert config["gpuCount"] == 1 and config["cloudType"] == "SECURE_CLOUD"
        assert config["volumeReadOnly"] is True and config["ports"] == []
        assert config["imageDigest"] == inference_image, name
        # the snapshot pins are the LADDER document's, never free-standing values
        ladder = json.loads(
            (REPO_ROOT / "ml/approvals" / ladder_slug[pool] / "00-snapshot.json").read_text()
        )
        assert ladder["approvalState"] == "approved_for_adaptation", name
        assert ladder["immutableRevision"] == profiles[pool].revision, name
        assert config["modelSnapshotDigest"] == ladder["weightsDigest"], name
        index_key = (
            f"snapshots/{ladder_slug[pool]}/{ladder['immutableRevision']}"
            "/model.safetensors.index.json"
        )
        assert config["snapshotObjectKey"] == index_key, name
        assert any(
            row["path"] == "model.safetensors.index.json" for row in ladder["fileManifest"]
        ), name
        seen_dcs.setdefault(pool, set()).add(tuple(config["dataCenterIds"]))
    # the two replicas of a pool never share every data centre
    assert all(len(dcs) == 2 for dcs in seen_dcs.values())


def test_runpod_fleet_pins_revisions_and_mirrors_the_pool_bounds(profiles):
    fleet = json.loads(FLEET.read_text())
    pods = {p["name"]: p for p in fleet["pods"]}
    for pod in pods.values():
        assert len(pod["env"]["AIVO_VLLM_MODEL_REVISION"]) == 40, pod["name"]
    for short, pool in (("tutor", "default-tutoring"), ("reasoner", "advanced-reasoning")):
        profile = profiles[pool]
        cm = pool_profiles.runtime_bounds_configmap(profile)
        for replica in ("a", "b"):
            env = pods[f"aivo-{short}-{replica}"]["env"]
            assert env["AIVO_MODEL_ID"] == profile.model_id
            assert env["AIVO_VLLM_MODEL"] == profile.model_ref
            assert env["AIVO_VLLM_MODEL_REVISION"] == profile.revision
            assert env["AIVO_VLLM_MAX_MODEL_LEN"] == cm["AIVO_MAX_MODEL_LEN"]
            assert env["AIVO_VLLM_QUANTIZATION"] == cm["AIVO_QUANTIZATION"]
            assert env["AIVO_VLLM_REASONING_PARSER"] == cm["AIVO_REASONING_PARSER"]
            for key in (
                "AIVO_MAX_OUTPUT_TOKENS",
                "AIVO_THINKING_MODES",
                "AIVO_DEFAULT_THINKING_MODE",
                "AIVO_MAX_IMAGES",
            ):
                assert env[key] == cm[key], (short, key)
            # nothing is approved: the artifact digest is an explicit blank the provisioner refuses
            assert env["AIVO_ARTIFACT_DIGEST"].startswith("<set-me:")
            assert pods[f"aivo-{short}-{replica}"]["gpuTypeId"] == "NVIDIA A100 80GB PCIe"
            assert pods[f"aivo-{short}-{replica}"]["gpuCount"] == 1


def test_pod_serving_lane_is_retired_and_points_at_the_canonical_image(monkeypatch):
    """C08/C09: the path-secret adapter lane (vLLM :8001 + /t/<token> adapter
    on :8000) is retired. start.sh and adapter.main() exit 2 with a pointer to
    the canonical signed image whose entrypoint is the supervisor; the pure
    redaction functions stay importable for the parity tests above."""
    import subprocess

    text = START_SH.read_text()
    assert "serving-lane-retired" in text and "python3 -m supervisor" in text
    assert "exit 2" in text
    assert "--revision" not in text  # nothing here launches an engine any more
    result = subprocess.run(
        ["/bin/bash", str(START_SH)], capture_output=True, text=True, timeout=30, check=False
    )
    assert result.returncode == 2 and "serving-lane-retired" in result.stderr
    pod = _load_pod_adapter(monkeypatch)
    assert pod.main() == 2
    dockerfile = (REPO_ROOT / "infra" / "runpod" / "serving" / "Dockerfile").read_text()
    assert "RETIRED" in dockerfile and "EXPOSE" not in dockerfile
    canonical = (REPO_ROOT / "docker" / "Dockerfile.ali-inference").read_text()
    assert (
        'CMD ["python3", "-m", "supervisor", "--release-target", "/etc/aivo/release-target.json"]'
        in canonical
    )
    assert "EXPOSE 9090" in canonical and "EXPOSE 8000" not in canonical


def test_inference_image_patches_high_and_critical_packages_without_resolving_kernel_dependencies():
    canonical = (REPO_ROOT / "docker" / "Dockerfile.ali-inference").read_text()
    patch_layer = next(
        layer for layer in canonical.split("\nRUN ") if layer.startswith("python3 -m pip install ")
    ).split("\n\n", 1)[0]
    for pin in (
        "Pillow==13.0.0",
        "PyJWT==2.14.0",
        "certifi==2026.10.18",
        "uv==0.13.4",
        "cryptography==50.0.2",
        "httplib2==0.32.0",
        "aiohttp==3.14.5",
        "urllib3==2.8.0",
        "filelock==4.2.4",
        "dnspython==2.9.2",
        "pyasn1==0.6.5",
    ):
        assert pin in patch_layer
    assert "--no-deps" in patch_layer
    assert "--only-binary=:all:" in patch_layer
    assert "&& python3 /opt/aivo/ml/runtime/image_dependencies.py" in patch_layer
    assert "apt libapt-pkg6.0t64 libbrotli1" in canonical
    assert "ge 2.8.4ubuntu0.1" in canonical
    assert "ge 1.1.0-2ubuntu0.1" in canonical
    assert "pip uninstall --yes lmcache mooncake-transfer-engine" in canonical
    assert "find_spec('lmcache') is None" in canonical
    assert "apt-get purge -y python3-jwt python3-cryptography python3-httplib2" in canonical
    assert "md.distributions(path=[str(root)])" in canonical


def test_inference_security_floor_matches_workflow_and_dependency_override():
    import image_dependencies

    workflow = yaml.safe_load(
        (REPO_ROOT / ".github/workflows/model-serving-image-supply-chain.yml").read_text()
    )
    assert vllm_config.PINNED_VLLM_TAG == "v0.33.0"
    assert vllm_config.MIN_VLLM_VERSION_FOR_POOLS == "0.33.0"
    assert workflow["env"]["MIN_VLLM_VERSION"] == vllm_config.MIN_VLLM_VERSION_FOR_POOLS
    # PyYAML reads the bare `on:` key as boolean True.
    dispatch = (workflow.get("on") or workflow[True])["workflow_dispatch"]
    assert dispatch["inputs"]["base_tag"]["default"] == vllm_config.PINNED_VLLM_TAG
    assert image_dependencies.ACCEPTED_VLLM_VERSIONS == ("0.33.0",)
    assert image_dependencies.UPSTREAM_VERSIONS["vllm"] == vllm_config.PINNED_VLLM_TAG.lstrip("v")


def test_inference_removes_orphan_telemetry_helper_and_checks_both_exporters():
    canonical = (REPO_ROOT / "docker" / "Dockerfile.ali-inference").read_text()
    uninstall = next(
        layer
        for layer in canonical.split("\nRUN ")
        if layer.startswith("python3 -m pip uninstall --yes opentelemetry")
    ).split("\n\n", 1)[0]
    assert "uninstall --yes opentelemetry-exporter-otlp-common \\\n" in uninstall
    assert "find_spec('opentelemetry.exporter.otlp.common') is None" in uninstall
    assert (
        "import_module('opentelemetry.exporter.otlp.proto.' + transport + '.' + signal)"
        in canonical
    )
    assert "for transport in ('grpc', 'http')" in canonical
    assert "for signal in ('trace_exporter', 'metric_exporter', '_log_exporter')" in canonical


@pytest.mark.parametrize(
    ("code", "output", "error", "versions", "override", "expected"),
    [
        (0, "No broken requirements found.", "", None, None, "pass"),
        (
            0,
            "No broken requirements found.",
            "",
            {"vllm": "0.32.0", "torch": "2.13.0+cu130", "nvidia-nccl-cu13": "2.30.7"},
            None,
            "fail",
        ),
        (0, "No broken requirements found.", "", None, "nvidia-nccl-cu13==2.30.7", "fail"),
        (1, None, "", None, None, "pass"),
        (1, None, "", {"vllm": "0.30.0"}, None, "fail"),
        (
            1,
            None,
            "",
            {"vllm": "0.31.0", "torch": "2.13.0+cu130", "nvidia-nccl-cu13": "2.30.7"},
            None,
            "fail",
        ),
        (
            1,
            None,
            "",
            {"vllm": "0.33.0", "torch": "2.13.0+cu130", "nvidia-nccl-cu13": "2.30.7"},
            None,
            "fail",
        ),
        (
            1,
            None,
            "",
            {"vllm": "0.33.0", "torch": "2.14.0+cu130", "nvidia-nccl-cu13": "2.31.0"},
            None,
            "fail",
        ),
        (1, None, "", {"vllm": "0.33.0", "torch": "2.14.0+cu130"}, None, "fail"),
        (1, None, "", None, "", "fail"),
        (1, None, "", None, "nvidia-nccl-cu13==2.30.7", "fail"),
        (
            1,
            "lmcache requires grpcio-observability, which is not installed.",
            "",
            None,
            None,
            "fail",
        ),
        (1, "extra-conflict", "", None, None, "fail"),
        (1, None, "unexpected pip error", None, None, "fail"),
        (2, None, "", None, None, "fail"),
        (0, "", "", None, None, "fail"),
    ],
)
def test_image_dependency_check_only_accepts_verified_upstream_nccl_override(
    code, output, error, versions, override, expected
):
    import image_dependencies

    report = image_dependencies.dependency_report(
        subprocess.CompletedProcess(
            ["pip", "check"],
            code,
            image_dependencies.UPSTREAM_CONFLICT if output is None else output,
            error,
        ),
        image_dependencies.UPSTREAM_VERSIONS if versions is None else versions,
        "nvidia-nccl-cu13==2.31.2" if override is None else override,
    )
    assert report["status"] == expected
    if expected == "pass" and code == 1:
        assert report["upstreamOverrides"] == [image_dependencies.UPSTREAM_CONFLICT]


def test_image_dependency_accepts_the_patched_upstream_override():
    import image_dependencies

    conflict = (
        "torch 2.14.0+cu130 has requirement nvidia-nccl-cu13==2.30.7; "
        'platform_system == "Linux", but you have nvidia-nccl-cu13 2.31.2.'
    )
    report = image_dependencies.dependency_report(
        subprocess.CompletedProcess(["pip", "check"], 1, conflict, ""),
        {"vllm": "0.33.0", "torch": "2.14.0+cu130", "nvidia-nccl-cu13": "2.31.2"},
        "nvidia-nccl-cu13==2.31.2",
    )
    assert report["status"] == "pass"
    assert report["upstreamOverrides"] == [conflict]


@pytest.mark.parametrize(
    "conflict",
    [
        "lmcache requires grpcio-observability",
        "opentelemetry-exporter-otlp-common 0.66b0 has requirement "
        "opentelemetry-sdk~=1.45.0, but you have opentelemetry-sdk 1.40.0.",
    ],
)
def test_image_dependency_check_rejects_new_conflicts_beside_upstream_override(conflict):
    import image_dependencies

    report = image_dependencies.dependency_report(
        subprocess.CompletedProcess(
            ["pip", "check"],
            1,
            image_dependencies.UPSTREAM_CONFLICT + "\n" + conflict,
            "",
        ),
        image_dependencies.UPSTREAM_VERSIONS,
        "nvidia-nccl-cu13==2.31.2",
    )
    assert report["status"] == "fail"


# ── Load-test matrix: the pool axis ─────────────────────────────────────


def test_pool_load_matrix_is_derived_from_the_registry_and_never_claims_a_pass():
    sys.path.insert(0, str(REPO_ROOT / "load-tests" / "model-serving"))
    import dual_model_matrix as dm

    ladders = dm.ladders_from_registry(REPO_ROOT / "ml" / "model-registry")
    assert set(ladders) == set(dm.POOLS)
    tutor, reasoner = ladders["default-tutoring"], ladders["advanced-reasoning"]
    assert tutor.sustained_capacity == 64 and reasoner.sustained_capacity == 32
    assert [r for c, r in tutor.stages() if c == 100] == ["overflow"]
    assert [r for c, r in reasoner.stages() if c == 25] == ["sustained"]
    summary = dm.plan_summary(ladders)
    assert summary["status"] == "BLOCKED_REAL_ENV" and summary["cells"] > 0
    assert set(summary["cellsByPool"]) == set(dm.POOLS)
    # every named Aivo workload is on exactly one pool and image work is advanced
    assert set(dm.WORKLOAD_POOL) == set(dm.WORKLOADS)
    for workload in (
        "homework_image",
        "worksheet_image",
        "diagram_interpretation",
        "math_reasoning_deterministic_verification",
    ):
        assert dm.WORKLOAD_POOL[workload] == "advanced-reasoning"
    cells = dm.build_pool_matrix("a100-pcie-80gb", ladders)
    assert all(c.output_length <= 2048 for c in cells if c.model == "aivo-tutor")
    assert all(c.input_context <= 32768 for c in cells if c.model == "aivo-tutor")
