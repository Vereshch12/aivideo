# Руководство по развертыванию

## Обзор

Проект использует автоматическое развертывание через GitHub Actions. При push в ветку `main` происходит:
1. Деплой на основной production сервер
2. Получение списка GPU серверов из базы данных
3. Деплой на все активные GPU серверы (первый сервер деплоится сразу, остальные параллельно)
4. Запуск приложения после деплоя первого GPU сервера

## Архитектура развертывания

```
┌─────────────────┐         GitHub Actions         ┌──────────────────┐
│  GitHub Repo    │ ────────────────────────────> │  Production      │
│                 │                                │  Server          │
│  Push to main   │                                │  - Node.js API   │
│                 │                                │  - Frontend      │
│                 │         SSH Tunnel             │  - Databases    │
│                 │ ────────────────────────────>  │  - gpu-proxy     │
│                 │                                └──────────────────┘
│                 │                                         │
│                 │                                         │ SSH Tunnel
│                 │                                         ▼
│                 │                                ┌──────────────────┐
│                 │                                │  GPU Servers     │
│                 │                                │  (User-provided) │
│                 │                                │  - Python API    │
│                 │                                │  - GPU           │
│                 │                                │  - ML Models     │
│                 │                                └──────────────────┘
└─────────────────┘
```

## Для пользователей GPU серверов

📖 **См. [USER_GUIDE.md](./USER_GUIDE.md)** - подробная инструкция для пользователей, которые хотят добавить свой GPU сервер.

## Настройка GitHub Secrets

См. [GITHUB_SECRETS.md](./GITHUB_SECRETS.md) для полной инструкции.

Необходимые секреты:
- `PRODUCTION_SERVER_HOST` - IP основного сервера
- `PRODUCTION_SERVER_USER` - SSH пользователь
- `PRODUCTION_SERVER_PASSWORD` - SSH пароль
- `PRODUCTION_SERVER_PORT` - SSH порт (по умолчанию 22)
- `DEPLOY_TOKEN` - Токен для доступа к API деплоя

## Настройка production сервера

Production сервер должен иметь:
- Docker и Docker Compose
- Nginx (опционально, для reverse proxy)
- Доступ к интернету для pull из GitHub

## Workflows

### `.github/workflows/deploy.yml`

Основной workflow для деплоя:
1. **deploy-main-server** - Деплой на основной сервер
2. **deploy-gpu-servers** - Получение списка GPU серверов и деплой

**Триггеры:**
- Push в ветку `main`
- Ручной запуск через `workflow_dispatch`

## Процесс деплоя

### 1. Деплой основного сервера

```bash
# Автоматически выполняется через GitHub Actions:
1. Checkout кода
2. SSH подключение к серверу
3. Обновление кода из репозитория
4. Настройка Nginx
5. Сборка Docker образов
6. Запуск контейнеров (mongo, postgres, node, frontend)
7. Проверка здоровья сервисов
```

### 2. Получение списка GPU серверов

После деплоя основного сервера:
1. Ожидание готовности API (проверка `/health`)
2. Получение списка активных GPU серверов через `/api/deploy/gpu-servers`
3. Фильтрация тестовых серверов (в production)

### 3. Деплой на GPU серверы

Используется унифицированный скрипт `deploy/scripts/deploy-gpu-server.sh`:
- Работает для тестового сервера (docker-compose) и серверов из БД
- Первый сервер деплоится сразу, остальные - параллельно
- После деплоя первого сервера сразу запускается приложение

**Шаги деплоя:**
1. Очистка сервера (освобождение места)
2. Автоматическая настройка сервера (`auto-setup-gpu-server.sh`)
3. Копирование кода Python backend
4. Обновление зависимостей
5. Перезапуск Python API сервиса
6. Проверка здоровья API

## Скрипты

### `deploy/scripts/deploy-gpu-server.sh`

Унифицированный скрипт деплоя на GPU сервер:
- Работает для тестового сервера (через переменные окружения)
- Работает для серверов из БД (через параметры)
- Выполняет все необходимые шаги деплоя

