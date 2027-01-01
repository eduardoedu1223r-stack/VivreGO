"""Pruebas de Pasada A: validación de calendario, equipos destacados y workflow E2E."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import equipos_view  # noqa: E402
import validar  # noqa: E402


def _make_evento(**overrides):
    ev = {
        "titulo": "Evento Prueba",
        "tipo": "evento",
        "inicio": "2027-02-01",
        "fin": "2027-02-05",
        "todo_el_dia": True,
        "destacado": False,
        "variocolor": False,
        "descripcion": "Descripción de prueba",
        "estado": "provisional",
        "fuente_url": "https://pokemongolive.com/post/prueba",
        "fuente_secundaria_url": None,
        "ultima_revision": None,
        "revisado_el": "2027-01-01",
    }
    ev.update(overrides)
    return ev


def _make_gamemaster():
    return {
        "pokemon": [
            {
                "speciesId": "azumarill",
                "fastMoves": ["BUBBLE", "ROCK_SMASH"],
                "chargedMoves": ["ICE_BEAM", "PLAY_ROUGH"],
                "eliteMoves": [],
                "legacyMoves": [],
            },
            {
                "speciesId": "clodsire",
                "fastMoves": ["POISON_STING", "MUD_SHOT"],
                "chargedMoves": ["EARTHQUAKE", "SLUDGE_BOMB"],
                "eliteMoves": [],
                "legacyMoves": [],
            },
            {
                "speciesId": "skarmory",
                "fastMoves": ["STEEL_WING", "AIR_SLASH"],
                "chargedMoves": ["SKY_ATTACK", "BRAVE_BIRD"],
                "eliteMoves": ["LEGACY_TEST"],
                "legacyMoves": [],
            },
        ],
        "moves": [
            {"moveId": "BUBBLE"},
            {"moveId": "ROCK_SMASH"},
            {"moveId": "ICE_BEAM"},
            {"moveId": "PLAY_ROUGH"},
            {"moveId": "POISON_STING"},
            {"moveId": "MUD_SHOT"},
            {"moveId": "EARTHQUAKE"},
            {"moveId": "SLUDGE_BOMB"},
            {"moveId": "STEEL_WING"},
            {"moveId": "AIR_SLASH"},
            {"moveId": "SKY_ATTACK"},
            {"moveId": "BRAVE_BIRD"},
            {"moveId": "LEGACY_TEST"},
            {"moveId": "HYDRO_CANNON"},
        ],
    }


def _make_equipo(**overrides):
    eq = {
        "liga": "super",
        "titulo": "Equipo Prueba",
        "descripcion": "Trío de prueba",
        "coste_estimado": "Medio",
        "fecha_actualizacion": "2027-01-10",
        "pokemon": [
            {"id": "azumarill", "rol": "Lead", "fastMove": "BUBBLE", "chargedMoves": ["ICE_BEAM", "PLAY_ROUGH"]},
            {"id": "clodsire", "rol": "Safe Swap", "fastMove": "POISON_STING", "chargedMoves": ["EARTHQUAKE", "SLUDGE_BOMB"]},
            {"id": "skarmory", "rol": "Closer", "fastMove": "STEEL_WING", "chargedMoves": ["SKY_ATTACK", "LEGACY_TEST"]},
        ],
    }
    eq.update(overrides)
    return eq


class TestPasadaAFiabilidad(unittest.TestCase):
    def test_calendario_provisional_futuro_reciente_vs_antiguo(self):
        ahora = datetime(2027, 1, 15, 12, 0, tzinfo=timezone.utc)
        prev_strict = getattr(validar, "_STRICT_EVENTS", False)
        try:
            validar._STRICT_EVENTS = True
            # Reciente (5 días) -> sin error ni aviso de antigüedad
            errs, avs = [], []
            validar._validar_lista_eventos(
                [_make_evento(revisado_el="2027-01-10")],
                "test.json",
                lista_errores=errs,
                lista_avisos=avs,
                ahora_utc=ahora,
            )
            self.assertEqual(errs, [])
            self.assertFalse(any("> 7 días" in a for a in avs))

            # Antiguo futuro (14 días) -> error bajo --strict-events
            errs2, avs2 = [], []
            validar._validar_lista_eventos(
                [_make_evento(titulo="Futuro Viejo", revisado_el="2027-01-01")],
                "test.json",
                lista_errores=errs2,
                lista_avisos=avs2,
                ahora_utc=ahora,
            )
            self.assertTrue(any("Futuro Viejo" in e and "2027-02-01" in e and "2027-01-01" in e for e in errs2))

            # Evento pasado antiguo -> NO bloquea ni bajo --strict-events
            errs3, avs3 = [], []
            validar._validar_lista_eventos(
                [_make_evento(titulo="Pasado Viejo", inicio="2026-12-01", fin="2026-12-05", revisado_el="2026-11-20")],
                "test.json",
                lista_errores=errs3,
                lista_avisos=avs3,
                ahora_utc=ahora,
            )
            self.assertEqual(errs3, [])
            self.assertTrue(any("Evento pasado" in a for a in avs3))

            # Excepción editorial válida -> NO bloquea bajo --strict-events
            errs4, avs4 = [], []
            validar._validar_lista_eventos(
                [_make_evento(revisado_el="2027-01-01", excepcion_revision="Confirmación oficial pendiente")],
                "test.json",
                lista_errores=errs4,
                lista_avisos=avs4,
                ahora_utc=ahora,
            )
            self.assertEqual(errs4, [])
            self.assertTrue(any("Excepción" in a for a in avs4))

            # Evento provisional sin fuentes -> aviso
            errs5, avs5 = [], []
            validar._validar_lista_eventos(
                [_make_evento(fuente_url="", fuente_secundaria_url=None, revisado_el="2027-01-14")],
                "test.json",
                lista_errores=errs5,
                lista_avisos=avs5,
                ahora_utc=ahora,
            )
            self.assertEqual(errs5, [])
            self.assertTrue(any("sin «fuente_url»" in a for a in avs5))
        finally:
            validar._STRICT_EVENTS = prev_strict

    def test_equipos_revision_antigua_especies_y_legalidad_movimientos(self):
        ahora = datetime(2027, 1, 15, 12, 0, tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = Path(tmp) / "config"
            pv_dir = Path(tmp) / "pvpoke"
            cfg_dir.mkdir()
            pv_dir.mkdir()
            (cfg_dir / "config.json").write_text(json.dumps({"copas_activas": []}), encoding="utf-8")
            (pv_dir / "gamemaster.json").write_text(json.dumps(_make_gamemaster()), encoding="utf-8")

            # Reciente (5 días) + movimientos legales (incluido eliteMove)
            (cfg_dir / "equipos_destacados.json").write_text(json.dumps([_make_equipo()]), encoding="utf-8")
            errs, avs = [], []
            validar.validar_equipos_destacados(cfg_dir, pv_dir, errs, avs, ahora_utc=ahora, strict_editorial=True)
            self.assertEqual(errs, [])
            self.assertEqual(avs, [])

            # Antiguo (14 días): aviso en modo normal, error con --strict-editorial
            (cfg_dir / "equipos_destacados.json").write_text(
                json.dumps([_make_equipo(fecha_actualizacion="2027-01-01")]),
                encoding="utf-8",
            )
            e_norm, a_norm = [], []
            validar.validar_equipos_destacados(cfg_dir, pv_dir, e_norm, a_norm, ahora_utc=ahora, strict_editorial=False)
            self.assertEqual(e_norm, [])
            self.assertTrue(any("Equipo Prueba" in a and "> 7 días" in a for a in a_norm))

            e_strict, _ = [], []
            validar.validar_equipos_destacados(cfg_dir, pv_dir, e_strict, [], ahora_utc=ahora, strict_editorial=True)
            self.assertTrue(any("Equipo Prueba" in e and "> 7 días" in e for e in e_strict))

            # Especie inexistente, movimiento inexistente y movimiento incompatible
            bad_eq = _make_equipo(
                pokemon=[
                    {"id": "no_existe", "rol": "Lead", "fastMove": "BUBBLE", "chargedMoves": ["ICE_BEAM"]},
                    {"id": "clodsire", "rol": "Safe Swap", "fastMove": "MOVE_FAKE", "chargedMoves": ["HYDRO_CANNON"]},
                    {"id": "azumarill", "rol": "Closer", "fastMove": "BUBBLE", "chargedMoves": ["ICE_BEAM"]},
                ]
            )
            (cfg_dir / "equipos_destacados.json").write_text(json.dumps([bad_eq]), encoding="utf-8")
            e_bad = []
            validar.validar_equipos_destacados(cfg_dir, pv_dir, e_bad, [], ahora_utc=ahora, strict_editorial=False)
            self.assertTrue(any("no_existe" in e for e in e_bad))
            self.assertTrue(any("MOVE_FAKE" in e for e in e_bad))
            self.assertTrue(any("HYDRO_CANNON" in e and "no es compatible" in e for e in e_bad))

    def test_equipos_view_muestra_aviso_revision_antigua(self):
        stale, dias = equipos_view._is_stale_review(
            "2027-01-01", ahora_utc=datetime(2027, 1, 15, tzinfo=timezone.utc)
        )
        self.assertTrue(stale)
        self.assertEqual(dias, 14)

    def test_workflow_ejecuta_e2e_en_schedule_sin_strict_editorial(self):
        wf = (ROOT / ".github" / "workflows" / "actualizar.yml").read_text(encoding="utf-8")
        self.assertIn("github.event_name == 'schedule'", wf)
        self.assertNotIn("--strict-editorial", wf)
        self.assertNotIn("--strict-events", wf)


if __name__ == "__main__":
    unittest.main()
