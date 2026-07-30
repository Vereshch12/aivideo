#!/bin/bash
# Автоматическая первоначальная настройка GPU сервера
# Проверяет и настраивает все необходимое, выводит сводку в конце

set +e  # Не прерываем выполнение при ошибках

# Цвета для вывода
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Функции для вывода
info() {
    echo -e "${GREEN}✅ $1${NC}"
}

warn() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

error() {
    echo -e "${RED}❌ $1${NC}"
}

step() {
    echo -e "${BLUE}📋 $1${NC}"
}

section() {
    echo ""
    echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}${BOLD}  $1${NC}"
    echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

# Счетчики для сводки
SUCCESS_COUNT=0
WARNING_COUNT=0
ERROR_COUNT=0
SKIPPED_COUNT=0

# Переменные для сводки
SUMMARY_REPORT=()

add_success() {
    SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
    SUMMARY_REPORT+=("✅ $1")
}

add_warning() {
    WARNING_COUNT=$((WARNING_COUNT + 1))
    SUMMARY_REPORT+=("⚠️  $1")
}

add_error() {
    ERROR_COUNT=$((ERROR_COUNT + 1))
    SUMMARY_REPORT+=("❌ $1")
}

add_skipped() {
    SKIPPED_COUNT=$((SKIPPED_COUNT + 1))
    SUMMARY_REPORT+=("⏭️  $1")
}

# Определение пользователя
TARGET_USER="test"
CURRENT_USER=$(whoami)

section "🔍 ПРОВЕРКА ДОСТУПА И ПРАВ"

# Проверка root доступа
HAS_ROOT=false
if [ "$CURRENT_USER" = "root" ]; then
    HAS_ROOT=true
    info "Текущий пользователь: root (полный доступ)"
    add_success "Root доступ доступен"
elif sudo -n true 2>/dev/null; then
    HAS_ROOT=true
    info "Текущий пользователь: $CURRENT_USER (sudo без пароля доступен)"
    add_success "Sudo без пароля доступен"
elif sudo -v 2>/dev/null; then
    warn "Текущий пользователь: $CURRENT_USER (sudo с паролем)"
    add_warning "Sudo требует пароль"
else
    warn "Текущий пользователь: $CURRENT_USER (нет sudo доступа)"
    add_warning "Нет sudo доступа - некоторые операции будут пропущены"
fi

# Функция для выполнения команд с sudo
run_sudo() {
    if [ "$CURRENT_USER" = "root" ]; then
        # Если мы root, выполняем напрямую
        "$@" 2>&1
    elif [ -n "$SUDO_PASSWORD" ]; then
        # Сначала пробуем с паролем (если есть) - это приоритет
        echo "$SUDO_PASSWORD" | sudo -S "$@" 2>&1
    elif sudo -n true 2>/dev/null; then
        # Sudo без пароля доступен
        sudo "$@" 2>&1
    else
        return 1
    fi
}

section "👤 НАСТРОЙКА ПОЛЬЗОВАТЕЛЯ $TARGET_USER"

# Проверка существования пользователя
if id "$TARGET_USER" &>/dev/null; then
    info "Пользователь $TARGET_USER уже существует"
    add_success "Пользователь $TARGET_USER существует"
else
    step "Создание пользователя $TARGET_USER..."
    if run_sudo useradd -m -s /bin/bash "$TARGET_USER" 2>/dev/null; then
        info "Пользователь $TARGET_USER создан"
        add_success "Пользователь $TARGET_USER создан"
    else
        error "Не удалось создать пользователя $TARGET_USER"
        add_error "Не удалось создать пользователя $TARGET_USER"
    fi
fi

# Настройка sudo прав
step "Настройка sudo прав для $TARGET_USER..."
SUDOERS_FILE="/etc/sudoers.d/$TARGET_USER"
if [ -f "$SUDOERS_FILE" ]; then
    if grep -q "NOPASSWD: ALL" "$SUDOERS_FILE" 2>/dev/null; then
        info "Sudo права уже настроены"
        add_success "Sudo права настроены"
    else
        warn "Sudo права настроены, но требуют пароль"
        add_warning "Sudo права требуют пароль"
    fi
else
    # Пытаемся настроить sudo права разными способами
    if run_sudo bash -c "echo '$TARGET_USER ALL=(ALL) NOPASSWD: ALL' > $SUDOERS_FILE && chmod 0440 $SUDOERS_FILE" 2>/dev/null; then
        info "Sudo права настроены"
        add_success "Sudo права настроены"
    elif [ "$CURRENT_USER" = "root" ]; then
        # Если мы root, пробуем напрямую
        if bash -c "echo '$TARGET_USER ALL=(ALL) NOPASSWD: ALL' > $SUDOERS_FILE && chmod 0440 $SUDOERS_FILE" 2>/dev/null; then
            info "Sudo права настроены (от root)"
            add_success "Sudo права настроены"
        else
            warn "Не удалось настроить sudo права"
            add_warning "Sudo права не настроены"
        fi
    else
        warn "Не удалось настроить sudo права"
        add_warning "Sudo права не настроены"
    fi
