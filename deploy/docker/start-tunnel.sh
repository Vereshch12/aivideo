#!/bin/sh
# Скрипт для запуска SSH туннеля к GPU серверу
# Версия: 2.1 (GPU отключен по умолчанию)
# Использует переменные окружения для безопасности
# ВАЖНО: НЕ переподключается - если сервер недоступен, завершается сразу
# ВАЖНО: НЕТ цикла while, НЕТ sleep, НЕТ переподключений

# ПРОВЕРКА: Если GPU отключен - сразу выходим
if [ "${DISABLE_GPU:-true}" = "true" ]; then
    echo "$(date): ⚠️ GPU функциональность отключена (DISABLE_GPU=true) - gpu-proxy не запускается"
    exit 0
fi

# Переменные окружения:
# - GPU_TEST_SERVER_* - для локальной разработки (docker-compose.yml)
# - GPU_SERVER_* - для production (передаются через environment в docker-compose.gpu-proxy.yml динамически)
TUNNEL_HOST="${GPU_TEST_SERVER_HOST:-${GPU_SERVER_HOST}}"
TUNNEL_PORT="${GPU_TEST_SERVER_SSH_PORT:-${GPU_SERVER_SSH_PORT:-22}}"
TUNNEL_USER="${GPU_TEST_SERVER_USER:-${GPU_SERVER_USER}}"
TUNNEL_PASSWORD="${GPU_TEST_SERVER_PASSWORD:-${GPU_SERVER_PASSWORD}}"

# Проверка обязательных переменных
if [ -z "$TUNNEL_PASSWORD" ]; then
    echo "❌ ОШИБКА: Пароль GPU сервера не установлен!"
    if [ -n "$GPU_TEST_SERVER_HOST" ]; then
        echo "Установите переменную окружения GPU_TEST_SERVER_PASSWORD (для локальной разработки)"
    else
        echo "Установите переменные окружения GPU_SERVER_* (для production устанавливаются автоматически через GitHub Actions из БД)"
    fi
    exit 1
fi

if [ -z "$TUNNEL_HOST" ] || [ -z "$TUNNEL_USER" ]; then
    echo "ℹ️ Хост или пользователь GPU сервера не установлены - gpu-proxy пропускается"
    exit 0
fi

# Проверка доступности сервера - если недоступен, сразу выходим
echo "$(date): Проверка доступности GPU сервера ${TUNNEL_HOST}:${TUNNEL_PORT}..."
if command -v timeout >/dev/null 2>&1; then
    timeout 3 sshpass -p "$TUNNEL_PASSWORD" ssh -o StrictHostKeyChecking=no -o ConnectTimeout=3 -o BatchMode=yes -p "$TUNNEL_PORT" "${TUNNEL_USER}@${TUNNEL_HOST}" "echo 'OK'" >/dev/null 2>&1
    SSH_CHECK=$?
else
    sshpass -p "$TUNNEL_PASSWORD" ssh -o StrictHostKeyChecking=no -o ConnectTimeout=3 -o BatchMode=yes -p "$TUNNEL_PORT" "${TUNNEL_USER}@${TUNNEL_HOST}" "echo 'OK'" >/dev/null 2>&1
    SSH_CHECK=$?
fi

if [ $SSH_CHECK -ne 0 ]; then
    echo "$(date): ⚠️ GPU сервер ${TUNNEL_HOST}:${TUNNEL_PORT} недоступен - gpu-proxy пропускается"
    exit 0
fi

echo "$(date): ✅ Сервер доступен, запускаем туннель..."
echo "$(date): 📌 Версия скрипта: 2.0 (без переподключений)"
echo "🚀 Запуск SSH туннеля к GPU серверу..."
echo "Хост: ${TUNNEL_USER}@${TUNNEL_HOST}:${TUNNEL_PORT}"
echo "Локальный порт: 8001 → Удаленный порт: 8000"
echo "⚠️ ВАЖНО: Переподключение ОТКЛЮЧЕНО - если туннель разорвется, контейнер завершится"
echo ""

# Одна попытка подключения - если не получилось, сразу выходим (БЕЗ переподключений, БЕЗ ретраев)
# ВАЖНО: НЕТ цикла while, НЕТ sleep, НЕТ переподключений - просто одна попытка и выход
echo "$(date): Подключение к GPU серверу (одна попытка, без переподключений)..."
sshpass -p "$TUNNEL_PASSWORD" ssh \
    -o StrictHostKeyChecking=no \
    -o ServerAliveInterval=60 \
    -o ServerAliveCountMax=3 \
    -o ExitOnForwardFailure=yes \
    -o ConnectTimeout=5 \
    -N -L 0.0.0.0:8001:localhost:8000 \
    -p "$TUNNEL_PORT" "${TUNNEL_USER}@${TUNNEL_HOST}"

# Если ssh завершился (любой код выхода) - просто выходим (НЕ переподключаемся, НЕ ретраи)
# НЕТ цикла while, НЕТ sleep, НЕТ переподключений - просто завершаем работу
EXIT_CODE=$?
echo "$(date): SSH туннель завершился с кодом $EXIT_CODE"
echo "$(date): ⚠️ Туннель завершен - gpu-proxy завершает работу (переподключение ОТКЛЮЧЕНО, ретраи ОТКЛЮЧЕНЫ)"
echo "$(date): 🛑 ВЫХОД ИЗ СКРИПТА - КОНТЕЙНЕР ЗАВЕРШАЕТСЯ"
# Явно завершаем процесс - никаких переподключений
exec exit 0

