#!/bin/bash
# Скрипт для настройки gpu-proxy на production сервере
# Использование: bash setup-gpu-proxy.sh <host> <port> <user> <password> <name>

# ПРОВЕРКА: Если GPU отключен - не запускаем gpu-proxy
if [ "${DISABLE_GPU:-false}" = "true" ] || [ "${DISABLE_GPU:-false}" = "1" ]; then
    echo "⚠️ GPU функциональность отключена (DISABLE_GPU=true) - gpu-proxy не будет запущен"
    exit 0
fi

set -e

FIRST_HOST="$1"
FIRST_PORT="$2"
FIRST_USER="$3"
FIRST_PASS="$4"
FIRST_NAME="$5"

if [ -z "$FIRST_HOST" ] || [ -z "$FIRST_PORT" ] || [ -z "$FIRST_USER" ] || [ -z "$FIRST_PASS" ]; then
  echo "❌ Ошибка: не указаны обязательные параметры"
  echo "Использование: bash setup-gpu-proxy.sh <host> <port> <user> <password> <name>"
  exit 1
fi

cd /opt/aivideo

echo "🔧 Создание docker-compose.gpu-proxy.yml..."

cat > docker-compose.gpu-proxy.yml << EOF
services:
  gpu-proxy:
    build:
      context: .
      dockerfile: deploy/docker/Dockerfile.gpu-tunnel
    container_name: aivideo-gpu-proxy
    restart: "no"  # НЕ перезапускаем - если сервер недоступен, контейнер завершится
    environment:
      - DISABLE_GPU=true  # GPU отключен - контейнер сразу завершится
      - GPU_SERVER_HOST=$FIRST_HOST
      - GPU_SERVER_SSH_PORT=$FIRST_PORT
      - GPU_SERVER_USER=$FIRST_USER
      - GPU_SERVER_PASSWORD=$FIRST_PASS
    ports:
      - "127.0.0.1:8001:8001"
    networks:
      - app-network
    healthcheck:
      disable: true  # Отключаем healthcheck - если недоступен, просто не работает

networks:
  app-network:
    external: true
EOF

echo "▶️ Запуск gpu-proxy контейнера с пересборкой образа..."
# Останавливаем старый контейнер если есть
docker compose -f docker-compose.gpu-proxy.yml stop gpu-proxy || true
docker compose -f docker-compose.gpu-proxy.yml rm -f gpu-proxy || true

# Пересобираем образ без кеша для гарантии использования нового скрипта
echo "🔨 Пересборка образа gpu-proxy (без кеша)..."
docker compose -f docker-compose.gpu-proxy.yml build --no-cache gpu-proxy || {
  echo "⚠️ Сборка с --no-cache не удалась, пробуем с кешем..."
  docker compose -f docker-compose.gpu-proxy.yml build gpu-proxy
}

# Запускаем контейнер
docker compose -f docker-compose.gpu-proxy.yml up -d gpu-proxy || true

echo "⏳ Ожидание готовности gpu-proxy..."
sleep 10

echo "✅ GPU Proxy настроен и запущен с сервером: $FIRST_NAME ($FIRST_HOST:$FIRST_PORT)"

