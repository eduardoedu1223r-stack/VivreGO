import re
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ARCHIVOS = (ROOT / "config" / "guias.json", ROOT / "config" / "eventos.json")
URL_RE = re.compile(r"https?://[^\s\"'<>\)\]]+")
HEADERS = {"User-Agent": "VivreGO-LinkCheck/1.0"}


def extraer_urls(ruta: Path) -> set[str]:
    if not ruta.is_file():
        return set()
    texto = ruta.read_text(encoding="utf-8")
    return {u.rstrip(".,;") for u in URL_RE.findall(texto)}


def probar_url(url: str, timeout: int = 8) -> tuple[bool, str]:
    for metodo in ("HEAD", "GET"):
        req = urllib.request.Request(url, headers=HEADERS, method=metodo)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                code = getattr(resp, "status", 200)
                if 200 <= code < 400:
                    return True, str(code)
                return False, f"HTTP {code}"
        except urllib.error.HTTPError as exc:
            if metodo == "HEAD" and exc.code in (403, 405, 429):
                continue
            return False, f"HTTP {exc.code}"
        except Exception as exc:
            if metodo == "HEAD":
                continue
            return False, str(exc)
    return False, "sin respuesta"


def main() -> None:
    urls = sorted({u for ruta in ARCHIVOS for u in extraer_urls(ruta)})
    if not urls:
        print("No se encontraron URLs externas en config/.")
        return
    rotas = []
    for u in urls:
        ok, info = probar_url(u)
        estado = "OK" if ok else "WARN"
        print(f"[{estado}] {info:>8}  {u}")
        if not ok:
            rotas.append((u, info))
    if rotas:
        for u, info in rotas:
            print(f"::warning::Enlace externo con problema ({info}): {u}")
        print(f"Resumen: {len(rotas)} aviso(s) de {len(urls)} enlace(s) revisado(s).")
    else:
        print(f"Resumen: {len(urls)} enlace(s) externo(s) OK.")


if __name__ == "__main__":
    main()