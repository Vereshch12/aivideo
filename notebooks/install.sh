#!/bin/bash
# Скрипт установки зависимостей для блокнота генерации видео (Linux/macOS)

set -e  # Остановка при ошибке

echo "============================================================"
echo "🚀 УСТАНОВКА ЗАВИСИМОСТЕЙ ДЛЯ БЛОКНОТА ГЕНЕРАЦИИ ВИДЕО"
echo "============================================================"
echo ""

# Проверка Python
echo "🔍 Проверка Python..."
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 не найден"
    exit 1
fi

PYTHON_VERSION=$(python3 --version)
echo "✅ $PYTHON_VERSION"

# Проверка pip
echo ""
echo "🔍 Проверка pip..."
if ! command -v pip3 &> /dev/null; then
    echo "❌ pip3 не найден"
    echo "💡 Установите pip: python3 -m ensurepip --upgrade"
    exit 1
fi
echo "✅ pip установлен"

# Проверка GPU (опционально)
echo ""
echo "🔍 Проверка NVIDIA GPU..."
if command -v nvidia-smi &> /dev/null; then
    nvidia-smi --query-gpu=name --format=csv,noheader | head -1 | while read gpu; do
        echo "✅ NVIDIA GPU обнаружена: $gpu"
    done
else
    echo "⚠️  nvidia-smi не найден (GPU может быть не обнаружена)"
fi

# Обновление pip
echo ""
echo "🔄 Обновление pip..."
python3 -m pip install --upgrade pip

# Установка зависимостей
echo ""
echo "📦 Установка зависимостей..."
echo "Это может занять несколько минут..."
echo ""

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REQUIREMENTS_FILE="$SCRIPT_DIR/requirements.txt"

if [ ! -f "$REQUIREMENTS_FILE" ]; then
    echo "❌ Файл requirements.txt не найден в $SCRIPT_DIR"
    exit 1
fi

python3 -m pip install --upgrade -r "$REQUIREMENTS_FILE"

# Проверка установки
echo ""
echo "🔍 Проверка установки ключевых библиотек..."
python3 -c "
import sys
packages = {
    'torch': 'PyTorch',
    'transformers': 'Transformers',
    'diffusers': 'Diffusers',
    'bitsandbytes': 'BitsAndBytes',
    'PIL': 'Pillow',
    'ipywidgets': 'IPyWidgets',
    'jupyter': 'Jupyter'
}

all_ok = True
for module, name in packages.items():
    try:
        if module == 'PIL':
            __import__('PIL')
        else:
            __import__(module)
        print(f'   ✅ {name}')
    except ImportError:
        print(f'   ❌ {name} не установлен')
        all_ok = False

sys.exit(0 if all_ok else 1)
"

if [ $? -eq 0 ]; then
    echo ""
    echo "============================================================"
    echo "✅ УСТАНОВКА ЗАВЕРШЕНА!"
    echo "============================================================"
    echo ""
    echo "📝 Следующие шаги:"
    echo "   1. Запустите Jupyter: jupyter notebook"
    echo "   2. Откройте блокнот: video_generation_pipeline.ipynb"
    echo "   3. Выполните ячейки последовательно"
    echo ""
else
    echo ""
    echo "⚠️  Некоторые библиотеки не установлены"
    exit 1
fi
