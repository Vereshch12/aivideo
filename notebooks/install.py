#!/usr/bin/env python3
"""
Скрипт для установки всех необходимых зависимостей для блокнота генерации видео.
Работает на всех платформах (Windows, Linux, macOS).
"""

import sys
import subprocess
import os
from pathlib import Path

def check_python():
    """Проверка версии Python"""
    if sys.version_info < (3, 8):
        print("❌ Требуется Python 3.8 или выше")
        print(f"Текущая версия: {sys.version}")
        return False
    print(f"✅ Python {sys.version.split()[0]}")
    return True

def check_pip():
    """Проверка наличия pip"""
    try:
        import pip
        print("✅ pip установлен")
        return True
    except ImportError:
        print("❌ pip не установлен")
        return False

def check_gpu():
    """Проверка наличия NVIDIA GPU"""
    try:
        result = subprocess.run(
            ["nvidia-smi"],
            capture_output=True,
            text=True,
            timeout=5
        )
        if result.returncode == 0:
            print("✅ NVIDIA GPU обнаружена")
            # Извлекаем информацию о GPU
            lines = result.stdout.split('\n')
            for line in lines:
                if 'GeForce' in line or 'RTX' in line or 'GTX' in line:
                    print(f"   {line.strip()}")
            return True
        else:
            print("⚠️  nvidia-smi не доступен, но это не критично")
            return False
    except (subprocess.TimeoutExpired, FileNotFoundError):
        print("⚠️  NVIDIA GPU не обнаружена или nvidia-smi не установлен")
        print("   Блокнот может работать на CPU, но будет очень медленно")
        return False

def upgrade_pip():
    """Обновление pip до последней версии"""
    print("\n🔄 Обновление pip...")
    try:
        subprocess.check_call([
            sys.executable, "-m", "pip", "install", "--upgrade", "pip"
        ])
        print("✅ pip обновлен")
        return True
    except subprocess.CalledProcessError:
        print("⚠️  Не удалось обновить pip, продолжаем...")
        return False

def install_requirements():
    """Установка зависимостей из requirements.txt"""
    script_dir = Path(__file__).parent
    requirements_file = script_dir / "requirements.txt"
    
    if not requirements_file.exists():
        print(f"❌ Файл {requirements_file} не найден")
        return False
    
    print(f"\n📦 Установка зависимостей из {requirements_file}...")
    print("Это может занять несколько минут...\n")
    
    try:
        # Установка с обновлением существующих пакетов
        subprocess.check_call([
            sys.executable, "-m", "pip", "install", 
            "--upgrade", "-r", str(requirements_file)
        ])
        print("\n✅ Все зависимости успешно установлены!")
        return True
    except subprocess.CalledProcessError as e:
        print(f"\n❌ Ошибка при установке зависимостей: {e}")
        print("\n💡 Попробуйте установить вручную:")
        print(f"   {sys.executable} -m pip install -r {requirements_file}")
        return False

def verify_installation():
    """Проверка установки ключевых библиотек"""
    print("\n🔍 Проверка установки ключевых библиотек...")
    
    key_packages = {
        "torch": "PyTorch",
        "transformers": "Transformers",
        "diffusers": "Diffusers",
        "bitsandbytes": "BitsAndBytes",
        "PIL": "Pillow",
        "ipywidgets": "IPyWidgets",
        "jupyter": "Jupyter"
    }
    
    all_ok = True
    for module, name in key_packages.items():
        try:
            if module == "PIL":
                __import__("PIL")
            else:
                __import__(module)
            print(f"   ✅ {name}")
        except ImportError:
            print(f"   ❌ {name} не установлен")
            all_ok = False
    
    if all_ok:
        print("\n✅ Все ключевые библиотеки установлены!")
    else:
        print("\n⚠️  Некоторые библиотеки не установлены")
    
    return all_ok

def main():
    """Основная функция"""
    print("=" * 60)
    print("🚀 УСТАНОВКА ЗАВИСИМОСТЕЙ ДЛЯ БЛОКНОТА ГЕНЕРАЦИИ ВИДЕО")
    print("=" * 60)
    print()
    
    # Проверки
    if not check_python():
        sys.exit(1)
    
    if not check_pip():
        print("\n💡 Установите pip:")
        print("   python -m ensurepip --upgrade")
        sys.exit(1)
    
    check_gpu()
    
    # Обновление pip
    upgrade_pip()
    
    # Установка зависимостей
    if not install_requirements():
        sys.exit(1)
    
    # Проверка установки
    verify_installation()
    
    print("\n" + "=" * 60)
    print("✅ УСТАНОВКА ЗАВЕРШЕНА!")
    print("=" * 60)
    print("\n📝 Следующие шаги:")
    print("   1. Запустите Jupyter: jupyter notebook")
    print("   2. Откройте блокнот: video_generation_pipeline.ipynb")
    print("   3. Выполните ячейки последовательно")
    print()

if __name__ == "__main__":
    main()
