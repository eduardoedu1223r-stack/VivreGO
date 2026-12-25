import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ARCHIVOS = (ROOT / "config" / "guias.json", ROOT / "config" / "eventos.json")
URL_RE = re.compile(r"https?://[^\s\"'<>\)\]]+")
HEADERS = {"User-Agent": "VivreGO-LinkCheck/1.0"}
CODIGOS_DUROS = {404, 410}


def extraer_urls(ruta: Path) -> set[str]:
    if not ruta.is_file():
        return set()
    texto = ruta.read_text(encoding="utf-8")
    return {u.rstrip(".,;") for u in URL_RE.findall(texto)}


def probar_url(url: str, timeout: int = 8) -> tuple[bool, int | None, str]:
    for metodo in ("HEAD", "GET"):
        req = urllib.request.Request(url, headers=HEADERS, method=metodo)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                code = getattr(resp, "status", 200)
                if 200 <= code < 400:
                    return True, code, str(code)
                return False, code, f"HTTP {code}"
        except urllib.error.HTTPError as exc:
            if metodo == "HEAD" and exc.code in (403, 405, 429):
                continue
            return False, exc.code, f"HTTP {exc.code}"
        except Exception as exc:
            if metodo == "HEAD":
                continue
            return False, None, str(exc)
    return False, None, "sin respuesta"


def escribir_resumen(resultados: list[tuple[str, bool, int | None, str]]) -> None:
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not summary_path:
        return
    lineas = [
        "### Verificación de enlaces externos",
        "",
        "| Estado | Código | URL |",
        "|---|---|---|",
    ]
    for url, ok, code, info in resultados:
        if ok:
            estado = "OK"
        elif code in CODIGOS_DUROS:
            estado = "ROTO"
        else:
            estado = "AVISO"
        lineas.append(f"| {estado} | {info} | {url} |")
    Path(summary_path).write_text("\n".join(lineas) + "\n", encoding="utf-8")


def main() -> None:
    urls = sorted({u for ruta in ARCHIVOS for u in extraer_urls(ruta)})
    if not urls:
        print("No se encontraron URLs externas en config/.")
        return

    resultados = []
    duros = []
    avisos = []

    for u in urls:
        ok, code, info = probar_url(u)
        resultados.append((u, ok, code, info))
        etiqueta = "OK" if ok else ("FAIL" if code in CODIGOS_DUROS else "WARN")
        print(f"[{etiqueta}] {info:>8}  {u}")
        if not ok:
            if code in CODIGOS_DUROS:
                duros.append((u, info))
            else:
                avisos.append((u, info))

    escribir_resumen(resultados)

    for u, info in avisos:
        print(f"::warning::Enlace externo con aviso ({info}): {u}")
    for u, info in duros:
        print(f"::error::Enlace externo roto ({info}): {u}")

    print(f"Resumen: {len(urls)} revisados | {len(duros)} rotos | {len(avisos)} avisos.")
    if duros:
        sys.exit(1)


if __name__ == "__main__":
    main()