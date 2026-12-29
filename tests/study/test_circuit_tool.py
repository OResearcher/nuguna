"""A real drawing tool: its numbers match hand calculation and its schematic follows the circuit.
The desktop and browser tests run the same file through the app."""
import contextlib
import io
import json
import re
import unittest
from pathlib import Path

CODE = compile((Path(__file__).parents[1] / "fixtures/circuit_tool.py").read_text(encoding="utf-8"), "circuit_tool.py", "exec")


def run(circuit, frequency=0):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(CODE, {"inputData": {"circuit": circuit, "frequency": frequency}})
    return json.loads(out.getvalue())


class CircuitToolTest(unittest.TestCase):
    def near(self, got, **want):
        for key, value in want.items():
            self.assertAlmostEqual(got[key.replace("_", "(") + ")"] if "_" in key else got[key], value, delta=abs(value) * 1e-5 + 1e-9, msg=key)

    def test_direct_current(self):
        self.near(run("V1 a 0 12; R1 a b 2k; R2 b 0 4k"), V_b=8, I_V1=0.002, I_R2=0.002)
        self.near(run("V1 a 0 10; R1 a b 1k; R2 a c 2k; R3 b 0 2k; R4 c 0 1k; R5 b c 1k"), V_b=40 / 7, V_c=30 / 7, I_R5=10 / 7000)
        self.near(run("I1 0 a 2m; R1 a gnd 500; C1 a 0 1u; L1 a b 1m; R2 b 0 500"), V_a=0.5, I_C1=0, I_L1=0.001)

    def test_alternating_current_and_coupled_coils(self):
        low = run("V1 in 0 1; R1 in out 1k; C1 out 0 100n", 1591.5494309)
        self.near(low, V_out=0.5 ** 0.5)
        self.assertEqual(low["V(out) deg"], -45)
        same = run("V1 a 0 1; L1 a b 20m; L2 b 0 20m; K1 L1 L2 0.9", 50)["L(V1)"]
        against = run("V1 a 0 1; L1 a b 20m; L2 0 b 20m; K1 L1 L2 0.9", 50)["L(V1)"]
        self.assertEqual((same, against), (0.076, 0.004))

    def test_a_circuit_without_one_answer_says_why(self):
        for circuit, word in (("V1 a 0 9; C1 a b 1u; C2 b 0 1u", "b"), ("V1 a 0 9; V2 a 0 5", "고리"), ("R1 a 0 5", "전원"),
                              ("V1 a 0 1; R1 a 0 5x", "5x"), ("V1 a 0 1; R1 a a 5", "R1"), ("V1 a 0 1; V1 a 0 1", "V1")):
            got = run(circuit)
            self.assertEqual(list(got), ["error"])
            self.assertIn(word, got["error"])

    def test_the_picture_shows_the_calculated_circuit(self):
        picture = run("V1 a 0 12; R1 a b 2k; R2 b 0 4k; R3 b 0 4k")["picture"]
        for tag, count in (("resistor", 3), ("battery", 1), ("polygon", 4)):
            self.assertEqual(picture["svg"].count("<" + tag), count)
        words = re.findall(r">([^<]+)</text>", picture["svg"])
        self.assertLessEqual({"V1 12 V", "R1 2 kΩ", "a: 12 V", "b: 6 V", "3 mA", "1.5 mA"}, set(words))
        self.assertEqual(picture["svg"].count('r="4"'), 2)  # where three wires meet, above and below R2, and at no plain corner


if __name__ == "__main__":
    unittest.main()
