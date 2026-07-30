#!/bin/sh
set -e

# Переходим в рабочую директорию
cd /app

echo "🔍 Checking dependencies..."

# Проверяем, существует ли node_modules
if [ ! -d "node_modules" ]; then
    echo "📦 node_modules not found, installing dependencies..."
    npm install
    echo "✅ Dependencies installed"
elif [ ! -f "package-lock.json" ]; then
    # Если нет package-lock.json, устанавливаем зависимости
    echo "📦 package-lock.json not found, installing dependencies..."
    npm install
    echo "✅ Dependencies installed"
else
    # Проверяем, нужно ли обновить зависимости
    # Сравниваем время изменения package.json и package-lock.json с node_modules
    if [ "package.json" -nt "node_modules" ] || [ "package-lock.json" -nt "node_modules" ]; then
        echo "📦 package.json or package-lock.json changed, updating dependencies..."
        npm install
        echo "✅ Dependencies updated"
    else
        echo "✅ Dependencies are up to date"
    fi
fi

# Запускаем переданную команду
exec "$@"

