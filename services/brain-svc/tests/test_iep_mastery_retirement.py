"""An installed CronJob must never connect to either IEP store to invent measurements."""
import os
import subprocess
import sys
import unittest
from pathlib import Path


class IepMasteryRetirementTest(unittest.TestCase):
    def test_old_schedule_finishes_without_a_database(self):
        source = Path(__file__).resolve().parents[1] / "src"
        for once in ("0", "1"):
            with self.subTest(once=once):
                result = subprocess.run(
                    [sys.executable, "-m", "brain_svc.jobs.iep_progress_sync"],
                    env={**os.environ, "PYTHONPATH": str(source),
                         "DATABASE_URL": "invalid://do-not-connect", "IEP_PROGRESS_SYNC_ONCE": once},
                    capture_output=True, text=True, timeout=5, check=False,
                )
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn("retired", result.stderr)
