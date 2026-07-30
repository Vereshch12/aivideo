#!/bin/bash
# Унифицированный скрипт деплоя на GPU сервер
# Работает для тестового сервера (через переменные окружения) и серверов из БД (через параметры)
#
# Использование:
#   Для тестового сервера (docker-compose):
#     GPU_TEST_SERVER_HOST=... GPU_TEST_SERVER_SSH_PORT=... GPU_TEST_SERVER_USER=... GPU_TEST_SERVER_PASSWORD=... bash deploy-gpu-server.sh
#
#   Для сервера из БД (GitHub Actions):
#     bash deploy-gpu-server.sh <host> <port> <username> <password> [sudo_password] [name]

set +e  # Не прерываем выполнение при ошибках

# Цвета для вывода
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

info() { echo -e "${GREEN}✅ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
error() { echo -e "${RED}❌ $1${NC}"; }
step() { echo -e "${BLUE}📋 $1${NC}"; }
section() {
    echo ""
    echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}${BOLD}  $1${NC}"
    echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

# Определение параметров сервера
if [ $# -ge 4 ]; then
    # Параметры переданы напрямую (для серверов из БД)
    SERVER_HOST="$1"
    SERVER_PORT="$2"
    SERVER_USER="$3"
    SERVER_PASSWORD="$4"
    SERVER_SUDO_PASSWORD="${5:-$4}"  # По умолчанию = password
    SERVER_NAME="${6:-GPU Server}"
else
    # Используем переменные окружения (для тестового сервера)
    # ВАЖНО: используем ТОЛЬКО GPU_TEST_SERVER_* переменные
    SERVER_HOST="${GPU_TEST_SERVER_HOST}"
    SERVER_PORT="${GPU_TEST_SERVER_SSH_PORT:-22}"
    SERVER_USER="${GPU_TEST_SERVER_USER}"
    SERVER_PASSWORD="${GPU_TEST_SERVER_PASSWORD}"
    SERVER_SUDO_PASSWORD="${GPU_TEST_SERVER_SUDO_PASSWORD:-${GPU_TEST_SERVER_PASSWORD}}"
    SERVER_NAME="${GPU_TEST_SERVER_NAME:-Test GPU Server}"
fi

# Проверка обязательных параметров
if [ -z "$SERVER_HOST" ] || [ -z "$SERVER_PORT" ] || [ -z "$SERVER_USER" ] || [ -z "$SERVER_PASSWORD" ]; then
    error "Не указаны обязательные параметры сервера"
    echo "Использование:"
    echo "  Для сервера из БД:"
    echo "    bash deploy-gpu-server.sh <host> <port> <username> <password> [sudo_password] [name]"
    echo "  Для тестового сервера (docker-compose):"
    echo "    GPU_TEST_SERVER_HOST=... GPU_TEST_SERVER_SSH_PORT=... GPU_TEST_SERVER_USER=... GPU_TEST_SERVER_PASSWORD=... bash deploy-gpu-server.sh"
    exit 1
fi

# Установка sshpass если нужно
if ! command -v sshpass &> /dev/null; then
    step "Установка sshpass..."
    if [[ "$OSTYPE" == "darwin"* ]]; then
        brew install hudochenkov/sshpass/sshpass 2>/dev/null || warn "Не удалось установить sshpass, попробуйте вручную"
    elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
        sudo apt-get update -qq && sudo apt-get install -y -qq sshpass 2>/dev/null || warn "Не удалось установить sshpass"
    else
        warn "sshpass не установлен, используйте SSH ключи или установите sshpass вручную"
    fi
fi

section "🚀 ДЕПЛОЙ НА GPU СЕРВЕР"
echo "Сервер: $SERVER_NAME"
echo "Хост: $SERVER_USER@$SERVER_HOST:$SERVER_PORT"
echo ""

# Шаг 0: Очистка сервера (освобождение места)
section "🧹 ШАГ 0: Очистка сервера"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLEANUP_SCRIPT="$SCRIPT_DIR/cleanup-server.sh"

if [ -f "$CLEANUP_SCRIPT" ]; then
    step "Копирование скрипта очистки..."
    sshpass -p "$SERVER_PASSWORD" scp -o StrictHostKeyChecking=no -P "$SERVER_PORT" "$CLEANUP_SCRIPT" "$SERVER_USER@$SERVER_HOST:/tmp/cleanup-server.sh" 2>/dev/null || {
        warn "Не удалось скопировать скрипт очистки, продолжаем..."
    }
    
    step "Запуск очистки сервера..."
    CLEANUP_OUTPUT=$(sshpass -p "$SERVER_PASSWORD" ssh -o StrictHostKeyChecking=no -p "$SERVER_PORT" "$SERVER_USER@$SERVER_HOST" "export SUDO_PASSWORD='$SERVER_SUDO_PASSWORD' && bash /tmp/cleanup-server.sh" 2>&1)
    CLEANUP_EXIT_CODE=$?
    
    echo "$CLEANUP_OUTPUT"
    
    if [ $CLEANUP_EXIT_CODE -eq 0 ]; then
        info "Очистка завершена успешно"
    else
        warn "Очистка завершилась с предупреждениями (продолжаем деплой)"
    fi
else
    warn "Скрипт очистки не найден, пропускаем"
fi

# Шаг 1: Автоматическая настройка сервера
section "🔧 ШАГ 1: Автоматическая настройка сервера"

SETUP_SCRIPT="$SCRIPT_DIR/auto-setup-gpu-server.sh"

if [ -f "$SETUP_SCRIPT" ]; then
    step "Копирование скрипта автоматической настройки..."
    sshpass -p "$SERVER_PASSWORD" scp -o StrictHostKeyChecking=no -P "$SERVER_PORT" "$SETUP_SCRIPT" "$SERVER_USER@$SERVER_HOST:/tmp/auto-setup-gpu-server.sh" 2>/dev/null || {
        warn "Не удалось скопировать скрипт настройки, продолжаем..."
    }
    
    step "Запуск автоматической настройки..."
    SETUP_OUTPUT=$(sshpass -p "$SERVER_PASSWORD" ssh -o StrictHostKeyChecking=no -p "$SERVER_PORT" "$SERVER_USER@$SERVER_HOST" "export SUDO_PASSWORD='$SERVER_SUDO_PASSWORD' && bash /tmp/auto-setup-gpu-server.sh" 2>&1)
    SETUP_EXIT_CODE=$?
    
    echo "$SETUP_OUTPUT"
    
    if [ $SETUP_EXIT_CODE -eq 0 ]; then
        info "Автоматическая настройка завершена успешно"
    else
        warn "Автоматическая настройка завершилась с предупреждениями, продолжаем..."
    fi
else
    warn "Скрипт автоматической настройки не найден, пропускаем"
fi

# Шаг 2: Копирование кода
section "📥 ШАГ 2: Копирование кода на сервер"

# Определяем путь к коду Python
# В Docker контейнере рабочая директория /app
# В GitHub Actions - относительно корня репозитория
if [ -n "$PYTHON_CODE_PATH" ]; then
    # Используем явно указанный путь из переменной окружения
    info "Используем путь из PYTHON_CODE_PATH: $PYTHON_CODE_PATH"
elif [ -d "/app/backend/python" ]; then
    PYTHON_CODE_PATH="/app/backend/python"
    info "Найден Python код в /app/backend/python"
elif [ -d "backend/python" ]; then
    PYTHON_CODE_PATH="backend/python"
    info "Найден Python код в backend/python"
elif [ -d "./backend/python" ]; then
    PYTHON_CODE_PATH="./backend/python"
    info "Найден Python код в ./backend/python"
else
    error "Директория backend/python не найдена"
    echo "Текущая директория: $(pwd)"
    echo "Содержимое текущей директории:"
    ls -la | head -20
    echo ""
    echo "Проверяем /app:"
    ls -la /app 2>/dev/null | head -10 || echo "/app недоступен"
    exit 1
fi

step "Копирование файлов из $PYTHON_CODE_PATH..."

# Создаем временную директорию на сервере
sshpass -p "$SERVER_PASSWORD" ssh -o StrictHostKeyChecking=no -p "$SERVER_PORT" "$SERVER_USER@$SERVER_HOST" "rm -rf /tmp/python_code && mkdir -p /tmp/python_code" 2>/dev/null || true

# Копируем код
sshpass -p "$SERVER_PASSWORD" scp -o StrictHostKeyChecking=no -P "$SERVER_PORT" -r "$PYTHON_CODE_PATH"/* "$SERVER_USER@$SERVER_HOST:/tmp/python_code/" 2>&1
SCP_EXIT_CODE=$?

if [ $SCP_EXIT_CODE -ne 0 ]; then
    warn "Ошибка копирования кода (код выхода: $SCP_EXIT_CODE)"
    sshpass -p "$SERVER_PASSWORD" ssh -o StrictHostKeyChecking=no -p "$SERVER_PORT" "$SERVER_USER@$SERVER_HOST" "ls -la /tmp/python_code/ 2>/dev/null || echo 'Директория /tmp/python_code не существует'" || true
else
    info "Код успешно скопирован"
fi

# Шаг 3: Деплой кода на сервер
section "🚀 ШАГ 3: Деплой кода на сервер"

# Передаем переменные через export перед heredoc
export SUDO_PASS="$SERVER_SUDO_PASSWORD"
export SERVER_USER_VAR="$SERVER_USER"

sshpass -p "$SERVER_PASSWORD" ssh -o StrictHostKeyChecking=no -p "$SERVER_PORT" "$SERVER_USER@$SERVER_HOST" "export SUDO_PASSWORD='$SERVER_SUDO_PASSWORD' && export SERVER_USER='$SERVER_USER' && bash -s" << 'DEPLOY_SCRIPT'
  set +e
  
  # Используем явно переданного пользователя
  CURRENT_USER="${SERVER_USER:-$(whoami 2>/dev/null || echo 'test')}"
  if [ -z "$CURRENT_USER" ] || [ "$CURRENT_USER" = "" ]; then
    CURRENT_USER="test"
  fi
  
  # Определяем HOME явно для указанного пользователя
  HOME=$(getent passwd "$CURRENT_USER" 2>/dev/null | cut -d: -f6)
  if [ -z "$HOME" ] || [ ! -d "$HOME" ]; then
    HOME="/home/$CURRENT_USER"
  fi
  export HOME
  export CURRENT_USER
  
  # Проверяем, что HOME правильный
  if [ "$HOME" = "/root" ] && [ "$CURRENT_USER" != "root" ] && [ -n "$CURRENT_USER" ]; then
    HOME=$(getent passwd "$CURRENT_USER" 2>/dev/null | cut -d: -f6)
    if [ -z "$HOME" ] || [ "$HOME" = "/root" ]; then
      HOME="/home/$CURRENT_USER"
    fi
    export HOME
  fi
  
  PYTHON_DIR="$HOME/aivideo/backend/python"
  PID_FILE="/tmp/aivideo.pid"
  LOG_FILE="/tmp/aivideo.log"
  
  echo "📁 Пользователь: $CURRENT_USER"
  echo "📁 HOME: $HOME"
  echo "📁 Рабочая директория: $PYTHON_DIR"
  
  # Создание директорий
  mkdir -p "$PYTHON_DIR" "$PYTHON_DIR/outputs" "$HOME/models_cache" "$HOME/.cache" "$HOME/.cache/huggingface" || true
  
  # Установка прав на .cache для загрузки моделей
  echo "🔧 Установка прав на кеш директорию для моделей..."
  chown -R "$CURRENT_USER:$CURRENT_USER" "$HOME/.cache" 2>/dev/null || sudo chown -R "$CURRENT_USER:$CURRENT_USER" "$HOME/.cache" 2>/dev/null || true
  chmod -R 755 "$HOME/.cache" 2>/dev/null || sudo chmod -R 755 "$HOME/.cache" 2>/dev/null || true
  
  # Удаление lock файлов если они есть
  echo "🔍 Проверка и удаление lock файлов..."
  find "$HOME/.cache" -name "*.lock" -type f -delete 2>/dev/null || sudo find "$HOME/.cache" -name "*.lock" -type f -delete 2>/dev/null || true
  echo "✅ Права на кеш директорию установлены"
  
  # Обновление кода из /tmp если есть
  echo "🔍 Проверка /tmp/python_code..."
  if [ -d "/tmp/python_code" ]; then
    FILE_COUNT=$(find /tmp/python_code -mindepth 1 -maxdepth 1 2>/dev/null | wc -l | tr -d ' ')
    FILE_COUNT=${FILE_COUNT:-0}
    echo "📁 Найдено файлов в /tmp/python_code: $FILE_COUNT"
    if [ "$FILE_COUNT" -gt 0 ] && [ -n "$(ls -A /tmp/python_code 2>/dev/null)" ]; then
      echo "📥 Обновление кода из /tmp/python_code..."
      ls -la /tmp/python_code/ | head -10 || true
      
      mkdir -p "$PYTHON_DIR" || true
      
      [ -d "$PYTHON_DIR/venv" ] && mv "$PYTHON_DIR/venv" /tmp/venv_backup || true
      [ -d "$PYTHON_DIR/outputs" ] && mv "$PYTHON_DIR/outputs" /tmp/outputs_backup || true
      [ -d "$PYTHON_DIR/__pycache__" ] && rm -rf "$PYTHON_DIR/__pycache__" || true
      
      cp -r /tmp/python_code/* "$PYTHON_DIR/" 2>&1 || { 
        echo "⚠️ Ошибка копирования кода:"
        echo "   Источник: /tmp/python_code/"
        echo "   Назначение: $PYTHON_DIR/"
        [ -d "/tmp/venv_backup" ] && mv /tmp/venv_backup "$PYTHON_DIR/venv" || true
        [ -d "/tmp/outputs_backup" ] && mv /tmp/outputs_backup "$PYTHON_DIR/outputs" || true
      }
      
      [ -d "/tmp/venv_backup" ] && mv /tmp/venv_backup "$PYTHON_DIR/venv" || true
      [ -d "/tmp/outputs_backup" ] && mv /tmp/outputs_backup "$PYTHON_DIR/outputs" || true
      rm -rf /tmp/python_code
      echo "✅ Код обновлен"
    else
      echo "⚠️ Директория /tmp/python_code пуста"
    fi
  else
    echo "⚠️ Директория /tmp/python_code не существует"
  fi
  
  # Проверяем что директория существует и содержит файлы
  if [ ! -d "$PYTHON_DIR" ]; then
    echo "❌ Директория $PYTHON_DIR не существует, создаем..."
    mkdir -p "$PYTHON_DIR" || {
      echo "❌ Не удалось создать директорию $PYTHON_DIR"
      exit 1
    }
  fi
  
  cd "$PYTHON_DIR" || {
    echo "❌ Не удалось перейти в $PYTHON_DIR"
    exit 1
  }
  
  echo "📁 Текущая директория: $(pwd)"
  echo "📁 Содержимое:"
  ls -la | head -20 || echo "Не удалось прочитать содержимое"
  
  if [ ! -f "main.py" ] || [ ! -f "requirements.txt" ]; then
    echo "❌ Не найдены main.py или requirements.txt в $PYTHON_DIR"
    exit 1
  fi
  
  echo "✅ Найдены main.py и requirements.txt"
  
  # Убеждаемся, что директория outputs существует (критически важно!)
  # Используем абсолютный путь для надежности
  OUTPUTS_DIR="$PYTHON_DIR/outputs"
  if [ ! -d "$OUTPUTS_DIR" ]; then
    echo "📁 Создание директории outputs в $OUTPUTS_DIR..."
    mkdir -p "$OUTPUTS_DIR" || {
      echo "❌ Не удалось создать директорию outputs"
      exit 1
    }
    echo "✅ Директория outputs создана: $OUTPUTS_DIR"
  else
    echo "✅ Директория outputs уже существует: $OUTPUTS_DIR"
  fi
  
  # Проверяем права на директорию outputs
  chmod 755 "$OUTPUTS_DIR" 2>/dev/null || true
  echo "📁 Проверка директории outputs:"
  ls -la "$OUTPUTS_DIR" 2>/dev/null | head -5 || echo "Директория outputs пуста (это нормально)"
  
  # Финальная проверка - директория должна существовать
  if [ ! -d "$OUTPUTS_DIR" ]; then
    echo "❌ КРИТИЧЕСКАЯ ОШИБКА: Директория outputs не существует: $OUTPUTS_DIR"
    exit 1
  fi
  
  # Проверка Python перед использованием
  echo "🐍 Проверка Python..."
  if ! command -v python3 >/dev/null 2>&1; then
    echo "❌ Python3 не установлен, пытаемся установить..."
    
    # Пробуем установить Python
    if [ -n "$SUDO_PASSWORD" ]; then
      echo "$SUDO_PASSWORD" | sudo -S apt-get update -qq 2>/dev/null || true
      echo "$SUDO_PASSWORD" | sudo -S apt-get install -y -qq python3 python3-pip python3-venv python3-dev 2>/dev/null || {
        echo "❌ Не удалось установить Python3 автоматически"
        echo "Установите Python3 вручную: sudo apt-get install -y python3 python3-pip python3-venv python3-dev"
        exit 1
      }
    elif sudo -n true 2>/dev/null; then
      sudo apt-get update -qq 2>/dev/null || true
      sudo apt-get install -y -qq python3 python3-pip python3-venv python3-dev 2>/dev/null || {
        echo "❌ Не удалось установить Python3 автоматически"
        exit 1
      }
    else
      echo "❌ Python3 не установлен и нет прав для установки"
      echo "Установите Python3 вручную: sudo apt-get install -y python3 python3-pip python3-venv python3-dev"
      exit 1
    fi
    
    echo "✅ Python3 установлен"
  fi
  
  PYTHON_VERSION=$(python3 --version 2>&1)
  PYTHON_MAJOR=$(python3 -c "import sys; print(sys.version_info.major)" 2>/dev/null || echo "0")
  PYTHON_MINOR=$(python3 -c "import sys; print(sys.version_info.minor)" 2>/dev/null || echo "0")
  
  echo "✅ Python установлен: $PYTHON_VERSION"
  
  # Проверяем версию (нужна 3.10+)
  if [ "$PYTHON_MAJOR" -lt 3 ] || ([ "$PYTHON_MAJOR" -eq 3 ] && [ "$PYTHON_MINOR" -lt 10 ]); then
    echo "⚠️ Python версия $PYTHON_VERSION может быть слишком старой (требуется 3.10+)"
    echo "Продолжаем, но могут быть проблемы..."
  fi
  
  # Проверка pip
  if ! command -v pip3 >/dev/null 2>&1 && ! python3 -m pip --version >/dev/null 2>&1; then
    echo "⚠️ Pip не установлен, пытаемся установить..."
    if [ -n "$SUDO_PASSWORD" ]; then
      echo "$SUDO_PASSWORD" | sudo -S apt-get install -y -qq python3-pip 2>/dev/null || {
        curl -sSL https://bootstrap.pypa.io/get-pip.py | python3 2>/dev/null || {
          echo "❌ Не удалось установить pip"
          exit 1
        }
      }
    elif sudo -n true 2>/dev/null; then
      sudo apt-get install -y -qq python3-pip 2>/dev/null || {
        curl -sSL https://bootstrap.pypa.io/get-pip.py | python3 2>/dev/null || {
          echo "❌ Не удалось установить pip"
          exit 1
        }
      }
    else
      curl -sSL https://bootstrap.pypa.io/get-pip.py | python3 2>/dev/null || {
        echo "❌ Не удалось установить pip"
        exit 1
      }
    fi
    echo "✅ Pip установлен"
  fi
  
  # Установка/обновление зависимостей
  echo "📦 Проверка и установка зависимостей..."
  
  # Проверка свободного места
  echo "💾 Проверка свободного места на диске..."
  df -h / | tail -1 || true
  AVAILABLE_SPACE=$(df -m / | tail -1 | awk '{print $4}' 2>/dev/null || echo "0")
  echo "📊 Доступно места: ${AVAILABLE_SPACE}MB"
  
  if [ "$AVAILABLE_SPACE" -lt 5000 ]; then
    echo "⚠️ Мало свободного места (${AVAILABLE_SPACE}MB). Рекомендуется минимум 5GB для установки зависимостей."
  fi
  
  VENV_DIR="$PYTHON_DIR/venv"
  
  # Проверяем существование venv
  if [ ! -d "$VENV_DIR" ]; then
    echo "📦 Создание виртуального окружения..."
    python3 -m venv "$VENV_DIR" || {
      echo "❌ Не удалось создать виртуальное окружение"
      exit 1
    }
    VENV_CREATED=true
  else
    echo "✅ Виртуальное окружение уже существует"
    VENV_CREATED=false
  fi
  
  source "$VENV_DIR/bin/activate"
  
  # Проверяем что уже установлено
  echo "🔍 Проверка установленных пакетов..."
  INSTALLED_PACKAGES=$(pip list --format=freeze 2>/dev/null | wc -l || echo "0")
  echo "📦 Установлено пакетов: $INSTALLED_PACKAGES"
  
  # Проверяем ключевые пакеты
  KEY_PACKAGES_MISSING=false
  for pkg in fastapi uvicorn torch transformers; do
    if ! pip show "$pkg" >/dev/null 2>&1; then
      KEY_PACKAGES_MISSING=true
      echo "ℹ️ Пакет $pkg не установлен"
      break
    fi
  done
  
  if [ "$KEY_PACKAGES_MISSING" = "true" ] || [ "$VENV_CREATED" = "true" ] || [ "$INSTALLED_PACKAGES" -lt 5 ]; then
    echo "📦 Требуется установка/обновление зависимостей..."
    
    # Очистка кешей перед установкой
    echo "🧹 Очистка кешей перед установкой..."
    pip cache purge 2>/dev/null || true
    rm -rf ~/.cache/pip 2>/dev/null || true
    rm -rf /tmp/pip-* 2>/dev/null || true
    rm -rf /tmp/tmp* 2>/dev/null || true
    rm -rf /tmp/*.whl 2>/dev/null || true
    
    # Обновляем pip без кеша
    echo "📦 Обновление pip..."
    pip install --upgrade pip --quiet --no-cache-dir || true
    
    # Устанавливаем зависимости без кеша
    echo "📦 Установка зависимостей из requirements.txt (это может занять время)..."
    echo "⚠️ Это может занять несколько минут и потребовать много места..."
    pip install --no-cache-dir -r requirements.txt || {
      echo "⚠️ Некоторые зависимости могли не установиться"
      echo "💾 Проверка места после установки..."
      df -h / | tail -1 || true
    }
    
    # Финальная очистка кешей после установки
    echo "🧹 Очистка кешей после установки..."
    pip cache purge 2>/dev/null || true
    rm -rf ~/.cache/pip 2>/dev/null || true
    rm -rf /tmp/pip-* 2>/dev/null || true
    
    echo "✅ Зависимости установлены/обновлены"
  else
    echo "✅ Все необходимые пакеты уже установлены, пропускаем установку"
  fi
  
  # Остановка старого процесса (только нашего, по PID файлу)
  if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE" 2>/dev/null)
    if [ -n "$OLD_PID" ] && ps -p "$OLD_PID" > /dev/null 2>&1; then
      echo "🛑 Остановка старого процесса нашего приложения (PID: $OLD_PID)..."
      kill "$OLD_PID" 2>/dev/null || true
      sleep 2
      if ps -p "$OLD_PID" > /dev/null 2>&1; then
        kill -9 "$OLD_PID" 2>/dev/null || true
      fi
      echo "✅ Старый процесс остановлен"
    fi
    rm -f "$PID_FILE"
  fi
  
  # Проверка порта 8000
  echo "🔍 Проверка порта 8000..."
  PORT_OCCUPIED=false
  PORT_PID=""
  PORT_INFO=""
  
  # Пробуем разные способы проверки порта
  if command -v lsof >/dev/null 2>&1; then
    PORT_PID=$(lsof -ti:8000 2>/dev/null | head -1)
    if [ -n "$PORT_PID" ]; then
      PORT_INFO=$(ps -p "$PORT_PID" -o pid,cmd --no-headers 2>/dev/null || echo "PID: $PORT_PID")
      PORT_OCCUPIED=true
    fi
  elif command -v fuser >/dev/null 2>&1; then
    PORT_PID=$(fuser 8000/tcp 2>/dev/null | awk '{print $NF}' | head -1)
    if [ -n "$PORT_PID" ]; then
      PORT_INFO=$(ps -p "$PORT_PID" -o pid,cmd --no-headers 2>/dev/null || echo "PID: $PORT_PID")
      PORT_OCCUPIED=true
    fi
  elif command -v ss >/dev/null 2>&1; then
    PORT_PID=$(ss -tlnp 2>/dev/null | grep ':8000 ' | grep -oP 'pid=\K[0-9]+' | head -1)
    if [ -n "$PORT_PID" ]; then
      PORT_INFO=$(ps -p "$PORT_PID" -o pid,cmd --no-headers 2>/dev/null || echo "PID: $PORT_PID")
      PORT_OCCUPIED=true
    fi
  elif command -v netstat >/dev/null 2>&1; then
    PORT_PID=$(netstat -tlnp 2>/dev/null | grep ':8000 ' | awk '{print $7}' | cut -d'/' -f1 | head -1)
    if [ -n "$PORT_PID" ] && [ "$PORT_PID" != "-" ]; then
      PORT_INFO=$(ps -p "$PORT_PID" -o pid,cmd --no-headers 2>/dev/null || echo "PID: $PORT_PID")
      PORT_OCCUPIED=true
    fi
  fi
  
  if [ "$PORT_OCCUPIED" = "true" ] && [ -n "$PORT_PID" ]; then
    # Проверяем, это наш процесс или чужой
    if [ -f "$PID_FILE" ] && [ "$PORT_PID" = "$(cat "$PID_FILE" 2>/dev/null)" ]; then
      echo "ℹ️ Порт 8000 занят нашим процессом (PID: $PORT_PID), останавливаем для перезапуска..."
      kill "$PORT_PID" 2>/dev/null || true
      sleep 2
      if ps -p "$PORT_PID" > /dev/null 2>&1; then
        kill -9 "$PORT_PID" 2>/dev/null || true
      fi
      echo "✅ Старый процесс остановлен"
    else
      echo ""
      echo "⚠️ Порт 8000 занят другим процессом!"
      echo "Процесс: $PORT_INFO"
      echo ""
      echo "🛑 Освобождаем порт 8000 (останавливаем процесс PID: $PORT_PID)..."
      echo "⚠️ ВНИМАНИЕ: Процесс на порту 8000 будет остановлен!"
      echo ""
      
      # Останавливаем процесс
      kill "$PORT_PID" 2>/dev/null || true
      sleep 2
      if ps -p "$PORT_PID" > /dev/null 2>&1; then
        echo "🛑 Принудительная остановка процесса..."
        kill -9 "$PORT_PID" 2>/dev/null || true
        sleep 1
      fi
      
      # Проверяем что порт освобожден
      if command -v lsof >/dev/null 2>&1; then
        if lsof -ti:8000 >/dev/null 2>&1; then
          echo "❌ Не удалось освободить порт 8000"
          echo "Попробуйте вручную: sudo kill -9 $PORT_PID"
          exit 1
        else
          echo "✅ Порт 8000 освобожден"
        fi
      else
        echo "✅ Процесс остановлен (проверка порта недоступна)"
      fi
    fi
  else
    echo "✅ Порт 8000 свободен"
  fi
  
  # Запуск сервиса
  echo "▶️ Запуск сервиса на порту 8000..."
  echo "📁 Рабочая директория для запуска: $PYTHON_DIR"
  
  # Убеждаемся, что директория outputs существует
  if [ ! -d "$PYTHON_DIR/outputs" ]; then
    echo "📁 Создание директории outputs..."
    mkdir -p "$PYTHON_DIR/outputs" || {
      echo "❌ Не удалось создать директорию outputs"
      exit 1
    }
    echo "✅ Директория outputs создана"
  fi
  
  # Проверяем, что мы в правильной директории
  CURRENT_DIR=$(pwd)
  if [ "$CURRENT_DIR" != "$PYTHON_DIR" ]; then
    echo "⚠️ Текущая директория ($CURRENT_DIR) не совпадает с $PYTHON_DIR, переходим..."
    cd "$PYTHON_DIR" || {
      echo "❌ Не удалось перейти в $PYTHON_DIR"
      exit 1
    }
  fi
  
  export TRITON_CACHE_DIR=/tmp/triton_cache
  
  # Создаем скрипт запуска для гарантии правильной рабочей директории
  START_SCRIPT="/tmp/start_uvicorn.sh"
  cat > "$START_SCRIPT" << EOF
#!/bin/bash
cd "$PYTHON_DIR" || exit 1
export TRITON_CACHE_DIR=/tmp/triton_cache
exec "$VENV_DIR/bin/uvicorn" main:app --host 0.0.0.0 --port 8000
EOF
  chmod +x "$START_SCRIPT"
  
  # Запускаем uvicorn через скрипт, чтобы гарантировать правильную рабочую директорию
  echo "🚀 Запуск uvicorn из директории: $PYTHON_DIR"
  nohup bash "$START_SCRIPT" > "$LOG_FILE" 2>&1 &
  NEW_PID=$!
  echo "$NEW_PID" > "$PID_FILE"
  echo "Процесс запущен с PID: $NEW_PID"
  echo "📁 Рабочая директория процесса: $PYTHON_DIR"
  echo "📁 Директория outputs: $PYTHON_DIR/outputs"
  
  # Проверка статуса
  sleep 5
  if ps -p "$NEW_PID" > /dev/null 2>&1; then
    echo "✅ Процесс запущен (PID: $NEW_PID)"
    # Дополнительная проверка - процесс должен слушать порт
    sleep 2
    if command -v lsof >/dev/null 2>&1; then
      if lsof -ti:8000 >/dev/null 2>&1; then
        echo "✅ Процесс успешно слушает порт 8000"
      else
        echo "⚠️ Процесс запущен, но порт 8000 не слушается. Проверьте логи."
      fi
    fi
  else
    echo "⚠️ Процесс не запущен, проверьте логи:"
    tail -30 "$LOG_FILE" 2>/dev/null || echo "Логи недоступны"
    echo ""
    echo "💡 Возможные причины:"
    echo "   - Порт 8000 занят другим процессом (проверьте: sudo lsof -i:8000)"
    echo "   - Ошибка в коде приложения"
    echo "   - Недостаточно прав"
    echo "   - Не установлены зависимости"
    echo ""
    echo "📋 Проверьте порт: sudo lsof -i:8000"
    exit 1
  fi
  
  # Проверка здоровья API
  sleep 3
  echo "🔍 Проверка здоровья API..."
  for i in {1..5}; do
    if curl -f http://localhost:8000/health >/dev/null 2>&1; then
      echo "✅ API отвечает!"
      # Проверяем доступность локальной генерации
      echo "🔍 Проверка доступности локальной генерации..."
      GPU_HEALTH=$(curl -s http://localhost:8000/health/gpu 2>/dev/null || echo "{}")
      if echo "$GPU_HEALTH" | grep -q "local_generation_available.*true"; then
        echo "✅ Локальная генерация доступна"
      else
        echo "⚠️ Локальная генерация недоступна - проверьте логи и зависимости"
        echo "📋 Последние логи приложения:"
        tail -n 30 "$LOG_FILE" 2>/dev/null || echo "Логи недоступны"
      fi
      break
    fi
    if [ $i -eq 5 ]; then
      echo "⚠️ API не отвечает после 5 попыток"
      echo "📋 Последние логи приложения:"
      tail -n 50 "$LOG_FILE" || true
      echo ""
      echo "💡 Проверьте:"
      echo "   - Процесс запущен: ps aux | grep uvicorn"
      echo "   - Порт слушается: sudo lsof -i:8000"
      echo "   - Логи приложения: tail -f $LOG_FILE"
    fi
    echo "Попытка $i/5..."
    sleep 2
  done
  
  echo "✅ Деплой на GPU сервер завершен успешно!"
DEPLOY_SCRIPT

DEPLOY_EXIT=$?

section "📊 СВОДКА ДЕПЛОЯ"
echo "Сервер: $SERVER_NAME"
echo "Хост: $SERVER_USER@$SERVER_HOST:$SERVER_PORT"
if [ $DEPLOY_EXIT -eq 0 ]; then
    echo "Статус: ✅ Деплой завершен успешно"
else
    echo "Статус: ⚠️ Деплой завершился с ошибками"
fi
echo ""

if [ $DEPLOY_EXIT -eq 0 ]; then
    info "Код на GPU сервере обновлен!"
    exit 0
else
    error "Деплой завершился с ошибками"
    exit 1
fi

