# Тесты бекенда

## Структура тестов

```
tests/
├── unit/              # Unit тесты сервисов
│   ├── auth/          # ✅ authService.test.js
│   ├── points/        # ✅ pointsService.test.js
│   ├── rewards/       # ✅ rewardsService.test.js
│   ├── matchmaking/   # ✅ matchmaking.test.js
│   ├── middleware/    # ✅ auth.test.js
│   ├── video/
│   └── recommendations/
├── integration/       # Integration тесты API endpoints
│   ├── auth.test.js   # ✅
│   └── points.test.js # ✅
├── websocket/         # WebSocket тесты
│   └── matchmaking.test.js # ✅
├── database/          # Тесты БД
├── e2e/              # End-to-end тесты
├── security/         # Тесты безопасности
├── performance/      # Performance тесты
├── fixtures/         # Тестовые данные
│   ├── users.js      # ✅
│   └── videos.js     # ✅
└── helpers/          # Вспомогательные функции
    ├── testHelpers.js # ✅
    └── dbHelpers.js   # ✅
```

## Запуск тестов

```bash
# Все тесты
npm test

# С coverage
npm run test:coverage

# Только unit тесты
npm run test:unit

# Только integration тесты
npm run test:integration

# Только WebSocket тесты
npm run test:websocket

# Watch режим
npm run test:watch
```

## Настройка

Тестовое окружение использует:
- `mongodb-memory-server` для MongoDB (in-memory)
- `pg-mem` для PostgreSQL (in-memory)
- Переменные окружения из `.env.test`

## Реализованные тесты

### Unit тесты ✅
- **authService**: регистрация, логин, JWT токены, хэширование паролей
- **pointsService**: баланс, переводы, escrow, выпуск пользовательских поинтов, маркетплейс
- **rewardsService**: начисление за просмотры, генерацию, ресурсы, холдинг
- **matchmaking**: регистрация ресурсов, распределение задач, статистика
- **middleware/auth**: проверка JWT токенов, обработка ошибок

### Integration тесты ✅
- **Auth API**: регистрация, логин, /me endpoint со всеми сценариями
- **Points API**: баланс, переводы, выпуск поинтов, маркетплейс, транзакции

### WebSocket тесты ✅
- Подключение/отключение
- Регистрация ресурсов
- Получение статистики

## Следующие шаги

Для полного покрытия нужно добавить:
- Unit тесты: videoService, recommendationsService, videoGeneration
- Integration тесты: /api/video/*, /api/feed/*
- Database тесты: MongoDB и PostgreSQL операции
- E2E тесты: полные user flows
- Security тесты: injection защита, валидация

## Требования

- Node.js 18+
- Установленные зависимости: `npm install`

