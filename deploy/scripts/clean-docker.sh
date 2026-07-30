#!/bin/sh
set +e  # Не прерываем выполнение при ошибках (команды уже имеют || true)

echo "🧹 Очистка неиспользуемых Docker ресурсов..."

# Проверяем, не запущены ли уже контейнеры проекта
if docker ps --format '{{.Names}}' | grep -q '^aivideo-'; then
  echo "⚠️ Контейнеры проекта уже запущены, пропускаем очистку контейнеров"
  # Очищаем только build cache, чтобы не мешать работающим контейнерам
  echo "🗑️ Очистка build cache (старше 24 часов)..."
  docker builder prune -f --filter "until=24h" || true
else
  # Удаляем только dangling образы (неиспользуемые, без тегов)
  echo "🗑️ Удаление dangling образов..."
  docker image prune -f || true
  
  # Удаляем остановленные контейнеры
  echo "🗑️ Удаление остановленных контейнеров..."
  docker container prune -f || true
  
  # Очищаем build cache (старые слои, не влияет на текущую сборку)
  echo "🗑️ Очистка build cache (старше 24 часов)..."
  docker builder prune -f --filter "until=24h" || true
fi

# Показываем использование диска
echo "💾 Использование диска Docker:"
docker system df || true

echo "✅ Очистка завершена!"

