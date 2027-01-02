import argparse
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

DEFAULT_EVENTS_PATH = Path("config/eventos.json")
ALLOWED_HOSTS = ("leekduck.com", "pokemongo.com", "pokemongolive.com")
USER_AGENT = "VivreGO-Bot/1.0 (+https://vivrego.eduardoedu1223r.workers.dev)"

_GENERIC_DESC_MARKERS = (
    "Evento de Pokémon GO:",
    "Rotación o evento especial de incursiones en Pokémon GO.",
    "Evento de Combates Max (Dinamax/Gigamax) en Pokémon GO.",
    "Día de la Comunidad de Pokémon GO con apariciones aumentadas",
    "Hora destacada semanal de Pokémon GO durante 1 hora.",
    "Rotación de formatos de la Liga Combates GO.",
    "Event",
    "Raid Battles",
    "Max Battles",
    "GO Battle League",
)


def _necesita_enriquecimiento(ev: dict) -> bool:
    if ev.get("estado") != "provisional":
        return False
    url = str(ev.get("fuente_url") or "").strip()
    if not url:
        return False
    host = (urlparse(url).hostname or "").lower()
    if not any(host == h or host.endswith("." + h) for h in ALLOWED_HOSTS):
        return False
    desc = str(ev.get("descripcion") or "").strip()
    desc_generica = (not desc) or any(desc.startswith(m) or desc == m for m in _GENERIC_DESC_MARKERS)
    sin_detalles = not ev.get("bonos") and not ev.get("apariciones")
    return desc_generica or sin_detalles


