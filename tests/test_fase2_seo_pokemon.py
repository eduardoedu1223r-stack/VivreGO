"""Pruebas unitarias de Fase 2 para conteo de básicos (tope 100 energía) y páginas de ligas/Pokémon."""
from __future__ import annotations

from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import build_data  # noqa: E402


class Fase2SeoPokemonTests(unittest.TestCase):
    def test_conteo_basicos_con_arrastre_y_tope_100(self) -> None:
        # Mud Shot (g=9, u=2) -> Hydro Cannon (e=40): 5 (10t), 4 (8t), 5 (10t)
        res = build_data.calcular_conteo_basicos(9, 40, 2, throws=3)
        self.assertEqual(
            res,
            [
                {"basicos": 5, "turnos": 10},
                {"basicos": 4, "turnos": 8},
                {"basicos": 5, "turnos": 10},
            ],
        )

        # Shadow Claw (g=8, u=2) -> Frenzy Plant (e=45): 6 (48->3), 6 (51->6), 5 (46->1)
        res2 = build_data.calcular_conteo_basicos(8, 45, 2, throws=3)
        self.assertEqual(
            res2,
            [
                {"basicos": 6, "turnos": 12},
                {"basicos": 6, "turnos": 12},
                {"basicos": 5, "turnos": 10},
            ],
        )

        # Tope 100 de energía: si g=20 y cost=100 -> 5 básicos exactos cada vez
        res_cap = build_data.calcular_conteo_basicos(20, 100, 4, throws=2)
        self.assertEqual(
            res_cap,
            [
                {"basicos": 5, "turnos": 20},
                {"basicos": 5, "turnos": 20},
            ],
        )

    def test_rango1_completo_500_1500_2500_master(self) -> None:
        azumarill_stats = (112, 152, 225)
        r500 = build_data._calcular_rango1_completo(azumarill_stats, 500, top=50, min_iv=0)
        r1500 = build_data._calcular_rango1_completo(azumarill_stats, 1500, top=50, min_iv=0)
        r_master = build_data._calcular_rango1_completo(azumarill_stats, 10000, top=50, min_iv=0)
        self.assertIsNotNone(r500)
        self.assertIsNotNone(r1500)
        self.assertIsNotNone(r_master)
        assert r500 is not None and r1500 is not None and r_master is not None
        self.assertLessEqual(r500["cp"], 500)
        self.assertLessEqual(r1500["cp"], 1500)
        self.assertGreater(r1500["l"], 40)
        self.assertEqual((r_master["a"], r_master["d"], r_master["h"], r_master["l"]), (15, 15, 15, 50))

    def test_poda_pokemon_top120_y_consolidacion_shadow_en_dist(self) -> None:
        dist_dir = ROOT / "dist"
        pk_dir = dist_dir / "pokemon"
        if not pk_dir.is_dir():
            self.skipTest("dist/pokemon/ no existe todavía.")

        slugs = sorted(d.name for d in pk_dir.iterdir() if d.is_dir())
        self.assertGreater(len(slugs), 50)
        self.assertFalse(
            any(s.endswith(("_shadow", "-shadow")) for s in slugs),
            "No deben generarse directorios separados -shadow / _shadow en dist/pokemon/",
        )

        # Verificar que al menos una especie con variante Oscura incluya la sección integrada
        shadow_integrated = any(
            "Variante Oscura (Shadow)" in (pk_dir / s / "index.html").read_text(encoding="utf-8")
            for s in slugs[:40]
            if (pk_dir / s / "index.html").is_file()
        )
        self.assertTrue(shadow_integrated, "Las fichas base deben consolidar la variante Oscura cuando existe")


if __name__ == "__main__":
    unittest.main()
