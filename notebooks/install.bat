@echo off
REM Скрипт установки зависимостей для блокнота генерации видео (Windows)

echo ============================================================
echo 🚀 УСТАНОВКА ЗАВИСИМОСТЕЙ ДЛЯ БЛОКНОТА ГЕНЕРАЦИИ ВИДЕО
echo ============================================================
echo.

REM Проверка Python
echo 🔍 Проверка Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python не найден
    echo 💡 Установите Python 3.8+ с https://www.python.org/
    pause
    exit /b 1
)
python --version
echo ✅ Python установлен

REM Проверка pip
echo.
echo 🔍 Проверка pip...
python -m pip --version >nul 2>&1
if errorlevel 1 (
    echo ❌ pip не найден
    echo 💡 Установите pip: python -m ensurepip --upgrade
    pause
    exit /b 1
)
echo ✅ pip установлен

REM Проверка GPU (опционально)
echo.
echo 🔍 Проверка NVIDIA GPU...
where nvidia-smi >nul 2>&1
if errorlevel 1 (
    echo ⚠️  nvidia-smi не найден (GPU может быть не обнаружена)
) else (
    echo ✅ NVIDIA GPU обнаружена
    nvidia-smi --query-gpu=name --format=csv,noheader | findstr /V "^$"
)

REM Обновление pip
echo.
echo 🔄 Обновление pip...
python -m pip install --upgrade pip

REM Установка зависимостей
echo.
echo 📦 Установка зависимостей...
echo Это может занять несколько минут...
echo.

set SCRIPT_DIR=%~dp0
set REQUIREMENTS_FILE=%SCRIPT_DIR%requirements.txt

if not exist "%REQUIREMENTS_FILE%" (
    echo ❌ Файл requirements.txt не найден в %SCRIPT_DIR%
    pause
    exit /b 1
)

python -m pip install --upgrade -r "%REQUIREMENTS_FILE%"

REM Проверка установки
echo.
echo 🔍 Проверка установки ключевых библиотек...
if exist "%SCRIPT_DIR%check_install.py" (
    python "%SCRIPT_DIR%check_install.py"
) else (
    echo ⚠️  Скрипт проверки не найден, пропускаем проверку
)

if errorlevel 1 (
    echo.
    echo ⚠️  Некоторые библиотеки не установлены
    echo 💡 Попробуйте установить вручную: python -m pip install -r requirements.txt
    pause
    exit /b 1
)

echo.
echo ============================================================
echo ✅ УСТАНОВКА ЗАВЕРШЕНА!
echo ============================================================
echo.
echo 📝 Следующие шаги:
echo    1. Запустите Jupyter: jupyter notebook
echo    2. Откройте блокнот: video_generation_pipeline.ipynb
echo    3. Выполните ячейки последовательно
echo.
echo 💡 Для проверки совместимости с Windows запустите:
echo    python test_windows_compatibility.py
echo.
pause
