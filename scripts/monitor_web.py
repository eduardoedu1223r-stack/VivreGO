#!/usr/bin/env python3
"""Monitor HTTP post-despliegue para VivreGO.

Verifica HTTP 200, cuerpo no vacío y ausencia de placeholders sin sustituir
en las rutas críticas del sitio desplegado.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request

DEFAULT_URL = "https://vivrego.eduardoedu1223r.workers.dev"
DEFAULT_PATHS = (
    "/",
    "/liga-super/",
    "/liga-ultra/",
    "/liga-master/",
    "/equipos/",
    "/analizador-equipos/",
    "/calculadora-iv/",
    "/calculadora-tipos/",
    "/calendario-eventos/",
    "/movimientos/",
    "/cambios-temporada/",
    "/guias/",
    "/robots.txt",
    "/sitemap.xml",
    "/data/dex.json",
    "/data/eventos.json",
    "/data/formatos.json",
    "/data/moves_meta.json",
    "/data/cambios_meta.json",
    "/data/liga_super.json",
    "/data/liga_ultra.json",
    "/data/liga_master.json",
)
PLACEHOLDERS_PROHIBIDOS = ("__TS__", "__BUILD_HASH__", "__PAGE_TITLE__")
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) VivreGO-Monitor/1.0"
)


def verificar_ruta(
    base_url: str,
    ruta: str,
    *,
    reintentos: int = 3,
    espera: float = 4.0,
    timeout: float = 15.0,
    opener=None,
    sleep_fn=time.sleep,
) -> tuple[bool, str]:
    """Verifica una ruta con reintentos y devuelve (ok, detalle)."""
    url = f"{base_url.rstrip('/')}{ruta}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/json,application/xml;q=0.9,*/*;q=0.8",
        },
        method="GET",
    )
    fetch = opener or urllib.request.urlopen

    ultimo_error = "error desconocido"
    intentos = max(1, int(reintentos))
    for intento in range(1, intentos + 1):
        try:
            with fetch(req, timeout=timeout) as resp:
                status = getattr(resp, "status", None)
                if status is None and hasattr(resp, "getcode"):
                    status = resp.getcode()
                raw = resp.read()
                body = raw.decode("utf-8", errors="replace") if isinstance(raw, (bytes, bytearray)) else str(raw)
                if status != 200:
                    ultimo_error = f"HTTP {status}"
                elif not body.strip():
                    ultimo_error = "cuerpo vacío"
                else:
                    encontrados = [ph for ph in PLACEHOLDERS_PROHIBIDOS if ph in body]
                    if encontrados:
                        return False, f"{url} contiene placeholders sin sustituir: {', '.join(encontrados)}"
                    if ruta.endswith(".json"):
                        try:
                            parsed = json.loads(body)
                        except json.JSONDecodeError as exc:
                            return False, f"{url} devolvió JSON inválido: {exc}"
                        if not parsed:
                            return False, f"{url} devolvió JSON vacío"
                    return True, f"OK ({status}, {len(body)} bytes)"
        except urllib.error.HTTPError as exc:
            ultimo_error = f"HTTP {exc.code}"
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            ultimo_error = str(exc)

        if intento < intentos and espera > 0:
            sleep_fn(espera)

    return False, f"{url} falló tras {intentos} intento(s): {ultimo_error}"


def ejecutar_monitor(
    base_url: str,
    rutas=DEFAULT_PATHS,
    *,
    reintentos: int = 3,
    espera: float = 4.0,
    timeout: float = 15.0,
    opener=None,
    sleep_fn=time.sleep,
) -> tuple[bool, list[str]]:
    """Verifica todas las rutas críticas y devuelve (todo_ok, mensajes)."""
    mensajes = []
    todo_ok = True
    for ruta in rutas:
        ok, detalle = verificar_ruta(
            base_url,
            ruta,
            reintentos=reintentos,
            espera=espera,
            timeout=timeout,
            opener=opener,
            sleep_fn=sleep_fn,
        )
        mensajes.append(f"[{'OK' if ok else 'ERROR'}] {ruta}: {detalle}")
        if not ok:
            todo_ok = False
    return todo_ok, mensajes


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Monitor HTTP post-despliegue de VivreGO.")
    parser.add_argument("--url", default=DEFAULT_URL, help="URL base del sitio desplegado.")
    parser.add_argument("--reintentos", type=int, default=3, help="Reintentos por ruta (defecto: 3).")
    parser.add_argument("--espera", type=float, default=4.0, help="Segundos entre reintentos (defecto: 4).")
    parser.add_argument("--timeout", type=float, default=15.0, help="Timeout por petición en segundos.")
    args = parser.parse_args(argv)

    ok, mensajes = ejecutar_monitor(
        args.url,
        reintentos=args.reintentos,
        espera=args.espera,
        timeout=args.timeout,
    )
    for msg in mensajes:
        print(msg)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
