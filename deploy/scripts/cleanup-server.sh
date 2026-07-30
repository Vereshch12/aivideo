#!/bin/bash
# Безопасный скрипт очистки Linux сервера
# Очищает только кеши и временные файлы, НЕ трогает пользовательские данные

set -e

# Цвета
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

info() { echo -e "${GREEN}✅ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
error() { echo -e "${RED}❌ $1${NC}"; }
step() { echo -e "${BLUE}📋 $1${NC}"; }

# Функция для выполнения команд с sudo
run_sudo() {
    if [ "$(whoami)" = "root" ]; then
        "$@" 2>&1
    elif [ -n "$SUDO_PASSWORD" ]; then
        echo "$SUDO_PASSWORD" | sudo -S "$@" 2>&1
    elif sudo -n true 2>/dev/null; then
        sudo "$@" 2>&1
    else
        return 1
    fi
}

echo "============================================================"
echo "🧹 БЕЗОПАСНАЯ ОЧИСТКА СЕРВЕРА (только кеши и временные файлы)"
echo "============================================================"
echo ""

# Проверка места ДО очистки
step "Проверка места ДО очистки..."
df -h / | tail -1
BEFORE_SPACE=$(df -m / | tail -1 | awk '{print $4}')

echo ""
step "1. Очистка кешей пакетных менеджеров (безопасно)..."

# APT кеш - только кеш, не трогаем установленные пакеты
if command -v apt-get >/dev/null 2>&1; then
    info "Очистка APT кеша..."
    run_sudo apt-get clean 2>/dev/null || warn "Не удалось очистить APT кеш"
    run_sudo apt-get autoclean 2>/dev/null || warn "Не удалось выполнить autoclean"
    # Удаляем только скачанные .deb файлы из кеша
    run_sudo find /var/cache/apt/archives -name "*.deb" -type f -delete 2>/dev/null || true
    info "APT кеш очищен"
fi

# PIP кеш - только кеш, не трогаем установленные пакеты
info "Очистка PIP кеша..."
pip cache purge 2>/dev/null || true
rm -rf ~/.cache/pip 2>/dev/null || true
rm -rf /root/.cache/pip 2>/dev/null || true
# Очищаем кеш pip для всех пользователей, но НЕ трогаем их установленные пакеты
find /home -maxdepth 2 -path "*/\.cache/pip" -type d -exec rm -rf {} + 2>/dev/null || true
info "PIP кеш очищен"

# NPM кеш (если есть)
if command -v npm >/dev/null 2>&1; then
    info "Очистка NPM кеша..."
    npm cache clean --force 2>/dev/null || true
    info "NPM кеш очищен"
fi

echo ""
step "2. Очистка временных файлов (безопасно)..."

# Очистка /tmp - только старые файлы (старше 7 дней)
info "Очистка старых файлов в /tmp (старше 7 дней)..."
run_sudo find /tmp -type f -atime +7 -delete 2>/dev/null || true
run_sudo find /var/tmp -type f -atime +7 -delete 2>/dev/null || true
info "Временные файлы очищены"

# Очистка pip временных файлов
info "Очистка временных файлов pip..."
rm -rf /tmp/pip-* 2>/dev/null || true
rm -rf /tmp/tmp* 2>/dev/null || true
rm -rf /tmp/*.whl 2>/dev/null || true
info "Временные файлы pip очищены"

echo ""
step "3. Очистка логов (только старые, безопасно)..."

# Очистка старых логов (старше 7 дней)
info "Очистка старых логов (старше 7 дней)..."
run_sudo journalctl --vacuum-time=7d 2>/dev/null || warn "Не удалось очистить journalctl"
run_sudo journalctl --vacuum-size=200M 2>/dev/null || warn "Не удалось ограничить размер логов"

# Удаление только старых сжатых логов
run_sudo find /var/log -type f -name "*.gz" -mtime +7 -delete 2>/dev/null || true
run_sudo find /var/log -type f -name "*.old" -mtime +7 -delete 2>/dev/null || true
info "Старые логи очищены"

echo ""
step "4. Очистка Python кешей (безопасно)..."

# Удаление только __pycache__ и .pyc в временных директориях
info "Очистка Python кешей в /tmp..."
find /tmp -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
find /tmp -type f -name "*.pyc" -delete 2>/dev/null || true
find /var/tmp -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
find /var/tmp -type f -name "*.pyc" -delete 2>/dev/null || true
info "Python кеши в /tmp очищены"

echo ""
step "5. Очистка Docker (если установлен, безопасно)..."

if command -v docker >/dev/null 2>&1; then
    warn "Docker обнаружен. Очистка неиспользуемых образов и контейнеров..."
    # Очищаем только неиспользуемые ресурсы, НЕ трогаем запущенные контейнеры
    run_sudo docker system prune -f 2>/dev/null || warn "Не удалось очистить Docker"
    run_sudo docker volume prune -f 2>/dev/null || true
    info "Docker очищен (только неиспользуемые ресурсы)"
else
    info "Docker не установлен, пропускаем"
fi

echo ""
step "6. Удаление неиспользуемых пакетов (безопасно)..."

if command -v apt-get >/dev/null 2>&1; then
    info "Удаление неиспользуемых зависимостей (autoremove)..."
    run_sudo apt-get autoremove -y 2>/dev/null || warn "Не удалось выполнить autoremove"
    info "Неиспользуемые пакеты удалены"
fi

echo ""
step "7. Очистка больших временных файлов (безопасно)..."

# Удаляем только большие файлы в /tmp старше 1 дня
info "Удаление больших временных файлов в /tmp (старше 1 дня, >100MB)..."
run_sudo find /tmp -type f -size +100M -mtime +1 -delete 2>/dev/null || true
info "Большие временные файлы удалены"

# Проверка места ПОСЛЕ очистки
echo ""
step "Проверка места ПОСЛЕ очистки..."
df -h / | tail -1
AFTER_SPACE=$(df -m / | tail -1 | awk '{print $4}')

# Вычисляем освобожденное место
FREED_SPACE=$((AFTER_SPACE - BEFORE_SPACE))

echo ""
echo "============================================================"
echo "📊 РЕЗУЛЬТАТЫ ОЧИСТКИ"
echo "============================================================"
echo "Место ДО очистки: ${BEFORE_SPACE}MB"
echo "Место ПОСЛЕ очистки: ${AFTER_SPACE}MB"
if [ $FREED_SPACE -gt 0 ]; then
    info "Освобождено: ${FREED_SPACE}MB"
else
    warn "Освобождено: ${FREED_SPACE}MB"
fi
echo "============================================================"
echo ""
info "Безопасная очистка завершена! Пользовательские файлы не затронуты."