fi

# Проверка sudo от имени test
if sudo -n -u "$TARGET_USER" whoami 2>/dev/null | grep -q "$TARGET_USER"; then
    info "Проверка sudo от имени $TARGET_USER: OK"
    add_success "Sudo работает от имени $TARGET_USER"
else
    warn "Не удалось проверить sudo от имени $TARGET_USER"
    add_warning "Sudo может не работать от имени $TARGET_USER"
fi

section "📦 ПРОВЕРКА И УСТАНОВКА СИСТЕМНЫХ ПАКЕТОВ"

# Список необходимых пакетов
REQUIRED_PACKAGES=(
    "curl"
    "wget"
    "git"
    "build-essential"
    "python3"
    "python3-pip"
    "python3-venv"
    "python3-dev"
    "sshpass"
)

MISSING_PACKAGES=()
INSTALLED_PACKAGES=()

for pkg in "${REQUIRED_PACKAGES[@]}"; do
    if command -v "$pkg" >/dev/null 2>&1; then
        INSTALLED_PACKAGES+=("$pkg")
    else
        # Для python3-dev проверяем через dpkg
        if [ "$pkg" = "python3-dev" ]; then
            if dpkg -l | grep -q "^ii.*python3-dev" 2>/dev/null; then
                INSTALLED_PACKAGES+=("$pkg")
            else
                MISSING_PACKAGES+=("$pkg")
            fi
        else
            MISSING_PACKAGES+=("$pkg")
        fi
    fi
done

