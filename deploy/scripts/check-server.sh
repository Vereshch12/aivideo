#!/bin/bash
# Скрипт для проверки сервера и получения характеристик
# Использование: bash check-server.sh
# Возвращает JSON с информацией о сервере

set -e

# Функция для получения JSON значения
json_value() {
    if [ -z "$1" ]; then
        echo "null"
    else
        echo "\"$1\""
    fi
}

json_number() {
    if [ -z "$1" ]; then
        echo "0"
    else
        echo "$1"
    fi
}

# GPU информация
GPU_NAME=""
GPU_MEMORY=0
CUDA_VERSION=""

if command -v nvidia-smi &> /dev/null; then
    GPU_NAME=$(nvidia-smi --query-gpu=name --format=csv,noheader | head -1 | xargs || echo "")
    GPU_MEMORY_MB=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | head -1 | xargs || echo "0")
    GPU_MEMORY=$((GPU_MEMORY_MB / 1024)) # Convert MB to GB
    CUDA_VERSION=$(nvidia-smi --query-gpu=cuda_version --format=csv,noheader | head -1 | xargs || echo "")
fi

# Python версия
PYTHON_VERSION=""
if command -v python3 &> /dev/null; then
    PYTHON_VERSION=$(python3 --version 2>&1 | awk '{print $2}' | head -1 || echo "")
fi

# OS информация
OS=""
if [ -f /etc/os-release ]; then
    OS=$(grep PRETTY_NAME /etc/os-release | cut -d'"' -f2 || echo "")
fi

# Общая память
TOTAL_MEMORY=0
AVAILABLE_MEMORY=0
if command -v free &> /dev/null; then
    TOTAL_MEMORY=$(free -g | awk '/^Mem:/{print $2}' || echo "0")
    AVAILABLE_MEMORY=$(free -g | awk '/^Mem:/{print $7}' || echo "0")
fi

# CPU ядра
CPU_CORES=$(nproc 2>/dev/null || echo "0")

# Проверка пригодности (минимум: GPU с 8GB памяти)
SUITABLE="false"
if [ -n "$GPU_NAME" ] && [ "$GPU_MEMORY" -ge 8 ]; then
    SUITABLE="true"
fi

# Вывод JSON
cat <<JSON
{
  "success": true,
  "suitable": $SUITABLE,
  "specs": {
    "gpuName": $(json_value "$GPU_NAME"),
    "gpuMemory": $(json_number "$GPU_MEMORY"),
    "cudaVersion": $(json_value "$CUDA_VERSION"),
    "pythonVersion": $(json_value "$PYTHON_VERSION"),
    "os": $(json_value "$OS"),
    "totalMemory": $(json_number "$TOTAL_MEMORY"),
    "availableMemory": $(json_number "$AVAILABLE_MEMORY"),
    "cpuCores": $(json_number "$CPU_CORES")
  }
}
JSON

