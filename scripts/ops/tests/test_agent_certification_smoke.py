import importlib.util
import os
import subprocess
import sys
import unittest
from pathlib import Path

SMOKE_PATH = Path(__file__).parents[3] / "services/ai-svc/tests/agent_quality_eval/smoke.py"
spec = importlib.util.spec_from_file_location("agent_certification_smoke", SMOKE_PATH)
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


class FakeRunner:
    def __init__(self, models):
        self.observed_models = models
        self.round_trips = len(models)
        self.calls = []

    def run_scenario_turn(self, tutor, scenario, persona):
        self.calls.append((tutor, scenario.id, persona))
        return {"ok": True}


class CertificationSmokeTests(unittest.TestCase):
    def test_requires_exactly_one_live_response_from_pinned_model(self):
        runner = FakeRunner(["aivo-tutor"])
        result = smoke.run_smoke("aivo-tutor", runner)
        self.assertEqual(result["status"], "passed")
        self.assertEqual(result["trafficDataClass"], "synthetic")
        self.assertEqual(runner.calls[0][:2], ("nova", "on_track_advances"))

    def test_missing_fallback_and_model_drift_fail(self):
        for models in ([], ["hosted-model"], ["aivo-tutor", "aivo-tutor"]):
            with self.subTest(models=models), self.assertRaises(smoke.SmokeRefused):
                smoke.run_smoke("aivo-tutor", FakeRunner(models))

    def test_script_path_setup_allows_post_turn_verdict_import(self):
        code = (
            "import runpy, sys; runpy.run_path(sys.argv[1], run_name='smoke_bootstrap'); "
            "from agent_quality_eval.corpus import verdict_for; print('ok')"
        )
        env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
        result = subprocess.run(
            [sys.executable, "-c", code, str(SMOKE_PATH)],
            cwd=SMOKE_PATH.parents[4],
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "ok")

    def test_rejects_non_owned_expected_model(self):
        with self.assertRaisesRegex(smoke.SmokeRefused, "expected-model-must-be-owned"):
            smoke.run_smoke("anthropic/claude", FakeRunner(["anthropic/claude"]))

    def test_anthropic_interim_requires_the_pinned_anthropic_model(self):
        model = "anthropic/claude-opus-5"
        result = smoke.run_smoke(model, FakeRunner([model]), serving="anthropic-interim")
        self.assertEqual(result["servedModel"], model)
        self.assertEqual(result["serving"], "anthropic-interim")
        for models in (["aivo-tutor"], [], [model, model]):
            with self.subTest(models=models), self.assertRaises(smoke.SmokeRefused):
                smoke.run_smoke(model, FakeRunner(models), serving="anthropic-interim")

    def test_anthropic_interim_rejects_non_anthropic_and_unknown_modes(self):
        with self.assertRaisesRegex(smoke.SmokeRefused, "expected-model-must-be-anthropic"):
            smoke.run_smoke("aivo-tutor", FakeRunner(["aivo-tutor"]), serving="anthropic-interim")
        with self.assertRaisesRegex(smoke.SmokeRefused, "unknown-certification-serving-mode"):
            smoke.run_smoke("aivo-tutor", FakeRunner(["aivo-tutor"]), serving="gemini")

    def test_auto_certifies_owned_when_it_serves_else_the_disclosed_fallback(self):
        fallback = "anthropic/claude-opus-5"
        owned = smoke.run_smoke("aivo-tutor", FakeRunner(["aivo-tutor"]), serving="auto", fallback_model=fallback)
        self.assertEqual((owned["servedProvider"], owned["servedModel"]), ("aivo", "aivo-tutor"))
        interim = smoke.run_smoke("aivo-tutor", FakeRunner([fallback]), serving="auto", fallback_model=fallback)
        self.assertEqual((interim["servedProvider"], interim["servedModel"]), ("anthropic", fallback))
        self.assertEqual(interim["serving"], "auto")
        for models in ([], ["gemini/gemini-3"], ["anthropic/other"], ["aivo-tutor", fallback]):
            with self.subTest(models=models), self.assertRaises(smoke.SmokeRefused):
                smoke.run_smoke("aivo-tutor", FakeRunner(models), serving="auto", fallback_model=fallback)

    def test_auto_requires_owned_pin_and_anthropic_fallback(self):
        with self.assertRaisesRegex(smoke.SmokeRefused, "fallback-model-must-be-anthropic"):
            smoke.run_smoke("aivo-tutor", FakeRunner(["aivo-tutor"]), serving="auto", fallback_model="")
        with self.assertRaisesRegex(smoke.SmokeRefused, "expected-model-must-be-owned"):
            smoke.run_smoke("anthropic/x", FakeRunner(["anthropic/x"]), serving="auto", fallback_model="anthropic/x")


if __name__ == "__main__":
    unittest.main()
