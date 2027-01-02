import pathlib
import tempfile
import unittest

import bridge
import quantum_link
import quantum_link_inverted


class TestQuantumLink(unittest.TestCase):
    def test_forward_protocols(self) -> None:
        res = quantum_link.run_all()
        ent = res["entanglement"]
        self.assertEqual(ent["z_basis_same_outcome_pct"], 100.0)
        self.assertEqual(ent["x_basis_same_outcome_pct"], 100.0)
        self.assertTrue(ent["no_signaling_holds"])

        tel = res["teleportation_enter_dream"]
        self.assertEqual(tel["trials"], 2000)
        self.assertAlmostEqual(tel["avg_fidelity_with_classical_anchor"], 1.0, places=5)
        self.assertGreater(tel["avg_fidelity_without_classical_anchor"], 0.40)
        self.assertLess(tel["avg_fidelity_without_classical_anchor"], 0.60)
        self.assertTrue(tel["no_cloning_holds"])
        breakdown = tel["pauli_correction_breakdown"]
        self.assertEqual(set(breakdown.keys()), {"00->I", "01->X", "10->Z", "11->XZ"})
        self.assertEqual(sum(v["count"] for v in breakdown.values()), 2000)
        for v in breakdown.values():
            self.assertAlmostEqual(v["avg_fidelity"], 1.0, places=5)
            self.assertGreater(v["share_pct"], 20.0)
            self.assertLess(v["share_pct"], 30.0)

        swp = res["entanglement_swapping_7d"]
        self.assertEqual(swp["end_to_end_z_same_outcome_pct"], 100.0)
        self.assertEqual(swp["end_to_end_x_same_outcome_pct"], 100.0)

        qkd = res["qkd_reality_check"]
        self.assertEqual(qkd["unwatched"]["error_rate_pct"], 0.0)
        self.assertGreater(qkd["watched_reality_check"]["error_rate_pct"], 18.0)
        self.assertLess(qkd["watched_reality_check"]["error_rate_pct"], 32.0)
        self.assertTrue(qkd["generator_detected"])

    def test_inverted_and_round_trip(self) -> None:
        res = quantum_link_inverted.run_all()
        ent = res["observed_first_entanglement"]
        self.assertEqual(ent["z_basis_same_outcome_pct"], 100.0)
        self.assertEqual(ent["x_basis_same_outcome_pct"], 100.0)
        self.assertTrue(ent["link_is_symmetric"])

        inv = res["inverted_teleportation_wake"]
        self.assertAlmostEqual(inv["avg_fidelity_with_memory_bridge"], 1.0, places=5)
        self.assertGreater(inv["avg_fidelity_without_memory_bridge"], 0.35)
        self.assertLess(inv["avg_fidelity_without_memory_bridge"], 0.65)

        rt = res["round_trip_sleep_dream_wake"]
        self.assertAlmostEqual(rt["fidelity_both_channels_open"], 1.0, places=5)
        self.assertGreater(rt["fidelity_return_channel_broken"], 0.35)
        self.assertLess(rt["fidelity_return_channel_broken"], 0.65)
        self.assertGreater(rt["fidelity_entry_channel_broken"], 0.35)
        self.assertLess(rt["fidelity_entry_channel_broken"], 0.65)

        qkd = res["observed_measures_observer_qkd"]
        self.assertEqual(qkd["unwatched"]["error_rate_pct"], 0.0)
        self.assertGreater(qkd["observed_measures_observer"]["error_rate_pct"], 18.0)
        self.assertLess(qkd["observed_measures_observer"]["error_rate_pct"], 32.0)

    def test_bridge_classical_channel(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            d = pathlib.Path(tmp)
            bridge.add_seed("place", "Glass Stairwell", "wonder", d)
            bridge.set_intention("When text rewrites, I know I am dreaming.", d)
            bridge.log_morning(
                text="Saw text rewrite on a glass stairwell and flew out of the atrium.",
                lucid=True,
                anomalies=["text rewrites"],
                places=["Glass Stairwell"],
                acts=["rewrite_physics", "fly_to_exit"],
                journaled=True,
                base_dir=d,
            )
            bridge.log_morning(
                text="",
                lucid=False,
                journaled=False,
                base_dir=d,
            )
            rep = bridge.get_report(d)
            self.assertEqual(rep["reports"], 1)
            self.assertEqual(rep["lucid_reports"], 1)
            self.assertAlmostEqual(rep["anchor"], 0.33, places=3)
            self.assertGreater(rep["prediction_check"]["carry_delta"], 0.4)


if __name__ == "__main__":
    unittest.main()
