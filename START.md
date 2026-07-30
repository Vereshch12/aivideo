# 🚀 Инструкция по запуску AI Video Platform

## Быстрый старт

### Вариант 1: Автоматический запуск (рекомендуется)

```bash
# Запустить все сервисы одной командой
./start.sh
```

### Вариант 2: Ручной запуск

Запустите каждый компонент в отдельном терминале.

---

## 📋 Предварительные требования

### Обязательные
- **Node.js 18+** - для backend сервера
- **Python 3.9+** - для AI обработки
- **Docker** - для баз данных (MongoDB и PostgreSQL)

### Опциональные
- **Flutter SDK** - для мобильного приложения
- **AI API ключи** - для генерации видео (Gemini, HeyGen)

---

## 🔧 Установка зависимостей

### 1. Установка Node.js зависимостей

```bash
# Корневой уровень
npm install

# Backend Node.js
cd backend/node
npm install
cd ../..
```

### 2. Установка Python зависимостей

```bash
cd backend/python
pip install -r requirements.txt
# или
pip3 install -r requirements.txt
cd ../..
```

### 3. Установка Flutter зависимостей (опционально)

```bash
cd frontend
flutter pub get
cd ..
```

---

## 🗄️ Запуск баз данных (Docker)

### MongoDB

```bash
# Запуск MongoDB контейнера
docker run -d --name mongodb -p 27017:27017 mongo:latest

# Проверка
docker ps | grep mongodb
```

### PostgreSQL

```bash
# Запуск PostgreSQL контейнера
docker run -d --name postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=aivideo \
  -p 5432:5432 \
  postgres:latest

# Проверка
docker ps | grep postgres
```

### Инициализация PostgreSQL схемы

```bash
# Создание базы данных и таблиц
psql -h localhost -U postgres -d aivideo -f backend/node/src/db/postgres_schema.sql

# Или через Docker
docker exec -i postgres psql -U postgres -d aivideo < backend/node/src/db/postgres_schema.sql
```

### Управление контейнерами

```bash
# Запуск остановленных контейнеров
docker start mongodb postgres

# Остановка
docker stop mongodb postgres

# Просмотр логов
docker logs -f mongodb
docker logs -f postgres

# Удаление контейнеров (с сохранением данных)
docker stop mongodb postgres
docker rm mongodb postgres
```

---

## 🔧 Настройка переменных окружения

Создайте файл `.env` в корне проекта:

```bash
cp .env.example .env
```

Или создайте вручную:

```bash
cat > .env << 'EOF'
NODE_ENV=development
PORT=3000
JWT_SECRET=your-secret-key-change-in-production

MONGODB_URI=mongodb://localhost:27017/aivideo

POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=aivideo
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres

PYTHON_API_URL=http://localhost:8000

# Опционально: AI API ключи (удалены - используется только локальная генерация)
EOF
```

---

## 🚀 Запуск серверов

### Terminal 1: Node.js Backend

```bash
cd backend/node
npm run dev
```

**Ожидаемый вывод:**
```
✅ MongoDB connected
✅ PostgreSQL connected
🚀 Server running on port 3000
📡 WebSocket server ready
```

**URL:** http://localhost:3000

### Terminal 2: Python FastAPI Backend

```bash
cd backend/python
python3 main.py
```

**Ожидаемый вывод:**
```
INFO:     Uvicorn running on http://0.0.0.0:8000
INFO:     Application startup complete.
```

**URL:** http://localhost:8000

### Terminal 3: Web Frontend (опционально)

```bash
cd frontend/web
python3 -m http.server 8080
```

**URL:** http://localhost:8080/index.html

### Terminal 4: Flutter Frontend (опционально, требует Flutter SDK)

```bash
cd frontend
flutter run -d chrome
```

Или для веб:
```bash
flutter run -d chrome --web-port 8080
```

---

## ✅ Проверка работы

### Проверка всех сервисов

```bash
# Проверка health endpoints
curl http://localhost:3000/health
curl http://localhost:8000/health

# Проверка API
curl http://localhost:3000/api
curl http://localhost:8000/

# Проверка баз данных
docker exec mongodb mongosh --eval "db.adminCommand('ping')"
docker exec postgres psql -U postgres -d aivideo -c "SELECT 1;"
```

### Проверка в браузере

1. **Веб-интерфейс**: http://localhost:8080/index.html
2. **API документация**: http://localhost:8000/docs
3. **Node.js API**: http://localhost:3000/api

---

## 🛑 Остановка всех сервисов

### Остановка backend серверов

```bash
# Найти и остановить процессы
pkill -f "node.*index.js"
pkill -f "python.*main.py"
pkill -f "python.*http.server"

# Или по PID
ps aux | grep -E "(node|python)" | grep -v grep
kill <PID>
```

