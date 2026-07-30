#!/bin/bash
# Скрипт для деплоя на все GPU серверы из списка
# Используется в GitHub Actions
# Использует унифицированный скрипт deploy-gpu-server.sh

set -e

# Цвета для вывода
RED='\033[0;31m'
NC='\033[0m'

error() { echo -e "${RED}❌ $1${NC}"; }

API_URL="${1:-http://localhost:3000/api/deploy/gpu-servers}"
DEPLOY_TOKEN="${2:-}"
TEST_ONLY="${3:-false}"

echo "🚀 Получение списка GPU серверов..."
echo "API URL: $API_URL"
echo "Test only: $TEST_ONLY"

# Получаем список серверов
if [ "$TEST_ONLY" = "true" ]; then
    RESPONSE=$(curl -s -H "X-Deploy-Token: $DEPLOY_TOKEN" "$API_URL?testOnly=true" || echo '{"success":false,"servers":[]}')
else
    RESPONSE=$(curl -s -H "X-Deploy-Token: $DEPLOY_TOKEN" "$API_URL" || echo '{"success":false,"servers":[]}')
fi

# Проверяем успешность
if ! echo "$RESPONSE" | grep -q '"success":true'; then
    echo "⚠️ Не удалось получить список серверов"
    echo "$RESPONSE"
    exit 0  # Не критично, продолжаем без GPU серверов
fi

SERVER_COUNT=$(echo "$RESPONSE" | jq '.count // 0')
echo "✅ Найдено GPU серверов: $SERVER_COUNT"

if [ "$SERVER_COUNT" -eq 0 ]; then
    echo "ℹ️ Нет активных GPU серверов для деплоя"
    exit 0
fi

# Извлекаем серверы
SERVERS=$(echo "$RESPONSE" | jq -c '.servers[]')

FIRST_SERVER_DEPLOYED=false

# Определяем путь к унифицированному скрипту
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_SCRIPT="$SCRIPT_DIR/deploy-gpu-server.sh"

if [ ! -f "$DEPLOY_SCRIPT" ]; then
    error "Унифицированный скрипт деплоя не найден: $DEPLOY_SCRIPT"
    exit 1
fi

# Деплоим на каждый сервер
INDEX=0
while IFS= read -r SERVER_JSON; do
    INDEX=$((INDEX + 1))
    
    HOST=$(echo "$SERVER_JSON" | jq -r '.host')
    PORT=$(echo "$SERVER_JSON" | jq -r '.port // 22')
    USERNAME=$(echo "$SERVER_JSON" | jq -r '.username')
    PASSWORD=$(echo "$SERVER_JSON" | jq -r '.password')
    SUDO_PASSWORD=$(echo "$SERVER_JSON" | jq -r '.sudoPassword // .password')  # Fallback на password
    NAME=$(echo "$SERVER_JSON" | jq -r '.name // "GPU Server"')
    
    echo ""
    echo "============================================================"
    echo "🚀 Деплой на GPU сервер #$INDEX: $NAME ($HOST:$PORT)"
    echo "============================================================"
    
    # Используем унифицированный скрипт деплоя
    bash "$DEPLOY_SCRIPT" "$HOST" "$PORT" "$USERNAME" "$PASSWORD" "$SUDO_PASSWORD" "$NAME"
    
    DEPLOY_EXIT=$?
    
    if [ $DEPLOY_EXIT -eq 0 ]; then
        echo "✅ Деплой на сервер #$INDEX завершен успешно"
        
        # Если это первый сервер, отмечаем что он задеплоен
        if [ "$FIRST_SERVER_DEPLOYED" = "false" ]; then
            FIRST_SERVER_DEPLOYED=true
            echo "✅ Первый сервер задеплоен - приложение можно запускать"
        fi
    else
        echo "⚠️ Деплой на сервер #$INDEX завершился с ошибками"
    fi
    
done <<< "$SERVERS"

echo ""
echo "============================================================"
echo "📊 ФИНАЛЬНАЯ СВОДКА ДЕПЛОЯ"
echo "============================================================"
echo "Всего серверов обработано: $INDEX"
echo "Первый сервер задеплоен: $([ "$FIRST_SERVER_DEPLOYED" = "true" ] && echo "✅ Да" || echo "❌ Нет")"
echo "============================================================"
echo ""
echo "✅ Деплой на все GPU серверы завершен"

