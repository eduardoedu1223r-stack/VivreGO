"""Pruebas unitarias de Fase 1 para formats_php, build_data, validar y paridad IV."""
from __future__ import annotations

from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import build_data  # noqa: E402
import formats_php  # noqa: E402
import validar  # noqa: E402


class Fase1PipelineTests(unittest.TestCase):
    def test_rotacion_copas_exacta_dentro_y_fuera_de_ventana(self) -> None:
        cfg = {
            "modo": "auto",
            "rotacion_copas": [
                {
                    "inicio": "2026-12-08T13:00:00-08:00",
                    "fin": "2026-12-15T13:00:00-08:00",
                    "copas": ["mega_1500", "mountain"],
                }
            ],
            "copas_activas": [],
        }
        dentro = datetime.fromisoformat("2026-12-10T12:00:00-08:00")
        fuera = datetime.fromisoformat("2026-12-16T12:00:00-08:00")

        self.assertEqual(
            formats_php.resolver_copas_por_rotacion(cfg, ahora_utc=dentro),
            ["mega_1500", "mountain"],
        )
        self.assertEqual(
            formats_php.resolver_copas_por_rotacion(cfg, ahora_utc=fuera),
            [],
        )

    def test_parser_formats_php_y_traduccion_tipos_con_guion(self) -> None:
        php_sample = """
        <?php
        $formats = array(
          array("cup" => "mountain", "cp" => 1500, "title" => "Mountain Cup", "showCup" => true, "hideRankings" => false),
          array("cup" => "all", "cp" => 1500, "title" => "Great League", "showCup" => true, "hideRankings" => false),
          array("cup" => "ultra", "cp" => 2500, "title" => "Ultra League", "showCup" => true, "hideRankings" => false),
          array("cup" => "master", "cp" => 10000, "title" => "Master League", "showCup" => true, "hideRankings" => false),
          array("cup" => "mega", "cp" => 1500, "title" => "Mega Edition", "showCup" => true, "hideRankings" => false)
        );
        ?>
        """
        parsed = formats_php.parsear_formats_php_con_avisos(php_sample)
        self.assertTrue(parsed["valido"])
        self.assertIn("mountain_1500", parsed["copas_activas"])
        self.assertIn("mega_1500", parsed["copas_activas"])

        frases = build_data._traducir_reglas_texto_en(
            ["Only Rock-, Ground-, Ice-, and Steel-type Pokémon are eligible."]
        )
        self.assertEqual(
            frases,
            ["Solo se permiten Pokémon de tipo Roca, Tierra, Hielo y Acero."],
        )

    def test_validar_dist_detecta_nivel_invalido_despues_del_primero(self) -> None:
        dist_dir = ROOT / "dist"
        if not dist_dir.is_dir():
            self.skipTest("dist/ no existe todavía.")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dist = Path(tmp) / "dist"
            shutil.copytree(dist_dir, tmp_dist)
            liga_super = tmp_dist / "data" / "liga_super.json"
            data = json.loads(liga_super.read_text(encoding="utf-8"))
            self.assertGreater(len(data), 5)
            # Entrada #1 válida; dañamos entrada #5 para verificar que no hay break prematuro
            data[4]["l"] = None
            liga_super.write_text(json.dumps(data), encoding="utf-8")

            errs = []
            validar.validar_dist(tmp_dist, lista_errores=errs)
            self.assertTrue(
                any("entrada #5" in e and "«l»" in e for e in errs),
                f"Debe detectar error en entrada #5; errores: {errs}",
            )

    def test_paridad_nivel_rango1_python_vs_js_en_4_categorias_pc(self) -> None:
        node_bin = shutil.which("node") or (r"C:\Program Files\nodejs\node.exe" if Path(r"C:\Program Files\nodejs\node.exe").exists() else None)
        if not node_bin:
            self.skipTest("Node.js no disponible.")

        especies = [
            ("azumarill", [112, 152, 225]),
            ("medicham", [121, 152, 155]),
            ("bronzelittle", [43, 154, 149]),
        ]
        caps = [500, 1500, 2500, 10000]
        py_results = {
            f"{sid}:{cap}": build_data.calcular_nivel_rango1(stats, cap, top=50, min_iv=0)
            for sid, stats in especies
            for cap in caps
        }

        iv_js = (ROOT / "scripts" / "js" / "06-iv-calculator.js").read_text(encoding="utf-8")
        script = f"""
        const fs = require("fs");
        const vm = require("vm");
        const ctx = vm.createContext({{ Math, Number, String, Array, Object, Boolean, $: () => null, DEX: [], DEX_STATE: "ready", SEL_ID: null, AC_LIST: [], AC_IDX: -1 }});
        vm.runInContext({json.dumps(iv_js)} + "\\nglobalThis.league = league;", ctx);
        const especies = {json.dumps(especies)};
        const caps = {json.dumps(caps)};
        const out = {{}};
        for (const [sid, stats] of especies) {{
          for (const cap of caps) {{
            if (cap >= 10000) {{
              out[sid + ":" + cap] = 50;
            }} else {{
              const r = ctx.league(stats, cap, [0, 15, 15], 50, 0);
              out[sid + ":" + cap] = r ? r.best.l : null;
            }}
          }}
        }}
        process.stdout.write(JSON.stringify(out));
        """
        proc = subprocess.run([node_bin, "-e", script], capture_output=True, text=True, check=True)
        js_results = json.loads(proc.stdout)
        self.assertEqual(py_results, js_results)


if __name__ == "__main__":
    unittest.main()
