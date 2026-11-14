import copy
import json
from pathlib import Path
import tempfile
import unittest

import sys

SCRIPT_DIR = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPT_DIR))

import generate_calibrated_case_study as gen  # noqa: E402


class TestCalibratedCaseStudyGenerator(unittest.TestCase):
    def setUp(self) -> None:
        self.base_cfg, _ = gen.load_and_validate_config(gen.DEFAULT_CONFIG)

    def test_default_manifest_passes_all_privacy_gates(self) -> None:
        cohort_df = gen.build_k_anonymous_cohort(self.base_cfg)
        self.assertEqual(len(cohort_df), 47)

        joint_counts = cohort_df.groupby(["developmental_band", "learning_profile"]).size()
        self.assertGreaterEqual(int(joint_counts.min()), 5)

    def test_custom_iep_mix_dynamic_generalization_preserves_k_gte_5(self) -> None:
        custom = copy.deepcopy(self.base_cfg)
        # Customize exact IEP/ELL mix while preserving 27 + 14 + 6 = 47 and avoiding {6, 14, 27}
        # Profiles: 11, 10, 9, 9, 8 -> sum = 47
        custom["iep_profile_mix"][0]["channel_counts"] = {"qatar": 3, "family": 2, "neuro_partner": 6}  # 11 -> 5 + 6
        custom["iep_profile_mix"][1]["channel_counts"] = {"qatar": 6, "family": 4, "neuro_partner": 0}  # 10 -> 5 + 5
        custom["iep_profile_mix"][2]["channel_counts"] = {"qatar": 5, "family": 4, "neuro_partner": 0}  # 9 -> Multi-Grade
        custom["iep_profile_mix"][3]["channel_counts"] = {"qatar": 6, "family": 3, "neuro_partner": 0}  # 9 -> Multi-Grade
        custom["iep_profile_mix"][4]["channel_counts"] = {"qatar": 7, "family": 1, "neuro_partner": 0}  # 8 -> Multi-Grade

        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "custom_targets.json"
            out_path = Path(tmp) / "out_payload.json"
            cfg_path.write_text(json.dumps(custom), encoding="utf-8")

            gen.main(str(cfg_path), str(out_path))
            exported = json.loads(out_path.read_text(encoding="utf-8"))

            self.assertEqual(exported["headline_metrics"]["total_learners"], 47)
            self.assertGreaterEqual(
                exported["governance_notice"]["safety_verification"]["minimum_joint_k"], 5
            )
            self.assertEqual(
                exported["governance_notice"]["safety_verification"]["minimum_disability_profile_k"], 8
            )

    def test_rejects_profile_below_ferpa_floor_or_matching_macro_channel(self) -> None:
        under_floor = copy.deepcopy(self.base_cfg)
        under_floor["iep_profile_mix"][3]["channel_counts"]["family"] = 0  # 5 + 0 = 5 -> drop qatar to 4
        under_floor["iep_profile_mix"][3]["channel_counts"]["qatar"] = 4
        under_floor["iep_profile_mix"][4]["channel_counts"]["qatar"] = 9
        under_floor["iep_profile_mix"][4]["channel_counts"]["family"] = 4

        with tempfile.TemporaryDirectory() as tmp:
            p1 = Path(tmp) / "bad_k.json"
            p1.write_text(json.dumps(under_floor), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "FERPA floor"):
                gen.load_and_validate_config(p1)

            count_match = copy.deepcopy(self.base_cfg)
            # Make profile[3] have n=6 (matches neuro_partner=6!)
            count_match["iep_profile_mix"][3]["channel_counts"] = {"qatar": 4, "family": 2, "neuro_partner": 0}  # 6
            count_match["iep_profile_mix"][4]["channel_counts"] = {"qatar": 9, "family": 2, "neuro_partner": 0}  # 11
            p2 = Path(tmp) / "bad_match.json"
            p2.write_text(json.dumps(count_match), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "matching macro channel counts"):
                gen.load_and_validate_config(p2)

    def test_baseline_reconciliation_and_testimonial_pii_gate(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out_path = Path(tmp) / "baseline.json"
            gen.main(str(gen.DEFAULT_CONFIG), str(out_path))
            data = json.loads(out_path.read_text(encoding="utf-8"))

            self.assertEqual(data["headline_metrics"]["mean_grade_mastery_lift_pts"], 17.8)
            self.assertEqual(data["headline_metrics"]["mean_gle_closed"], 1.27)
            self.assertEqual(data["headline_metrics"]["median_weekly_monitoring_seconds"], 46)
            self.assertEqual(data["headline_metrics"]["mean_post_checkin_4wk_lift_pts"], 7.4)
            self.assertEqual(data["headline_metrics"]["learners_with_significant_gain_pct"], 91.5)
            self.assertEqual(len(data["monitoring_checkins_feed"]), 13)
            self.assertEqual(sum(l["rigor_step_ups"] for l in data["blended_learner_summaries"]), 536)
            self.assertEqual(len(data["parent_testimonials"]), 6)

            bad_cfg = copy.deepcopy(self.base_cfg)
            bad_cfg["parent_testimonials"][0]["redacted_quote"] = (
                "My son improved after moving to Doha with Rewired."
            )
            bad_cfg_path = Path(tmp) / "bad_pii.json"
            bad_cfg_path.write_text(json.dumps(bad_cfg), encoding="utf-8")
            with self.assertRaisesRegex(RuntimeError, "TESTIMONIAL PII GATE BLOCKED EXPORT"):
                gen.main(str(bad_cfg_path), str(out_path))


if __name__ == "__main__":
    unittest.main()