def _descargar_texto_pagina(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")
    raw = re.sub(r"(?is)<(script|style|noscript|svg|nav|footer|header)\b.*?</\1>", " ", raw)
    raw = re.sub(r"(?s)<[^>]+>", " ", raw)
    texto = html.unescape(raw)
    texto = re.sub(r"\s+", " ", texto).strip()
    return texto[:9000]


def _llamar_gemini(api_key: str, model: str, titulo: str, texto_pagina: str, timeout: int = 40) -> dict | None:
    prompt = (
        "Eres un editor estricto de datos de Pokémon GO en español neutro.\n"
        "Con ÚNICAMENTE la información explícita del texto de la página adjunto, devuelve un objeto JSON válido "
        "con exactamente estas claves:\n"
        '- "titulo": string (título natural en español; conserva nombres propios de Pokémon y marcas).\n'
        '- "descripcion": string (2 a 3 frases concisas explicando de qué trata el evento).\n'
        '- "bonos": array de strings (máx. 6 bonos explícitos traducidos al español; [] si no hay).\n'
        '- "apariciones": array de strings (máx. 10 Pokémon/jefes/spawns explícitos; [] si no hay).\n'
        '- "ataques_destacados": array de strings (máx. 4 ataques exclusivos explícitos; [] si no hay).\n'
        "REGLAS: NO inventes fechas, bonos, shiny ni ataques que no estén en el texto. "
        "Si un dato no aparece, deja [] o di solo lo verificable. "
        "GLOSARIO OBLIGATORIO: usa siempre 'PX' (no XP), 'Polvos Estelares', 'Poképaradas' (no PokéStops), 'variocolor' (no Shiny), 'oscuro/oscura' (no Shadow) y formas regionales en español (ej. 'Farfetch'd de Galar').\n\n"
        f"Evento actual: {titulo}\n"
        f"Texto de la página:\n{texto_pagina}"
    )
    endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    parsed = json.loads(text)
    if not isinstance(parsed, dict):
        return None
    return parsed


_REEMPLAZOS_ES: tuple[tuple[str, str], ...] = (
    (r"\bfotodiscotecas?\b", "fotodiscos"),
    (r"\bnidos?\s+de\s+energ[ií]a\b", "Nodos Energéticos"),
    (r"\bnidos?\s+energ[eé]ticos?\b", "Nodos Energéticos"),
    (r"\bnidos?\s+activos\b", "Nodos Energéticos activos"),
    (r"\bMax\s+P[aá]rt[ií]culas\b", "Partículas Max"),
    (r"\bpart[ií]culas\s+Max\b", "Partículas Max"),
    (r"\bbatallas?\s+de\s+Max\b", "Combates Max"),
    (r"\bCaramelos?\s+R\s+XL\b", "Caramelos Raros XL"),
    (r"\bAmulet\s+Suerte\b", "Amuleto de la Suerte"),
    (r"\bChoose\s+Your\s+Path\b", "Elige tu camino"),
    (r"\bGO\s+Battle\s+League\b", "Liga Combates GO"),
    (r"\bPok[eé]Stops?\b", "Poképaradas"),
    (r"\bXP\b", "PX"),
    (r"\bShiny\b", "variocolor"),
    (r"\bShadow\s+([A-ZÁÉÍÓÚÑ][a-zA-ZÁÉÍÓÚÑáéíóúñ'\-]+)", r"\1 oscuro"),
    (r"\bGalarian\s+([A-ZÁÉÍÓÚÑ][a-zA-ZÁÉÍÓÚÑáéíóúñ'\-]+)", r"\1 de Galar"),
    (r"\bAlolan\s+([A-ZÁÉÍÓÚÑ][a-zA-ZÁÉÍÓÚÑáéíóúñ'\-]+)", r"\1 de Alola"),
    (r"\bHisuian\s+([A-ZÁÉÍÓÚÑ][a-zA-ZÁÉÍÓÚÑáéíóúñ'\-]+)", r"\1 de Hisui"),
    (r"\bPaldean\s+([A-ZÁÉÍÓÚÑ][a-zA-ZÁÉÍÓÚÑáéíóúñ'\-]+)", r"\1 de Paldea"),
    (r"\bM[uú]sculos?\s+Lluviosos?\b", "Módulos Cebo Lluvioso"),
    (r"\bCañ[oó]n\s+Cañ[oó]n\b", "Cañón Armadura"),
    (r"\bEspada\s+Lamentos\b", "Espada Lamento"),
    (r"\bbalizados\b", "habilitados"),
    (r"\[Makeup\]\s*", ""),
    (r"\bGigantamax\s+([A-ZÁÉÍÓÚÑ][a-zA-ZÁÉÍÓÚÑáéíóúñ'\-]+)", r"\1 Gigamax"),
    (r"\bGigantamax\b", "Gigamax"),
)


def _normalizar_es(texto: str) -> str:
    resultado = texto
    for patron, reemplazo in _REEMPLAZOS_ES:
        resultado = re.sub(patron, reemplazo, resultado, flags=re.IGNORECASE)
    return re.sub(r"\s{2,}", " ", resultado).strip()


def _aplicar_resultado(ev: dict, res: dict) -> bool:
    cambio = False
    titulo = _normalizar_es(str(res.get("titulo") or "").strip())
    desc = _normalizar_es(str(res.get("descripcion") or "").strip())
    if titulo and titulo != ev.get("titulo"):
        ev["titulo"] = titulo
        cambio = True
    if desc and len(desc) >= 20 and desc != ev.get("descripcion"):
        ev["descripcion"] = desc
        cambio = True
    for campo in ("bonos", "apariciones", "ataques_destacados"):
        val = res.get(campo)
        if isinstance(val, list):
            limpio = [_normalizar_es(str(x).strip()) for x in val if str(x).strip()]
            if limpio and not ev.get(campo):
                ev[campo] = limpio
                cambio = True

    texto_check = " ".join([
        str(ev.get("descripcion") or ""),
        " ".join(ev.get("bonos") or []),
    ]).lower()
    if "variocolor" in texto_check and not ev.get("variocolor"):
        ev["variocolor"] = True
        cambio = True

    return cambio


def main() -> int:
    parser = argparse.ArgumentParser(description="Enriquece eventos provisionales con texto real de fuente_url usando Gemini.")
    parser.add_argument("--eventos", type=Path, default=DEFAULT_EVENTS_PATH)
    parser.add_argument("--max-eventos", type=int, default=12)
    parser.add_argument("--model", type=str, default=os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite"))
    args = parser.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("::warning::GEMINI_API_KEY no configurada; se omite el enriquecimiento con LLM.")
        return 0

    if not args.eventos.exists():
        print(f"::warning::No existe {args.eventos}")
        return 0

    eventos = json.loads(args.eventos.read_text(encoding="utf-8"))
    if not isinstance(eventos, list):
        print("::error::config/eventos.json no es una lista JSON.")
        return 1

    candidatos = [ev for ev in eventos if isinstance(ev, dict) and _necesita_enriquecimiento(ev)]
    candidatos = candidatos[: max(0, args.max_eventos)]
    if not candidatos:
        print("No hay eventos provisionales pendientes de enriquecer.")
        return 0

    actualizados = 0
    for ev in candidatos:
        url = ev["fuente_url"]
        titulo = ev.get("titulo", "")
        try:
            texto = _descargar_texto_pagina(url)
            if len(texto) < 150:
                print(f"[OMITIDO] Texto muy corto en {url}")
                continue
            res = _llamar_gemini(api_key, args.model, titulo, texto)
            if res and _aplicar_resultado(ev, res):
                actualizados += 1
                print(f"[OK] {ev.get('titulo')}")
            else:
                print(f"[SIN CAMBIOS] {titulo}")
        except urllib.error.HTTPError as exc:
            detalle = exc.read().decode("utf-8", errors="ignore")[:300]
            print(f"::warning::Error HTTP {exc.code} en {exc.url} - evento='{titulo}' - {detalle}")
        except Exception as exc:
            print(f"::warning::No se pudo enriquecer '{titulo}': {exc}")
        time.sleep(12)

    if actualizados > 0:
        args.eventos.write_text(json.dumps(eventos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Resumen LLM: {actualizados} eventos enriquecidos de {len(candidatos)} evaluados.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())