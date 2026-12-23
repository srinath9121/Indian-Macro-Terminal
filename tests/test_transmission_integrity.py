import unittest

from src.transmission_engine import transmission_engine


class TransmissionIntegrityTests(unittest.TestCase):
    def test_missing_observations_do_not_have_risk_scores(self):
        result = transmission_engine.evaluate_live_transmission({})
        self.assertIsNone(result["overall_transmission_risk"])
        self.assertEqual(result["status"], "UNAVAILABLE")
        self.assertTrue(all(c["activation_score"] is None for c in result["chains"]))
        self.assertEqual(result["coverage"], "UNAVAILABLE")
        self.assertEqual(result["assessment_type"], "HEURISTIC")
        self.assertEqual(result["timestamp_meaning"], "calculation_time_only")

    def test_partial_real_inputs_can_trigger_without_inventing_the_rest(self):
        result = transmission_engine.evaluate_live_transmission({"BRENT": {"pChange": 4.2}})
        self.assertEqual(result["overall_transmission_risk"], 70)
        self.assertEqual(result["coverage"], "PARTIAL")
        self.assertIn("BRENT_PRICE", result["missing_inputs"])
        self.assertIn("RISK_MODEL_SCORE", result["missing_inputs"])
        self.assertTrue(all(c["status"] == "UNAVAILABLE" for c in result["chains"] if c["id"] in ("chain_fed_dollar", "chain_lng_gas_choke", "chain_china_dumping")))

    def test_invalid_or_stale_observations_do_not_score(self):
        for market in ({"BRENT": {"price": float("nan"), "pChange": None}},
                       {"BRENT": {"price": 86, "freshness": "STALE"}},
                       {"BRENT": {"price": 86}, "data_quality": "BLOCKED"}):
            with self.subTest(market=market):
                self.assertIsNone(transmission_engine.evaluate_live_transmission(market)["overall_transmission_risk"])


if __name__ == "__main__":
    unittest.main()
