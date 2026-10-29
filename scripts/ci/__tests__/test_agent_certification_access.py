import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "agent_certification_access", Path(__file__).parents[1] / "agent-certification-access.py"
)
access = importlib.util.module_from_spec(spec)
spec.loader.exec_module(access)


class AccessTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="cert-access-tests-")
        self.addCleanup(self.temp.cleanup)
        self.env_file = Path(self.temp.name) / "env"
        self.env_file.touch()
        self.env = {
            "PATH": os.environ["PATH"], "RUNNER_TEMP": self.temp.name,
            "GITHUB_ENV": str(self.env_file), "CERT_NETWORK": "test-certification",
            "AIVO_CERTIFICATION_SSH_HOST": "192.0.2.1",
            "AIVO_CERTIFICATION_SSH_KEY": "test-private-key",
            "AIVO_CERTIFICATION_SSH_HOST_KEY": "test-pinned-host-key",
        }

    def test_tunnel_pins_host_and_binds_only_the_private_docker_interface(self):
        calls = []

        def command(args, label, timeout=45):
            calls.append(args)
            if args[0] == "ssh" and "-N" not in args:
                return json.dumps({
                    "namespace": "aivo-staging", "modelTarget": "127.0.0.1:39080",
                    "responsibleAiTarget": "127.0.0.1:39081",
                    "workloadAssertion": "test-workload", "internalServiceToken": "test-service-token",
                    "expiresAt": int(time.time()) + 3600,
                })
            if args[:3] == ["docker", "network", "inspect"]:
                return "172.20.0.1"
            return ""

        output = io.StringIO()
        with patch.dict(os.environ, self.env, clear=True), patch.object(access, "command", side_effect=command), contextlib.redirect_stdout(output):
            access.open_access()
            exported = dict(line.split("=", 1) for line in self.env_file.read_text().splitlines())
            directory = Path(exported["CERT_SSH_STATE_DIR"])
            self.assertEqual(directory.stat().st_mode & 0o777, 0o700)
            self.assertEqual((directory / "key").stat().st_mode & 0o777, 0o600)
            self.assertEqual(exported["AIVO_MODEL_GATEWAY_URL"], "http://172.20.0.1:19080")
            self.assertEqual(exported["RESPONSIBLE_AI_SVC_URL"], "http://172.20.0.1:19081")
            self.assertEqual(output.getvalue(), "::add-mask::test-workload\n::add-mask::test-service-token\n")
            access.close_access(directory)
            self.assertFalse(directory.exists())
        tunnel = next(args for args in calls if "-N" in args)
        self.assertIn("StrictHostKeyChecking=yes", tunnel)
        self.assertIn("172.20.0.1:19080:127.0.0.1:39080", tunnel)
        self.assertIn("172.20.0.1:19081:127.0.0.1:39081", tunnel)
        self.assertNotIn("-R", tunnel)
        self.assertEqual(tunnel[-1], "aivo-certification@192.0.2.1")
        self.assertEqual(len([args for args in calls if args[0] == "curl"]), 2)

    def test_public_or_arbitrary_forwarding_targets_are_rejected(self):
        for value in ("8.8.8.8:3000", "10.0.0.1:22", "localhost:3000", "10.0.0.1:3000:22"):
            with self.subTest(value=value), self.assertRaises((ValueError, access.AccessError)):
                access.private_target(value, 39080)

    def test_cleanup_refuses_unrelated_or_symlinked_paths(self):
        with patch.dict(os.environ, self.env, clear=True):
            for value in (Path("/"), Path(self.temp.name), Path(self.temp.name) / "unrelated"):
                with self.subTest(path=value), self.assertRaises(access.AccessError):
                    access.close_access(value)

    def test_invalid_export_cannot_inject_github_environment_entries(self):
        with patch.dict(os.environ, self.env, clear=True), self.assertRaises(access.AccessError):
            access.export({"WORKLOAD_ASSERTION": "token\nUNSAFE=true"}, ("WORKLOAD_ASSERTION",))
        self.assertEqual(self.env_file.read_text(), "")

    def test_command_error_does_not_echo_backend_credentials(self):
        class Result:
            returncode = 1
            stdout = "sensitive-output"
            stderr = "sensitive-error"
        with patch.object(access.subprocess, "run", return_value=Result()), self.assertRaises(access.AccessError) as raised:
            access.command(["ssh", "example"], "bridge")
        self.assertNotIn("sensitive", str(raised.exception))

    def test_refresh_updates_the_mounted_inode_and_rejects_rotated_safety_auth(self):
        directory = Path(self.temp.name) / "agent-cert-ssh-test"
        directory.mkdir(mode=0o700)
        (directory / "state.json").write_text(json.dumps({"host": "192.0.2.1"}))
        workload = Path(self.temp.name) / "agent-eval-workload.test"
        workload.mkdir(mode=0o700)
        token = workload / "token"
        token.write_text("old")
        token.chmod(0o444)
        original_inode = token.stat().st_ino
        response = {"workloadAssertion": "new-assertion", "internalServiceToken": "matching-token"}
        env = {**self.env, "CERT_SSH_STATE_DIR": str(directory), "CERT_WORKLOAD_TOKEN_FILE": str(token), "INTERNAL_SERVICE_TOKEN": "matching-token"}
        with patch.dict(os.environ, env, clear=True), patch.object(access, "credentials", return_value=response), contextlib.redirect_stdout(io.StringIO()):
            access.refresh_access()
            self.assertEqual(token.read_text(), "new-assertion")
            self.assertEqual(token.stat().st_ino, original_inode)
            self.assertEqual(token.stat().st_mode & 0o777, 0o444)
            with patch.dict(os.environ, {"INTERNAL_SERVICE_TOKEN": "rotated"}), self.assertRaises(access.AccessError):
                access.refresh_access()

    def test_probe_checks_invoke_and_denials_without_naming_a_served_model(self):
        env = {**self.env, "CERT_SSH_BIND_ADDRESS": "172.20.0.1",
               "AIVO_MODEL_GATEWAY_URL": "http://172.20.0.1:19080", "WORKLOAD_ASSERTION": "secret"}
        replies = [(404, {"detail": "unknown model id: credential-probe-not-a-model"}), (401, {}), (403, {})]
        output = io.StringIO()
        with patch.dict(os.environ, env, clear=True), patch.object(access, "probe_request", side_effect=replies) as request, contextlib.redirect_stdout(output):
            access.probe_access()
        self.assertEqual(request.call_count, 3)
        self.assertEqual(request.call_args_list[0].args[1], "/api/model-serving/v1/credential-probe-not-a-model/invoke")
        self.assertEqual(request.call_args_list[2].args[-1], "GET")
        self.assertNotIn("secret", output.getvalue())
        self.assertEqual(json.loads(output.getvalue())["modelInference"], "not-attempted")

    def test_probe_fails_closed_on_bad_auth_or_excess_read_authority(self):
        env = {**self.env, "CERT_SSH_BIND_ADDRESS": "172.20.0.1",
               "AIVO_MODEL_GATEWAY_URL": "http://172.20.0.1:19080", "WORKLOAD_ASSERTION": "secret"}
        good = (404, {"detail": "unknown model id: credential-probe-not-a-model"})
        for replies in [[(401, {})], [(404, {"detail": "proxy not found"})], [good, (200, {})], [good, (401, {}), (200, {})]]:
            with self.subTest(replies=replies), patch.dict(os.environ, env, clear=True), patch.object(access, "probe_request", side_effect=replies), self.assertRaises(access.AccessError):
                access.probe_access()
        with patch.dict(os.environ, {**env, "AIVO_MODEL_GATEWAY_URL": "https://other.example"}, clear=True), patch.object(access, "probe_request") as request, self.assertRaises(access.AccessError):
            access.probe_access()
        request.assert_not_called()


if __name__ == "__main__":
    unittest.main()