**Использование:**
```bash
# Для тестового сервера (docker-compose):
GPU_TEST_SERVER_HOST=... GPU_TEST_SERVER_SSH_PORT=... GPU_TEST_SERVER_USER=... GPU_TEST_SERVER_PASSWORD=... bash deploy-gpu-server.sh

# Для сервера из БД (GitHub Actions):
bash deploy-gpu-server.sh <host> <port> <username> <password> [sudo_password] [name]
```

### `deploy/scripts/deploy-all-gpu-servers.sh`

Скрипт для деплоя на все GPU серверы из списка:
- Получает список серверов через API
- Использует `deploy-gpu-server.sh` для каждого сервера
- Первый сервер деплоится сразу, остальные - параллельно

### `deploy/scripts/auto-setup-gpu-server.sh`

Скрипт для автоматической первоначальной настройки GPU сервера:
- Проверяет и устанавливает системные зависимости
- Настраивает Python окружение
- Проверяет GPU и CUDA

### `deploy/scripts/cleanup-server.sh`

Скрипт для безопасной очистки сервера:
- Очищает только кеши и временные файлы
- НЕ трогает пользовательские данные

## Конфигурация

### Docker Compose

- `docker-compose.yml` - для локальной разработки (деплой на тестовый сервер)
- `docker-compose.prod.yml` - для production

### Переменные окружения

Основные переменные в `.env`:
```env
# Production Server
NODE_ENV=production
PORT=3000

# Databases
MONGODB_URI=mongodb://mongo:27017/aivideo
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=aivideo
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres

# Для тестового сервера (локальная разработка):
GPU_TEST_SERVER_HOST=...
GPU_TEST_SERVER_SSH_PORT=...
GPU_TEST_SERVER_USER=...
GPU_TEST_SERVER_PASSWORD=...

# В production используются ТОЛЬКО серверы из БД
# gpu-proxy запускается динамически через docker-compose.gpu-proxy.yml с параметрами из БД
# GPU_SERVER_* устанавливаются автоматически через GitHub Actions при деплое
PYTHON_API_URL=http://gpu-proxy:8001

# Deploy API
DEPLOY_TOKEN=...
```

## Мониторинг

### Проверка статуса деплоя

В GitHub: **Actions** → Просмотр статуса workflow

### Проверка сервисов на production сервере

```bash
# Статус контейнеров
docker compose -f docker-compose.prod.yml ps

# Логи
docker compose -f docker-compose.prod.yml logs -f node
docker compose -f docker-compose.prod.yml logs -f gpu-proxy

# Health checks
curl http://localhost:3000/health
curl http://localhost:8001/health  # GPU proxy
```

### Проверка GPU серверов

```bash
# SSH подключение
ssh -p <port> <user>@<host>

# Проверка Python API
curl http://localhost:8000/health
curl http://localhost:8000/health/gpu

# Проверка процесса
ps aux | grep uvicorn
```

## Откат (Rollback)

Если нужно откатить изменения:

```bash
# На production сервере
cd /opt/aivideo
git log --oneline  # Найти нужный commit
git checkout <commit-hash>
docker compose -f docker-compose.prod.yml up -d --build
```

## Безопасность

⚠️ **Важно:**
- Все пароли хранятся в GitHub Secrets
- Используйте SSH ключи вместо паролей в production
- Регулярно обновляйте пароли
- Не коммитьте `.env` файлы
- Используйте `DEPLOY_TOKEN` для защиты API деплоя

## Troubleshooting

См. [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) для решения проблем.

## Дополнительная документация

- [USER_GUIDE.md](./USER_GUIDE.md) - Инструкция для пользователей GPU серверов
- [GITHUB_SECRETS.md](./GITHUB_SECRETS.md) - Настройка GitHub Secrets
- [NGINX_SETUP.md](./NGINX_SETUP.md) - Настройка Nginx
- [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) - Решение проблем
