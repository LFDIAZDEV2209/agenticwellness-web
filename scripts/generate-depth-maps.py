"""Genera los mapas de profundidad de las fotos de la landing.

Los usa `<img-auto-parallax src-depth="...">`: el navegador solo descarga un PNG
en gris (decenas de KB) en lugar del modelo ONNX de 19 MB. Regenerar cuando
cambie una foto o se quiera otro modelo/resolución.

Requisitos: Python 3 con Pillow y Node 22+ (npx descarga la versión fijada de
`img-auto-parallax-build`). Ejecutar desde la raíz del repo:

    python scripts/generate-depth-maps.py

El script convierte temporalmente los WebP a PNG (el build solo lee JPEG/PNG),
calcula la profundidad y deja cada `.depth.png` junto a su imagen original.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

# Nombre de salida -> WebP de origen (se usa la variante de mayor tamaño).
SOURCES = {
    "hero-runner-v1": ROOT / "public/media/hero-runner-v1-1200.webp",
    "nutrition-bowl": ROOT / "src/assets/aw/nutrition-bowl.webp",
    "workout-home": ROOT / "src/assets/aw/workout-home.webp",
    "sleep": ROOT / "src/assets/aw/sleep.webp",
    "community": ROOT / "src/assets/aw/community.webp",
    "watch-rings": ROOT / "src/assets/aw/watch-rings.webp",
    "hydration": ROOT / "src/assets/aw/hydration.webp",
}

DESTINATIONS = {
    "hero-runner-v1": ROOT / "public/media/hero-runner-v1.depth.png",
    **{
        name: ROOT / f"src/assets/aw/{name}.depth.png"
        for name in SOURCES
        if name != "hero-runner-v1"
    },
}

BUILD_VERSION = "img-auto-parallax-build@0.3.1"


def main() -> int:
    missing = [str(p) for p in SOURCES.values() if not p.exists()]
    if missing:
        print("Faltan imágenes de origen:\n  " + "\n  ".join(missing), file=sys.stderr)
        return 1

    with tempfile.TemporaryDirectory(prefix="iap-depth-") as tmp:
        tmp_dir = Path(tmp)
        for name, source in SOURCES.items():
            with Image.open(source) as image:
                image.convert("RGB").save(tmp_dir / f"{name}.png", "PNG")

        # El CLI genera <nombre>.depth.png junto a cada PNG temporal.
        # En Windows `npx` es npx.cmd: hay que resolver la ruta real.
        npx = shutil.which("npx") or "npx"
        subprocess.run(
            [
                npx,
                "--yes",
                BUILD_VERSION,
                "precompute",
                f"{tmp_dir.as_posix()}/*.png",
            ],
            check=True,
        )

        for name, destination in DESTINATIONS.items():
            shutil.copyfile(tmp_dir / f"{name}.depth.png", destination)
            size_kb = destination.stat().st_size / 1024
            print(f"  {destination.relative_to(ROOT)}  ({size_kb:.1f} KB)")

    print(f"\n{len(DESTINATIONS)} mapas de profundidad actualizados.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