if [ ${#INSTALLED_PACKAGES[@]} -gt 0 ]; then
    info "Установленные пакеты: ${INSTALLED_PACKAGES[*]}"
    add_success "Установлено пакетов: ${#INSTALLED_PACKAGES[@]}"
fi

if [ ${#MISSING_PACKAGES[@]} -gt 0 ]; then
    warn "Отсутствующие пакеты: ${MISSING_PACKAGES[*]}"
    step "Установка недостающих пакетов..."
    
    # Пытаемся установить пакеты разными способами
    if run_sudo apt-get update -qq 2>/dev/null; then
        if run_sudo apt-get install -y -qq "${MISSING_PACKAGES[@]}" 2>/dev/null; then
            info "Пакеты установлены: ${MISSING_PACKAGES[*]}"
            add_success "Установлено пакетов: ${#MISSING_PACKAGES[@]}"
        elif [ "$CURRENT_USER" = "root" ]; then
            # Если мы root, пробуем напрямую
            if apt-get update -qq 2>/dev/null && apt-get install -y -qq "${MISSING_PACKAGES[@]}" 2>/dev/null; then
                info "Пакеты установлены (от root): ${MISSING_PACKAGES[*]}"
                add_success "Установлено пакетов: ${#MISSING_PACKAGES[@]}"
            else
                error "Не удалось установить некоторые пакеты"
                add_error "Не удалось установить: ${MISSING_PACKAGES[*]}"
            fi
        else
            error "Не удалось установить некоторые пакеты"
            add_error "Не удалось установить: ${MISSING_PACKAGES[*]}"
        fi
    elif [ "$CURRENT_USER" = "root" ]; then
        # Если мы root, пробуем напрямую
        if apt-get update -qq 2>/dev/null && apt-get install -y -qq "${MISSING_PACKAGES[@]}" 2>/dev/null; then
            info "Пакеты установлены (от root): ${MISSING_PACKAGES[*]}"
            add_success "Установлено пакетов: ${#MISSING_PACKAGES[@]}"
        else
            warn "Не удалось установить пакеты"
            add_warning "Пропущена установка пакетов: ${MISSING_PACKAGES[*]}"
            add_skipped "Установка системных пакетов"
        fi
    else
        warn "Не удалось обновить список пакетов (нет sudo)"
        add_warning "Пропущена установка пакетов (нет sudo): ${MISSING_PACKAGES[*]}"
        add_skipped "Установка системных пакетов"
    fi
else
    info "Все необходимые пакеты установлены"
    add_success "Все пакеты установлены"
fi

section "🐍 ПРОВЕРКА И УСТАНОВКА PYTHON"

# Проверка Python
if command -v python3 >/dev/null 2>&1; then
    PYTHON_VERSION=$(python3 --version 2>&1)
    PYTHON_MAJOR=$(python3 -c "import sys; print(sys.version_info.major)" 2>/dev/null || echo "0")
    PYTHON_MINOR=$(python3 -c "import sys; print(sys.version_info.minor)" 2>/dev/null || echo "0")
    
    info "Python установлен: $PYTHON_VERSION"
    
    # Проверяем версию (нужна 3.10+)
    if [ "$PYTHON_MAJOR" -ge 3 ] && [ "$PYTHON_MINOR" -ge 10 ]; then
        add_success "Python установлен: $PYTHON_VERSION (версия подходит)"
    else
        warn "Python версия $PYTHON_VERSION может быть слишком старой (требуется 3.10+)"
        add_warning "Python версия может быть слишком старой"
    fi
else
    warn "Python3 не установлен, пытаемся установить..."
    step "Установка Python3..."
    
    if run_sudo apt-get update -qq 2>/dev/null; then
        if run_sudo apt-get install -y -qq python3 python3-pip python3-venv python3-dev 2>/dev/null; then
            info "Python3 установлен"
            add_success "Python3 установлен"
            PYTHON_VERSION=$(python3 --version 2>&1)
            info "Версия: $PYTHON_VERSION"
        else
            error "Не удалось установить Python3"
            add_error "Не удалось установить Python3"
        fi
    else
        error "Не удалось обновить список пакетов для установки Python3"
        add_error "Не удалось установить Python3"
    fi
fi

# Проверка pip
if command -v pip3 >/dev/null 2>&1 || python3 -m pip --version >/dev/null 2>&1; then
    PIP_VERSION=$(python3 -m pip --version 2>&1 | head -1)
    info "Pip установлен: $PIP_VERSION"
    add_success "Pip установлен"
else
    warn "Pip не установлен, пытаемся установить..."
    step "Установка pip..."
    
    if run_sudo apt-get install -y -qq python3-pip 2>/dev/null; then
        info "Pip установлен"
        add_success "Pip установлен"
    else
        # Пробуем установить через get-pip.py
        if curl -sSL https://bootstrap.pypa.io/get-pip.py | python3 2>/dev/null; then
            info "Pip установлен через get-pip.py"
            add_success "Pip установлен"
        else
            error "Не удалось установить pip"
            add_error "Pip не установлен"
        fi
    fi
fi

# Проверка python3-dev
if find /usr/include -name "Python.h" 2>/dev/null | head -1 | grep -q Python.h; then
    info "Python.h найден (python3-dev установлен)"
    add_success "Python3-dev установлен"
else
    warn "Python.h не найден (python3-dev может быть не установлен)"
    step "Установка python3-dev..."
    
    if run_sudo apt-get install -y -qq python3-dev 2>/dev/null; then
        info "python3-dev установлен"
        add_success "Python3-dev установлен"
    else
        add_warning "Python3-dev может отсутствовать"
    fi
fi

section "📁 НАСТРОЙКА ДИРЕКТОРИЙ"

# Создание директорий
HOME_DIR=$(eval echo ~$TARGET_USER)
PROJECT_DIR="$HOME_DIR/aivideo/backend/python"
OUTPUTS_DIR="$PROJECT_DIR/outputs"
MODELS_CACHE_DIR="$HOME_DIR/models_cache"
TRITON_CACHE_DIR="/tmp/triton_cache"
CACHE_DIR="$HOME_DIR/.cache"
HUGGINGFACE_CACHE_DIR="$CACHE_DIR/huggingface"

DIRS_TO_CREATE=(
    "$HOME_DIR/aivideo"
    "$PROJECT_DIR"
    "$OUTPUTS_DIR"
    "$MODELS_CACHE_DIR"
    "$TRITON_CACHE_DIR"
    "$CACHE_DIR"
    "$HUGGINGFACE_CACHE_DIR"
)

for dir in "${DIRS_TO_CREATE[@]}"; do
    if [ ! -d "$dir" ]; then
        if mkdir -p "$dir" 2>/dev/null; then
            info "Создана директория: $dir"
            add_success "Директория создана: $dir"
        else
            if run_sudo mkdir -p "$dir" 2>/dev/null; then
                info "Создана директория (через sudo): $dir"
                add_success "Директория создана: $dir"
            else
                error "Не удалось создать директорию: $dir"
                add_error "Не удалось создать: $dir"
            fi
        fi
    else
        info "Директория уже существует: $dir"
        add_success "Директория существует: $dir"
    fi
done

# Установка прав на директории
step "Установка прав на директории..."
if run_sudo chown -R "$TARGET_USER:$TARGET_USER" "$HOME_DIR/aivideo" "$MODELS_CACHE_DIR" "$CACHE_DIR" 2>/dev/null; then
    info "Права установлены на директории пользователя"
    add_success "Права установлены на директории"
else
    warn "Не удалось установить права (продолжаем)"
    add_warning "Права на директории не установлены"
fi

# КРИТИЧЕСКИ ВАЖНО: Установка прав на .cache для загрузки моделей
step "Установка прав на кеш директорию для моделей..."
if run_sudo chown -R "$TARGET_USER:$TARGET_USER" "$CACHE_DIR" 2>/dev/null; then
    if run_sudo chmod -R 755 "$CACHE_DIR" 2>/dev/null; then
        info "Права установлены на $CACHE_DIR"
        add_success "Права на $CACHE_DIR установлены"
    else
        chmod -R 755 "$CACHE_DIR" 2>/dev/null || true
        warn "Права на $CACHE_DIR могут быть не установлены"
        add_warning "Права на $CACHE_DIR не установлены"
    fi
else
    chown -R "$TARGET_USER:$TARGET_USER" "$CACHE_DIR" 2>/dev/null || true
    chmod -R 755 "$CACHE_DIR" 2>/dev/null || true
    warn "Права на $CACHE_DIR могут быть не установлены"
    add_warning "Права на $CACHE_DIR не установлены"
fi

# Удаление lock файлов если они есть (могут блокировать загрузку)
step "Проверка и удаление lock файлов..."
LOCK_FILES=$(find "$CACHE_DIR" -name "*.lock" -type f 2>/dev/null || true)
if [ -n "$LOCK_FILES" ]; then
    echo "$LOCK_FILES" | while read -r lock_file; do
        if run_sudo rm -f "$lock_file" 2>/dev/null || rm -f "$lock_file" 2>/dev/null; then
            info "Удален lock файл: $lock_file"
        fi
    done
    add_success "Lock файлы проверены и удалены при необходимости"
else
    info "Lock файлы не найдены"
    add_success "Lock файлы не найдены"
fi

# Права на /tmp/triton_cache
if run_sudo chmod 777 "$TRITON_CACHE_DIR" 2>/dev/null; then
    info "Права установлены на $TRITON_CACHE_DIR"
    add_success "Права на $TRITON_CACHE_DIR установлены"
else
    chmod 777 "$TRITON_CACHE_DIR" 2>/dev/null || true
    warn "Права на $TRITON_CACHE_DIR могут быть не установлены"
    add_warning "Права на $TRITON_CACHE_DIR не установлены"
fi

section "🎮 ПРОВЕРКА GPU"

# Проверка GPU
if command -v nvidia-smi >/dev/null 2>&1; then
    GPU_INFO=$(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>/dev/null | head -1)
    if [ -n "$GPU_INFO" ]; then
        info "GPU обнаружен: $GPU_INFO"
        add_success "GPU обнаружен"
    else
        warn "nvidia-smi доступен, но GPU не обнаружен"
        add_warning "GPU не обнаружен"
    fi
else
    warn "nvidia-smi не найден (GPU может быть не настроен)"
    add_warning "nvidia-smi не найден"
fi

section "🔐 ПРОВЕРКА SSH"

# Проверка SSH доступа
if [ -f "$HOME_DIR/.ssh/authorized_keys" ]; then
    KEY_COUNT=$(wc -l < "$HOME_DIR/.ssh/authorized_keys" 2>/dev/null || echo "0")
    if [ "$KEY_COUNT" -gt 0 ]; then
        info "SSH ключи настроены ($KEY_COUNT ключей)"
        add_success "SSH ключи настроены"
    else
        warn "SSH ключи не настроены"
        add_warning "SSH ключи не настроены"
    fi
else
    warn "SSH ключи не найдены"
    add_warning "SSH ключи не найдены"
fi

section "📊 СВОДКА НАСТРОЙКИ"

echo ""
echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}${BOLD}  ИТОГОВАЯ СВОДКА${NC}"
echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

echo -e "${GREEN}✅ Успешно: $SUCCESS_COUNT${NC}"
echo -e "${YELLOW}⚠️  Предупреждений: $WARNING_COUNT${NC}"
echo -e "${RED}❌ Ошибок: $ERROR_COUNT${NC}"
echo -e "${BLUE}⏭️  Пропущено: $SKIPPED_COUNT${NC}"
echo ""

echo -e "${BOLD}Детальный отчет:${NC}"
for item in "${SUMMARY_REPORT[@]}"; do
    echo "  $item"
done

echo ""
echo -e "${CYAN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Финальная оценка
if [ $ERROR_COUNT -eq 0 ] && [ $WARNING_COUNT -eq 0 ]; then
    echo -e "${GREEN}${BOLD}✅ Сервер полностью настроен и готов к работе!${NC}"
    exit 0
elif [ $ERROR_COUNT -eq 0 ]; then
    echo -e "${YELLOW}${BOLD}⚠️  Сервер настроен с предупреждениями. Проверьте детали выше.${NC}"
    exit 0
else
    echo -e "${RED}${BOLD}❌ Обнаружены критические ошибки. Исправьте их перед деплоем.${NC}"
    exit 1
fi

