"""Pruebas unitarias offline para scripts/actualizar_eventos_borrador.py."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import actualizar_eventos_borrador as mod  # noqa: E402


class ActualizarEventosBorradorTests(unittest.TestCase):
    def test_normalizacion_completa_evento_con_detalles_y_fecha_global(self) -> None:
        raw = {
            "eventID": "totodile-community-day-classic",
            "name": "Día de la Comunidad clásico: Totodile",
            "heading": "Community Day Classic",
            "eventType": "community-day-classic",
            "start": "2026-12-20T14:00:00Z",
            "end": "2026-12-20T17:00:00Z",
            "link": "https://leekduck.com/events/totodile-community-day-classic/",
            "extraData": {
                "communityday": {
                    "spawns": [
                        {"name": "Totodile", "canBeShiny": True},
                    ],
                    "shinies": ["Totodile"],
                    "specialattacks": [
                        {"move": "Hidrocañón", "pokemon": "Feraligatr"},
                    ],
                    "bonuses": [
                        "1/4 de distancia para eclosionar huevos",
                        "Módulos Cebo e Incienso de 3 horas",
                    ],
                }
            },
        }

        ev = mod.normalizar_evento_externo(raw)
        self.assertIsNotNone(ev)
        assert ev is not None

        self.assertEqual(mod.validar_evento_esquema(ev), [])
        self.assertEqual(ev["tipo"], "comunidad")
        self.assertTrue(ev["destacado"])
        self.assertTrue(ev["variocolor"])
        self.assertFalse(ev["todo_el_dia"])
        self.assertEqual(ev["inicio"], "2026-12-20T14:00:00Z")
        self.assertEqual(ev["fin"], "2026-12-20T17:00:00Z")
        self.assertEqual(ev["estado"], "provisional")
        self.assertEqual(ev["fuente_url"], "")
        self.assertEqual(
            ev["fuente_secundaria_url"],
            "https://leekduck.com/events/totodile-community-day-classic/",
        )
        self.assertIn("Totodile (variocolor disponible)", ev["apariciones"])
        self.assertEqual(ev["ataques_destacados"], ["Hidrocañón (Feraligatr)"])
        self.assertIn("1/4 de distancia para eclosionar huevos", ev["ventajas_utilidad"])
        self.assertIn(
            "Incluye movimiento exclusivo o destacado del evento.",
            ev["ventajas_utilidad"],
        )

    def test_extraccion_jefe_incursion_y_sin_ataques(self) -> None:
        raw = {
            "eventID": "raid-hour-cresselia",
            "name": "Hora de incursiones: Cresselia",
            "eventType": "raid-hour",
            "start": "2026-12-23T18:00:00",
            "end": "2026-12-23T19:00:00",
            "link": "https://pokemongolive.com/post/cresselia-raid-hour",
            "extraData": {
                "raidbattles": {
                    "bosses": [{"name": "Cresselia", "canBeShiny": True}],
                    "bonuses": ["×2 Caramelos por captura en incursiones"],
                }
            },
        }

        ev = mod.normalizar_evento_externo(raw)
        self.assertIsNotNone(ev)
        assert ev is not None

        self.assertEqual(mod.validar_evento_esquema(ev), [])
        self.assertEqual(ev["tipo"], "incursion")
        self.assertEqual(ev["fuente_url"], "https://pokemongolive.com/post/cresselia-raid-hour")
        self.assertEqual(ev["fuente_secundaria_url"], "")
        self.assertIn("Jefe: Cresselia (variocolor disponible)", ev["apariciones"])
        self.assertEqual(ev["ataques_destacados"], [])
        self.assertIn("×2 Caramelos por captura en incursiones", ev["ventajas_utilidad"])

    def test_fusion_preserva_evento_confirmado_y_curado_manual(self) -> None:
        actuales = [
            {
                "id": "evento-curado",
                "titulo": "Día de la Comunidad: Ralts",
                "tipo": "comunidad",
                "inicio": "2026-12-21T14:00:00",
                "fin": "2026-12-21T17:00:00",
                "todo_el_dia": False,
                "destacado": True,
                "variocolor": True,
                "descripcion": "Descripción curada manualmente.",
                "estado": "confirmado",
                "fuente_url": "https://pokemongolive.com/post/community-day-ralts",
                "fuente_secundaria_url": "",
                "apariciones": ["Ralts (variocolor disponible)"],
                "ataques_destacados": ["Sincrorruido (Gardevoir y Gallade)"],
                "ventajas_utilidad": ["1/4 de distancia para eclosionar huevos"],
                "bonos": ["1/4 de distancia para eclosionar huevos"],
            }
        ]

        cand_mismo = {
            "id": "evento-curado",
            "titulo": "Ralts Community Day",
            "tipo": "comunidad",
            "inicio": "2026-12-21T15:00:00",
            "fin": "2026-12-21T18:00:00",
            "todo_el_dia": False,
            "destacado": True,
            "variocolor": False,
            "descripcion": "Texto externo",
            "estado": "provisional",
            "fuente_url": "",
            "fuente_secundaria_url": "https://leekduck.com/events/ralts/",
            "apariciones": ["Otro Pokémon"],
            "ataques_destacados": ["Otro ataque"],
            "ventajas_utilidad": ["Otro bono"],
            "bonos": ["Otro bono"],
        }
        cand_nuevo = mod.normalizar_evento_externo({
            "eventID": "lunes-max-chansey",
            "name": "Lunes Max: Chansey",
            "eventType": "max-monday",
            "start": "2026-12-28T18:00:00",
            "end": "2026-12-28T19:00:00",
            "extraData": {"maxbattles": {"bosses": ["Chansey Dinamax"]}},
        })
        assert cand_nuevo is not None

        borrador, resumen = mod._fusionar_eventos(actuales, [cand_mismo, cand_nuevo])
        self.assertEqual(len(borrador), 2)
        self.assertEqual(len(resumen["nuevos"]), 1)

        curado = next(e for e in borrador if e.get("id") == "evento-curado")
        self.assertEqual(curado["estado"], "confirmado")
        self.assertEqual(curado["fuente_url"], "https://pokemongolive.com/post/community-day-ralts")
        self.assertEqual(curado["inicio"], "2026-12-21T14:00:00")
        self.assertEqual(curado["apariciones"], ["Ralts (variocolor disponible)"])
        self.assertEqual(curado["ataques_destacados"], ["Sincrorruido (Gardevoir y Gallade)"])
        self.assertEqual(curado["ventajas_utilidad"], ["1/4 de distancia para eclosionar huevos"])
        self.assertNotIn("ultima_revision", curado)
        # El campo vacío fuente_secundaria_url sí puede rellenarse si viene de la fuente externa
        self.assertEqual(curado["fuente_secundaria_url"], "https://leekduck.com/events/ralts/")

        nuevo = next(e for e in borrador if e.get("id") == "lunes-max-chansey")
        self.assertEqual(nuevo["estado"], "provisional")
        self.assertTrue(nuevo.get("ultima_revision"))

    def test_tolerancia_fallos_extradata_y_html_roto(self) -> None:
        raw_raro = {
            "name": "Evento con extraData inesperado",
            "start": "2026-12-29",
            "end": "2026-12-30",
            "extraData": ["no-es-dict", 123],
        }
        ev = mod.normalizar_evento_externo(raw_raro)
        self.assertIsNotNone(ev)
        assert ev is not None
        self.assertEqual(ev["apariciones"], [])
        self.assertEqual(ev["ataques_destacados"], [])
        self.assertEqual(ev["ventajas_utilidad"], [])

        items_html = mod._parsear_leekduck_html("<html><body><a class='event-item-link'><h3>Sin fecha</h3></a>")
        self.assertEqual(items_html, [])


if __name__ == "__main__":
    unittest.main()
