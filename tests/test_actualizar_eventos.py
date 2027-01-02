"""Pruebas unitarias offline para scripts/actualizar_eventos_borrador.py."""
from __future__ import annotations

import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import actualizar_eventos_borrador as mod  # noqa: E402
import validar as val_mod  # noqa: E402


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
        self.assertEqual(
            ev["fuente_url"],
            "https://leekduck.com/events/totodile-community-day-classic/",
        )
        self.assertEqual(ev["fuente_secundaria_url"], "")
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
        futuro = (datetime.now(timezone.utc) + timedelta(days=7)).strftime("%Y-%m-%d")
        cand_nuevo = mod.normalizar_evento_externo({
            "eventID": "lunes-max-chansey",
            "name": "Lunes Max: Chansey",
            "eventType": "max-monday",
            "start": f"{futuro}T18:00:00",
            "end": f"{futuro}T19:00:00",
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

    def test_fusion_preserva_metadatos_confirmados_sin_degradar(self) -> None:
        actuales = [
            {
                "id": "ev-confirmado",
                "titulo": "Día de la Comunidad: Totodile",
                "tipo": "comunidad",
                "inicio": "2026-12-20T14:00:00",
                "fin": "2026-12-20T17:00:00",
                "todo_el_dia": False,
                "destacado": True,
                "variocolor": True,
                "descripcion": "Evento confirmado manualmente.",
                "estado": "confirmado",
                "fuente_url": "https://pokemongolive.com/post/community-day-totodile",
                "fuente_secundaria_url": "https://leekduck.com/events/totodile-cd/",
                "ultima_revision": "2026-12-08",
            }
        ]
        cand = {
            "id": "ev-confirmado",
            "titulo": "Día de la Comunidad: Totodile",
            "tipo": "comunidad",
            "inicio": "2026-12-20T15:00:00",
            "fin": "2026-12-20T18:00:00",
            "todo_el_dia": False,
            "destacado": True,
            "variocolor": False,
            "descripcion": "Texto externo",
            "estado": "provisional",
            "fuente_url": "",
            "fuente_secundaria_url": "https://leekduck.com/events/otra-url/",
        }
        borrador, _ = mod._fusionar_eventos(actuales, [cand])
        ev = borrador[0]
        self.assertEqual(ev["estado"], "confirmado")
        self.assertEqual(ev["fuente_url"], "https://pokemongolive.com/post/community-day-totodile")
        self.assertEqual(ev["fuente_secundaria_url"], "https://leekduck.com/events/totodile-cd/")
        self.assertEqual(ev["ultima_revision"], "2026-12-08")
        self.assertEqual(ev["inicio"], "2026-12-20T14:00:00")

    def test_validar_eventos_confirmado_estricto_y_provisional_con_aviso(self) -> None:
        base_ev = {
            "titulo": "Evento prueba",
            "tipo": "evento",
            "inicio": "2026-12-20T10:00:00",
            "fin": "2026-12-20T18:00:00",
            "todo_el_dia": False,
            "destacado": False,
            "variocolor": False,
            "descripcion": "Descripción de prueba.",
            "estado": "confirmado",
            "fuente_url": "https://pokemongolive.com/post/prueba",
            "fuente_secundaria_url": None,
            "ultima_revision": "2026-12-08",
        }

        errs_ok, avs_ok = [], []
        val_mod._validar_lista_eventos([base_ev], "test.json", lista_errores=errs_ok, lista_avisos=avs_ok)
        self.assertEqual(errs_ok, [])
        self.assertEqual(avs_ok, [])

        sin_fuente = dict(base_ev, fuente_url="")
        errs_sf, _ = [], []
        val_mod._validar_lista_eventos([sin_fuente], "test.json", lista_errores=errs_sf)
        self.assertTrue(any("fuente_url" in e for e in errs_sf))

        sin_rev = dict(base_ev, ultima_revision=None)
        errs_sr, _ = [], []
        val_mod._validar_lista_eventos([sin_rev], "test.json", lista_errores=errs_sr)
        self.assertTrue(any("ultima_revision" in e for e in errs_sr))

        provisional = dict(base_ev, estado="provisional", fuente_url=None, ultima_revision=None)
        errs_p, avs_p = [], []
        val_mod._validar_lista_eventos([provisional], "test.json", lista_errores=errs_p, lista_avisos=avs_p)
        self.assertEqual(errs_p, [])
        self.assertTrue(any("provisional" in a for a in avs_p))

    def test_clasificacion_fuentes_leekduck_vs_oficial_y_confianza(self) -> None:
        import shared_config as sc
        import enriquecer_eventos_llm as llm_mod

        # LeekDuck en fuente_url nunca es oficial
        ev_ld = {
            "titulo": "Evento LeekDuck",
            "tipo": "evento",
            "inicio": "2027-01-10T10:00:00",
            "fin": "2027-01-12T20:00:00",
            "todo_el_dia": False,
            "destacado": False,
            "variocolor": False,
            "descripcion": "Descripción suficientemente detallada para contrastar este evento comunitario.",
            "estado": "confirmado",
            "fuente": "LeekDuck / ScrapedDuck",
            "fuente_url": "https://leekduck.com/events/ejemplo/",
            "fuente_secundaria_url": "",
            "ultima_revision": "2027-01-01",
        }
        self.assertFalse(sc.es_host_oficial("leekduck.com"))
        self.assertTrue(sc.es_host_comunitario("leekduck.com"))
        self.assertTrue(sc.es_host_comunitario("sub.leekduck.com"))
        self.assertTrue(sc.es_host_oficial("pokemongolive.com"))
        self.assertEqual(sc.clasificar_fuente_evento(ev_ld), "comunitaria")
        self.assertEqual(sc.clasificar_nivel_confianza_evento(ev_ld), "medio")

        # Contradicción: LeekDuck marcado como oficial -> error crítico
        errs_bad, _ = sc.validar_metadatos_evento({**ev_ld, "fuente_tipo": "oficial"})
        self.assertTrue(any("oficial" in e and "LeekDuck" in e for e in errs_bad))

        # Contradicción: nivel_confianza alto con fuente comunitaria -> error crítico
        errs_nc, _ = sc.validar_metadatos_evento({**ev_ld, "fuente_tipo": "comunitaria", "nivel_confianza": "alto"})
        self.assertTrue(any("nivel_confianza" in e for e in errs_nc))

        # Oficial principal + comunitaria secundaria -> oficial / alto si confirmado
        ev_ofi_sec = {
            **ev_ld,
            "fuente": "Pokémon GO Live",
            "fuente_url": "https://pokemongolive.com/post/ejemplo",
            "fuente_secundaria_url": "https://leekduck.com/events/ejemplo/",
        }
        self.assertEqual(sc.clasificar_fuente_evento(ev_ofi_sec), "oficial")
        self.assertEqual(sc.clasificar_nivel_confianza_evento(ev_ofi_sec), "alto")

        # Sin fuente -> desconocida / desconocido
        ev_desc = {
            **ev_ld,
            "estado": "provisional",
            "fuente": None,
            "fuente_url": None,
            "fuente_secundaria_url": None,
        }
        self.assertEqual(sc.clasificar_fuente_evento(ev_desc), "desconocida")
        self.assertEqual(sc.clasificar_nivel_confianza_evento(ev_desc), "desconocido")

        # Enriquecimiento LLM no altera estado, fuente_tipo, nivel_confianza ni URLs
        ev_llm = {
            **ev_ld,
            "estado": "provisional",
            "descripcion": "Event",
            "fuente_tipo": "comunitaria",
            "nivel_confianza": "bajo",
        }
        cambio = llm_mod._aplicar_resultado(ev_llm, {
            "titulo": "Evento enriquecido",
            "descripcion": "Descripción enriquecida con información verificada del texto.",
            "bonos": ["2× PX por captura"],
            "apariciones": ["Pikachu"],
            "ataques_destacados": [],
            "estado": "confirmado",
            "fuente_tipo": "oficial",
            "nivel_confianza": "alto",
            "fuente_url": "https://evil.example/fake",
        })
        self.assertTrue(cambio)
        self.assertEqual(ev_llm["estado"], "provisional")
        self.assertEqual(ev_llm["fuente_tipo"], "comunitaria")
        self.assertEqual(ev_llm["nivel_confianza"], "bajo")
        self.assertEqual(ev_llm["fuente_url"], "https://leekduck.com/events/ejemplo/")

    def test_validar_detecta_ids_duplicados_y_enum_invalido(self) -> None:
        base = {
            "id": "dup-id",
            "titulo": "Evento A",
            "tipo": "evento",
            "inicio": "2027-01-10T10:00:00",
            "fin": "2027-01-10T18:00:00",
            "todo_el_dia": False,
            "destacado": False,
            "variocolor": False,
            "descripcion": "Evento de prueba.",
            "estado": "provisional",
            "fuente_url": "https://leekduck.com/events/a/",
            "fuente_tipo": "comunitaria",
            "nivel_confianza": "invalido",
        }
        errs, _ = [], []
        val_mod._validar_lista_eventos([base, {**base, "titulo": "Evento B"}], "test.json", lista_errores=errs)
        self.assertTrue(any("duplicado" in e for e in errs))
        self.assertTrue(any("nivel_confianza" in e for e in errs))


if __name__ == "__main__":
    unittest.main()
