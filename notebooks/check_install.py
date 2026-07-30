#!/usr/bin/env python3
"""
Вспомогательный скрипт для проверки установки библиотек (используется в install.bat)
"""

import sys

packages = {
    "torch": "PyTorch",
    "transformers": "Transformers",
    "diffusers": "Diffusers",
    "bitsandbytes": "BitsAndBytes",
    "PIL": "Pillow",
    "ipywidgets": "IPyWidgets",
    "jupyter": "Jupyter"
}

all_ok = True
for module, name in packages.items():
    try:
        if module == "PIL":
            __import__("PIL")
        else:
            __import__(module)
        print(f"   ✅ {name}")
    except ImportError:
        print(f"   ❌ {name} не установлен")
        all_ok = False

sys.exit(0 if all_ok else 1)