### Остановка баз данных

```bash
docker stop mongodb postgres
```

### Полная очистка

```bash
# Остановить все
pkill -f "node.*index.js"
pkill -f "python.*main.py"
docker stop mongodb postgres

# Удалить контейнеры (данные сохранятся в volumes)
docker rm mongodb postgres
```

---

## 🔍 Решение проблем

### Node.js сервер не запускается

**Проблема:** Ошибка подключения к MongoDB/PostgreSQL

**Решение:**
1. Проверьте, запущены ли контейнеры: `docker ps`
2. Проверьте порты: `lsof -i :27017 -i :5432`
3. Перезапустите контейнеры: `docker restart mongodb postgres`
4. Сервер может работать в режиме без БД (с предупреждениями)

### Порт занят

```bash
# Найти процесс на порту
lsof -ti:3000  # Node.js
lsof -ti:8000  # Python
lsof -ti:8080  # Frontend

# Остановить процесс
kill $(lsof -ti:3000)
```

### PostgreSQL схема не создана

```bash
# Создать базу данных
docker exec postgres psql -U postgres -c "CREATE DATABASE aivideo;"

# Применить схему
docker exec -i postgres psql -U postgres -d aivideo < backend/node/src/db/postgres_schema.sql
```

### MongoDB не отвечает

```bash
# Проверить контейнер
docker ps | grep mongodb

# Перезапустить
docker restart mongodb

# Проверить логи
docker logs mongodb
```

---

## 📊 Просмотр логов

### Backend серверы

```bash
# Node.js (если запущен через npm run dev)
# Логи выводятся в консоль

# Или если запущен в фоне
tail -f /tmp/node-backend.log

# Python
tail -f /tmp/python-backend.log
```

### Базы данных

```bash
# MongoDB
docker logs -f mongodb

# PostgreSQL
docker logs -f postgres
```

---

## 🎯 Быстрая команда для запуска всего

Создайте файл `quick-start.sh`:

```bash
#!/bin/bash
# Запуск всех сервисов

echo "🚀 Запуск AI Video Platform..."

# Базы данных
echo "📦 Запуск баз данных..."
docker start mongodb postgres 2>/dev/null || {
  docker run -d --name mongodb -p 27017:27017 mongo:latest
  docker run -d --name postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=aivideo -p 5432:5432 postgres:latest
}

sleep 3

# Backend серверы
echo "🔧 Запуск backend серверов..."
cd backend/node && npm run dev > /tmp/node-backend.log 2>&1 &
cd ../python && python3 main.py > /tmp/python-backend.log 2>&1 &

# Frontend
echo "📱 Запуск frontend..."
cd ../../frontend/web && python3 -m http.server 8080 > /tmp/web-frontend.log 2>&1 &

echo ""
echo "✅ Все сервисы запущены!"
echo "📝 Логи:"
echo "   Node.js: tail -f /tmp/node-backend.log"
echo "   Python: tail -f /tmp/python-backend.log"
echo "   Frontend: tail -f /tmp/web-frontend.log"
echo ""
echo "🌐 Откройте: http://localhost:8080/index.html"
```

Сделайте исполняемым и запустите:
```bash
chmod +x quick-start.sh
./quick-start.sh
```

---

## 📝 Порты сервисов

| Сервис | Порт | URL |
|--------|------|-----|
| Node.js Backend | 3000 | http://localhost:3000 |
| Python FastAPI | 8000 | http://localhost:8000 |
| Web Frontend | 8080 | http://localhost:8080 |
| MongoDB | 27017 | mongodb://localhost:27017 |
| PostgreSQL | 5432 | postgresql://localhost:5432 |

---

## ✅ Чек-лист запуска

- [ ] Docker установлен и запущен
- [ ] MongoDB контейнер запущен (`docker ps | grep mongodb`)
- [ ] PostgreSQL контейнер запущен (`docker ps | grep postgres`)
- [ ] Файл `.env` создан и настроен
- [ ] Node.js зависимости установлены (`cd backend/node && npm install`)
- [ ] Python зависимости установлены (`cd backend/python && pip install -r requirements.txt`)
- [ ] Node.js backend запущен (`npm run dev` в `backend/node/`)
- [ ] Python backend запущен (`python3 main.py` в `backend/python/`)
- [ ] Web frontend запущен (опционально)
- [ ] Все health checks проходят (`curl http://localhost:3000/health`)

---

## 🎉 Готово!

После выполнения всех шагов проект будет полностью запущен и готов к использованию.

**Откройте в браузере:** http://localhost:8080/index.html

