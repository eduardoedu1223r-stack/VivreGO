# ... (mantener todo tu código existente de formats_php_2.py sin cambios) ...

class FormatsPhpError(Exception):
    """Error crítico al leer o parsear formats.php de PvPoke."""


def cargar_y_validar_formats_php(contenido_o_ruta, min_formatos=MIN_FORMATOS_PHP):
    """
    Lee (si es Path/str de ruta) y parsea formats.php exigiendo un mínimo de entradas.
    Lanza FormatsPhpError si la sintaxis cambió, está vacío o truncado.
    """
    from pathlib import Path

    if isinstance(contenido_o_ruta, Path) or (
        isinstance(contenido_o_ruta, str) and "\n" not in contenido_o_ruta and len(contenido_o_ruta) < 512
    ):
        ruta = Path(contenido_o_ruta)
        if not ruta.exists():
            raise FormatsPhpError(f"No existe el archivo {ruta}.")
        try:
            contenido_php = ruta.read_text(encoding="utf-8")
        except OSError as exc:
            raise FormatsPhpError(f"Error de lectura en {ruta.name}: {exc}") from exc
    else:
        contenido_php = str(contenido_o_ruta)

    formatos = parsear_formats_php(contenido_php)
    if not formatos:
        raise FormatsPhpError(
            "No se encontraron entradas válidas en $formats (¿PvPoke cambió la estructura de formats.php?)."
        )
    if len(formatos) < min_formatos:
        raise FormatsPhpError(
            f"Solo se parsearon {len(formatos)} entrada(s) en $formats "
            f"(mínimo esperado: {min_formatos}; archivo truncado o sintaxis modificada)."
        )
    return formatos