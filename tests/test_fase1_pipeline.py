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
        proc = subprocess.run([node_bin, "-"], input=script, capture_output=True, text=True, encoding="utf-8", check=True)
        js_results = json.loads(proc.stdout)
        self.assertEqual(py_results, js_results)

    def test_regresion_liga_abierta_bloquea_caida_mayor_25_por_ciento(self):
        prev_entries = [{"i": f"pk_{idx}"} for idx in range(200)]
        curr_ok = [{"i": f"pk_{idx}"} for idx in range(160)]
        curr_drop = [{"i": f"pk_{idx}"} for idx in range(140)]

        with tempfile.TemporaryDirectory() as tmpdir:
            dest = Path(tmpdir) / "liga_super.json"
            dest.write_text(json.dumps(prev_entries), encoding="utf-8")

            # Caída <= 25% permitida
            build_data._verificar_regresion_liga_abierta(dest, curr_ok, "super", force=False)

            # Caída > 25% bloqueada sin --force
            with self.assertRaises(RuntimeError):
                build_data._verificar_regresion_liga_abierta(dest, curr_drop, "super", force=False)

            # --force permite omitir el bloqueo
            build_data._verificar_regresion_liga_abierta(dest, curr_drop, "super", force=True)

    def test_validar_dist_marcadores_ignora_script_y_detecta_fuera(self):
        import importlib
        validar = importlib.import_module("validar")
        with tempfile.TemporaryDirectory() as tmpdir:
            dist = Path(tmpdir)
            (dist / "data").mkdir(parents=True)
            (dist / "assets").mkdir(parents=True)
            (dist / "assets" / "og-vivrego.png").write_bytes(b"PNG")
            (dist / "sitemap.xml").write_text("<urlset></urlset>", encoding="utf-8")
            (dist / "robots.txt").write_text("User-agent: *\n", encoding="utf-8")
            moves_meta = {"MUD_SHOT": {"n": "Disparo Lodo", "t": "ground", "g": 9, "u": 2}, "HYDRO_CANNON": {"n": "Hidrocañón", "t": "water", "e": 40}}
            (dist / "data" / "moves_meta.json").write_text(json.dumps(moves_meta), encoding="utf-8")
            (dist / "data" / "dex.json").write_text(json.dumps([["swampert", "Swampert", 208, 175, 225, [["MUD_SHOT"], ["HYDRO_CANNON"]], ["water", "ground"], "Swampert", 1]]), encoding="utf-8")
            (dist / "data" / "events.json").write_text("[]", encoding="utf-8")
            (dist / "data" / "meta_teams.json").write_text("{}", encoding="utf-8")
            (dist / "data" / "manifest.json").write_text("{}", encoding="utf-8")
            super_list = [{"i": f"pk_{idx}", "f": {"n": "Disparo Lodo"}, "m": [{"n": "Hidrocañón"}]} for idx in range(100)]
            (dist / "data" / "liga_super.json").write_text(json.dumps(super_list), encoding="utf-8")
            (dist / "data" / "liga_ultra.json").write_text(json.dumps(super_list), encoding="utf-8")
            (dist / "data" / "liga_master.json").write_text(json.dumps(super_list), encoding="utf-8")

            # Script con '}}' no debe disparar falso positivo
            html_ok = "<!doctype html><html><head><title>VivreGO Test</title><link rel=\"canonical\" href=\"https://vivrego.es/\"></head><body><h1>Test</h1><script>const x = {a:{b:1}};</script></body></html>"
            (dist / "index.html").write_text(html_ok, encoding="utf-8")
            errores_ok = []
            validar.validar_dist(dist, lista_errores=errores_ok)
            self.assertFalse(any("marcador de plantilla" in e for e in errores_ok), f"No debía fallar con '}}' dentro de <script>: {errores_ok}")

            # Marcador sin reemplazar fuera de <script> sí debe fallar
            html_bad = "<!doctype html><html><head><title>VivreGO Test</title><link rel=\"canonical\" href=\"https://vivrego.es/\"></head><body><h1>{{UNREPLACED}}</h1></body></html>"
            (dist / "index.html").write_text(html_bad, encoding="utf-8")
            errores_bad = []
            validar.validar_dist(dist, lista_errores=errores_bad)
            self.assertTrue(any("marcador de plantilla" in e for e in errores_bad), f"Debía detectar marcador sin reemplazar: {errores_bad}")

    def test_validar_metadatos_pvpoke_valido_y_faltante(self):
        import importlib
        from datetime import datetime, timezone
        validar = importlib.import_module("validar")
        with tempfile.TemporaryDirectory() as tmpdir:
            pvp_dir = Path(tmpdir)
            errs, avs = [], []
            res_none = validar.validar_metadatos_pvpoke(pvp_dir, estricto=True, lista_errores=errs, lista_avisos=avs)
            self.assertIsNone(res_none)
            self.assertTrue(any("metadatos_pvpoke.json" in e for e in errs))

            meta_ok = {
                "fecha_descarga_utc": datetime.now(timezone.utc).isoformat(),
                "commit_sha": "1f32c43c31d7beb7c88889c9f1bd7504921d6a80",
                "estado": "descarga_directa",
                "formatos_validos": 13,
                "origen_formatos": "formats.php",
            }
            (pvp_dir / "metadatos_pvpoke.json").write_text(json.dumps(meta_ok), encoding="utf-8")
            errs2, avs2 = [], []
            res_ok = validar.validar_metadatos_pvpoke(pvp_dir, estricto=True, lista_errores=errs2, lista_avisos=avs2)
            self.assertEqual(errs2, [])
            self.assertEqual(res_ok["estado"], "descarga_directa")

    def test_dist_sin_alias_duplicados_y_descripciones_copas_unicas(self):
        import re
        dist = ROOT / "dist"
        if not dist.is_dir():
            return
        self.assertFalse((dist / "pokemon" / "swalotm" / "index.html").exists())
        sitemap = (dist / "sitemap.xml").read_text(encoding="utf-8")
        self.assertNotIn("/pokemon/swalotm/", sitemap)

        descs = {}
        for cup_html in sorted(dist.glob("copa-*/index.html")):
            txt = cup_html.read_text(encoding="utf-8")
            m = re.search(r'<meta\s+name="description"\s+content="([^"]+)"', txt)
            self.assertIsNotNone(m, f"{cup_html.parent.name}: falta meta description")
            descs.setdefault(m.group(1), []).append(cup_html.parent.name)
        dups = {k: v for k, v in descs.items() if len(v) > 1}
        self.assertEqual(dups, {}, f"Descripciones duplicadas en copas: {dups}")

    def test_cambios_meta_diff_y_snapshot_compacto(self):
        prev_snap = {
            "formatos": {
                "super": [
                    {"rank": 1, "speciesId": "azumarill", "score": 95, "fastMove": "Burbuja", "chargedMoves": ["Rayo Hielo", "Carantoña"]},
                    {"rank": 10, "speciesId": "medicham", "score": 90, "fastMove": "Contraataque", "chargedMoves": ["Puño Hielo", "Psíquico"]},
                    {"rank": 100, "speciesId": "skarmory", "score": 82, "fastMove": "Tajo Aéreo", "chargedMoves": ["Ataque Aéreo", "Pájaro Osado"]},
                ],
                "copa_vieja": [],
            }
        }
        cur_ligas = {
            "super": (
                [{"i": "azumarill", "f": {"n": "Burbuja"}, "m": [{"n": "Rayo Hielo"}, {"n": "Hidrobomba"}], "sc": {"general": 96}}]
                + [{"i": f"filler_{k}", "f": {"n": "Placaje"}, "m": [{"n": "Golpe"}], "sc": {"general": 85}} for k in range(2, 16)]
                + [{"i": "medicham", "f": {"n": "Contraataque"}, "m": [{"n": "Puño Hielo"}, {"n": "Psíquico"}], "sc": {"general": 84}}]
                + [{"i": f"filler_{k}", "f": {"n": "Placaje"}, "m": [{"n": "Golpe"}], "sc": {"general": 80}} for k in range(17, 102)]
                + [{"i": "skarmory", "f": {"n": "Tajo Aéreo"}, "m": [{"n": "Ataque Aéreo"}, {"n": "Pájaro Osado"}], "sc": {"general": 75}}]
            ),
            "copa_nueva": [],
        }
        diff = build_data.comparar_snapshot_meta(prev_snap, cur_ligas, fuente_snapshot="test")
        self.assertEqual(diff["copas_nuevas"], ["copa_nueva"])
        self.assertEqual(diff["copas_retiradas"], ["copa_vieja"])
        sup = diff["formatos"]["super"]
        self.assertTrue(any(x["speciesId"] == "skarmory" for x in sup["salidas_top100"]))
        self.assertTrue(any(x["speciesId"] == "medicham" and x["delta"] == -6 for x in sup["cambios_rango_5"]))
        self.assertTrue(any(x["speciesId"] == "azumarill" for x in sup["cambios_moveset"]))

    def test_movimientos_dist_sin_duplicados_y_seo_unico(self):
        import re
        dist = ROOT / "dist"
        if not dist.is_dir():
            return
        mov_dir = dist / "movimientos"
        self.assertTrue((mov_dir / "index.html").is_file())
        self.assertFalse((mov_dir / "struggle" / "index.html").exists())
        self.assertFalse((mov_dir / "wrap-green" / "index.html").exists())
        self.assertFalse((mov_dir / "hidden-power-fire" / "index.html").exists())
        titles, descs = set(), set()
        for p in sorted(mov_dir.glob("*/index.html")):
            txt = p.read_text(encoding="utf-8")
            mt = re.search(r"<title>(.*?)</title>", txt, re.S)
            md = re.search(r'<meta\s+name="description"\s+content="([^"]+)"', txt)
            self.assertIsNotNone(mt)
            self.assertIsNotNone(md)
            self.assertNotIn(mt.group(1), titles)
            self.assertNotIn(md.group(1), descs)
            titles.add(mt.group(1))
            descs.add(md.group(1))

    def test_alerta_provisional_mayor_7_dias_y_equipos_destacados(self):
        import importlib
        from datetime import datetime, timezone
        validar = importlib.import_module("validar")
        eventos_sample = [{
            "titulo": "Evento Provisional Antiguo",
            "tipo": "evento",
            "inicio": "2026-12-01",
            "fin": "2026-12-05",
            "todo_el_dia": True,
            "destacado": False,
            "variocolor": False,
            "descripcion": "Prueba",
            "estado": "provisional",
            "fuente_url": "",
            "fuente_secundaria_url": None,
            "ultima_revision": None,
            "revisado_el": "2026-12-01",
        }]
        errs, avs = [], []
        validar._validar_lista_eventos(
            eventos_sample,
            "test_eventos.json",
            lista_errores=errs,
            lista_avisos=avs,
            ahora_utc=datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc),
        )
        self.assertEqual(errs, [])
        self.assertTrue(any("> 7 días" in a for a in avs), f"Debía emitir aviso >7 días: {avs}")

        errs_eq, avs_eq = [], []
        eqs = validar.validar_equipos_destacados(ROOT / "config", ROOT / "datos_pvpoke", lista_errores=errs_eq, lista_avisos=avs_eq)
        self.assertEqual(errs_eq, [], f"equipos_destacados.json inválido: {errs_eq}")
        self.assertGreaterEqual(len(eqs), 9)
        for eq in eqs:
            for k in ("como_jugarlo", "cuando_no_usarlo", "debilidades"):
                self.assertTrue(isinstance(eq.get(k), str) and eq[k].strip(), f"Falta {k} en {eq.get('titulo')}")
            self.assertTrue(isinstance(eq.get("amenazas"), list) and eq["amenazas"])
            self.assertTrue(isinstance(eq.get("sustitutos"), list) and eq["sustitutos"])

    def test_validar_rotacion_copas_rechaza_placeholders_y_fechas_invalidas(self):
        import importlib
        import tempfile
        validar = importlib.import_module("validar")
        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = Path(tmp)
            bad_cfg = {
                "modo": "auto",
                "copas_activas": [],
                "rotacion_copas": [
                    {
                        "inicio": "2026-12-15T13:00:00-08:00",
                        "fin": "2026-12-08T13:00:00-08:00",
                        "copas": ["ID_REAL_COPA_1"],
                    },
                    {
                        "inicio": "fecha-mala",
                        "fin": "2026-12-20T13:00:00-08:00",
                        "copas": [],
                    },
                ],
            }
            (cfg_dir / "config.json").write_text(json.dumps(bad_cfg), encoding="utf-8")
            errs = []
            validar.validar_config(cfg_dir, lista_errores=errs)
            joined = "\n".join(errs)
            self.assertIn("inicio >= fin", joined)
            self.assertIn("marcador provisional", joined)
            self.assertIn("no es una fecha ISO válida", joined)
            self.assertIn("lista no vacía", joined)

    def test_monitor_web_reintentos_user_agent_y_placeholders(self):
        import importlib
        import urllib.error
        monitor = importlib.import_module("monitor_web")

        class _Resp:
            def __init__(self, status, body):
                self.status = status
                self._body = body.encode("utf-8")
            def read(self):
                return self._body
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        # 1. Reintentos tras error transitorio hasta 200 OK y User-Agent explícito
        calls = {"n": 0, "ua": ""}
        sleeps = []
        def opener_retry(req, timeout=15.0):
            calls["n"] += 1
            calls["ua"] = req.get_header("User-agent") or ""
            if calls["n"] < 3:
                raise urllib.error.URLError("timeout transitorio")
            return _Resp(200, "<html><title>VivreGO</title></html>")

        ok, msg = monitor.verificar_ruta(
            "https://vivrego.test",
            "/",
            reintentos=3,
            espera=4.0,
            opener=opener_retry,
            sleep_fn=sleeps.append,
        )
        self.assertTrue(ok, msg)
        self.assertEqual(calls["n"], 3)
        self.assertEqual(sleeps, [4.0, 4.0])
        self.assertIn("VivreGO-Monitor/1.0", calls["ua"])

        # 2. Fallo inmediato ante placeholder sin sustituir
        ok_ph, msg_ph = monitor.verificar_ruta(
            "https://vivrego.test",
            "/liga-super/",
            reintentos=3,
            espera=0,
            opener=lambda req, timeout=15.0: _Resp(200, "<html>__BUILD_HASH__</html>"),
            sleep_fn=lambda _: None,
        )
        self.assertFalse(ok_ph)
        self.assertIn("__BUILD_HASH__", msg_ph)
        for expected in ("/guias/", "/cambios-temporada/", "/robots.txt", "/data/eventos.json", "/data/formatos.json"):
            self.assertIn(expected, monitor.DEFAULT_PATHS)
        ok_json, msg_json = monitor.verificar_ruta(
            "https://example.test",
            "/data/eventos.json",
            reintentos=1,
            espera=0,
            opener=lambda req, timeout=15: _Resp(200, "html no json"),
            sleep_fn=lambda _: None,
        )
        self.assertFalse(ok_json)
        self.assertIn("JSON inválido", msg_json)

    def test_eventos_json_migrado_sin_duplicados_y_con_metadatos_validos(self):
        import shared_config as sc
        ruta = ROOT / "config" / "eventos.json"
        eventos = json.loads(ruta.read_text(encoding="utf-8"))
        self.assertIsInstance(eventos, list)
        self.assertGreater(len(eventos), 0)
        ids_vistos = set()
        for ev in eventos:
            self.assertIn("fuente_tipo", ev)
            self.assertIn("nivel_confianza", ev)
            self.assertIn(ev["fuente_tipo"], sc.FUENTES_TIPO_VALIDAS)
            self.assertIn(ev["nivel_confianza"], sc.NIVELES_CONFIANZA_VALIDOS)
            errs, _ = sc.validar_metadatos_evento(ev)
            self.assertEqual(errs, [], f"Metadatos inválidos en {ev.get('titulo')}: {errs}")
            if ev.get("id"):
                self.assertNotIn(ev["id"], ids_vistos, f"ID duplicado: {ev['id']}")
                ids_vistos.add(ev["id"])


if __name__ == "__main__":
    unittest.main()
