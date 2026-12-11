"""Bundle Lattice-spring lab into one self-contained index.html.

Inlines three.js r128 + OrbitControls (MIT), manifold-3d 3.5.5 (Apache-2.0;
JS and WASM), the core modules, the UI script and the JSON content, presets and
material data into src/index.html, so the page works offline as a local file
and on GitHub Pages (no fetches at run time).

Usage:  python3 build.py        (standard library only)
"""

from __future__ import annotations

import base64
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
VENDOR = HERE / "vendor"
OUT = HERE / "index.html"

# Core modules in dependency order. They are ES modules for Node; here they
# share one function scope, exposed as window.Core.
CORE = [
    "core/units.js",
    "core/lattices/rhombic.js",
    "core/lattices/slicer.js",
    "core/lattices/index.js",
    "core/spec.js",
    "core/model.js",
    "core/coupons.js",
    "core/geometry.js",
    "core/export.js",
]


def classic_manifold(src: str) -> str:
    src = src.replace("import.meta.url", '"https://localhost/manifold.js"')
    assert src.rstrip().endswith("export default Module;"), "unexpected manifold.js ending"
    return src.rstrip()[: -len("export default Module;")] + "window.ManifoldModule=Module;\n"


def core_bundle() -> str:
    body, names = [], []
    for rel in CORE:
        src = (HERE / rel).read_text()
        src = re.sub(r'^import [^;]+;\n', "", src, flags=re.M)
        src = re.sub(r'^export \{[^}]*\};\n', "", src, flags=re.M)
        names += re.findall(r"^export (?:const|function|class) (\w+)", src, flags=re.M)
        src = re.sub(r"^export ", "", src, flags=re.M)
        assert not re.search(r"^\s*(import|export)\b", src, flags=re.M), rel
        body.append(f"// ---- {rel}\n{src}")
    return "window.Core=(()=>{\n" + "\n".join(body) + f"\nreturn {{{', '.join(names)}}};\n}})();\n"


def data_bundle() -> str:
    presets = [json.loads(p.read_text()) for p in sorted((HERE / "data" / "presets").glob("*.json"))]
    content = json.loads((HERE / "content" / "en.json").read_text())
    materials = json.loads((HERE / "data" / "materials.json").read_text())
    return (f"window.CONTENT={json.dumps(content)};\nwindow.PRESETS={json.dumps(presets)};\n"
            f"window.MATERIALS={json.dumps(materials)};\n")


def safe(js: str) -> str:
    return js.replace("</script", "<\\/script")


def main() -> None:
    page = (HERE / "src" / "index.html").read_text()
    parts = {
        "/*__THREE__*/": (VENDOR / "three.min.js").read_text(),
        "/*__ORBIT__*/": (VENDOR / "OrbitControls.js").read_text(),
        "/*__MANIFOLD__*/": classic_manifold((VENDOR / "manifold.js").read_text()),
        "/*__CORE__*/": core_bundle(),
        "/*__DATA__*/": data_bundle(),
        "/*__APP__*/": (HERE / "src" / "app.js").read_text(),
        "__WASM_B64__": base64.b64encode((VENDOR / "manifold.wasm").read_bytes()).decode(),
    }
    for key, value in parts.items():
        assert page.count(key) == 1, key
        page = page.replace(key, safe(value))
    OUT.write_text(page)
    print(f"wrote {OUT.name} ({OUT.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
