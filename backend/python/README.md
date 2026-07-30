# Backend Python (FastAPI)

Сервис для обработки AI задач генерации видео.

## Функции

- Интеграция с локальными AI моделями
- Интеграция с платными API (HeyGen, Synthesia, Gemini)
- Очередь задач для обработки промптов

## Установка

```bash
pip install -r requirements.txt
```

## Запуск

```bash
uvicorn main:app --reload
```

Или через Python:

```bash
python main.py
```

## Структура

- `video_generation/` - локальная обработка видео
- `integrations/` - API клиенты для внешних сервисов
- `services/` - сервисы обработки

