# Документация по развертыванию

Этот каталог содержит всю документацию и скрипты для развертывания проекта.

## Структура

```
deploy/
├── README.md                    # Этот файл
├── docs/                        # 📚 Документация
│   ├── DEPLOYMENT.md            # Основное руководство по развертыванию
│   ├── GITHUB_SECRETS.md        # Настройка GitHub Secrets
│   ├── NGINX_SETUP.md           # Настройка Nginx
│   ├── TROUBLESHOOTING.md       # Решение проблем
│   ├── API.md                   # Документация Python API
│   └── API_ENDPOINTS.md         # Документация Node.js API endpoints
├── scripts/                     # 🔧 Скрипты развертывания
│   ├── deploy-gpu-server.sh     # Унифицированный скрипт деплоя на GPU сервер
│   ├── deploy-all-gpu-servers.sh # Деплой на все GPU серверы из БД
│   ├── auto-setup-gpu-server.sh # Автоматическая настройка GPU сервера
│   ├── cleanup-server.sh        # Очистка сервера перед деплоем
│   └── clean-docker.sh          # Очистка Docker ресурсов (локально)
├── docker/                      # 🐳 Docker файлы для деплоя
│   ├── Dockerfile.gpu-tunnel    # Dockerfile для gpu-proxy контейнера
│   └── start-tunnel.sh          # Скрипт запуска SSH туннеля
└── config/                      # ⚙️ Конфигурационные файлы
    ├── nginx/                   # Конфигурация Nginx
    │   └── aivideo.conf
    ├── systemd/                 # Systemd сервисы
    │   └── video-generation.service
    └── env/                     # Примеры переменных окружения
        └── .env.example
```

## Быстрый старт

1. **Добавление GPU серверов** - см. [docs/USER_GUIDE.md](./docs/USER_GUIDE.md)
2. **Настройте GitHub Secrets** - см. [docs/GITHUB_SECRETS.md](./docs/GITHUB_SECRETS.md)
3. **Изучите процесс деплоя** - см. [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)
4. **Настройте Nginx** (опционально) - см. [docs/NGINX_SETUP.md](./docs/NGINX_SETUP.md)

## Документация

- **[AUTO_SETUP.md](./docs/AUTO_SETUP.md)** - Автоматическая настройка GPU серверов
  - Как работает автоматическая настройка
  - Что проверяется и настраивается
  - Сводка и troubleshooting

- **[INITIAL_GPU_SERVER_SETUP.md](./docs/INITIAL_GPU_SERVER_SETUP.md)** - Первоначальная настройка GPU серверов (ручная)
  - Настройка пользователя test
  - Установка системных пакетов
  - Настройка прав доступа

- **[DEPLOYMENT.md](./docs/DEPLOYMENT.md)** - Основное руководство по развертыванию
  - Архитектура развертывания
  - Процесс деплоя
  - Конфигурация
  - Мониторинг

- **[GITHUB_SECRETS.md](./docs/GITHUB_SECRETS.md)** - Настройка GitHub Secrets
  - Необходимые секреты
  - Как это работает
  - Безопасность

- **[NGINX_SETUP.md](./docs/NGINX_SETUP.md)** - Настройка Nginx
  - Решение проблемы 504 Gateway Timeout
  - Конфигурация таймаутов
  - Troubleshooting

- **[TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md)** - Решение проблем
  - Проблемы с деплоем
  - Проблемы с GPU серверами
  - Проблемы с Nginx
  - Проблемы с Docker

- **[API.md](./docs/API.md)** - Документация Python API
- **[API_ENDPOINTS.md](./docs/API_ENDPOINTS.md)** - Документация Node.js API endpoints

## Скрипты

### Основные скрипты

- **`scripts/deploy-gpu-server.sh`** - Унифицированный скрипт деплоя на GPU сервер (используется для тестового сервера и серверов из БД)
- **`scripts/deploy-all-gpu-servers.sh`** - Деплой на все GPU серверы из БД (используется в GitHub Actions)
- **`scripts/auto-setup-gpu-server.sh`** - Автоматическая настройка GPU сервера (вызывается из deploy-gpu-server.sh)
- **`scripts/cleanup-server.sh`** - Очистка сервера перед деплоем (вызывается из deploy-gpu-server.sh)
- **`scripts/clean-docker.sh`** - Очистка Docker ресурсов

### Docker файлы

- **`docker/Dockerfile.gpu-tunnel`** - Dockerfile для контейнера gpu-proxy
- **`docker/start-tunnel.sh`** - Скрипт запуска SSH туннеля в контейнере

### Legacy скрипты

Скрипты в подпапках (`setup/`, `system/`, `remote/`) используются для ручной настройки и могут быть устаревшими. Основной процесс деплоя использует GitHub Actions.

## Конфигурация

- **`config/nginx/aivideo.conf`** - Конфигурация Nginx для production
- **`config/systemd/video-generation.service`** - Systemd сервис для GPU сервера (legacy)
- **`config/env/.env.example`** - Пример файла переменных окружения

## Автоматическое развертывание

Развертывание происходит автоматически через GitHub Actions при push в ветку `main`:

1. `.github/workflows/deploy.yml` - Деплой на production сервер и GPU серверы
2. `.github/workflows/deploy-gpu-server.yml` - Legacy workflow для обратной совместимости

Подробнее см. [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

## Получение помощи

Если у вас возникли проблемы:
1. Проверьте [TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md)
2. Проверьте логи в GitHub Actions
3. Проверьте логи на серверах
4. Создайте issue в репозитории
