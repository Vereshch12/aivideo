FROM python:3.11-slim

WORKDIR /app

# Устанавливаем только curl (для healthcheck)
# build-essential не нужен - нет компиляции ML библиотек
RUN apt-get update && apt-get install -y \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Копируем requirements.txt и устанавливаем только легкие зависимости
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Копируем исходный код
COPY . .

# Создаем директорию для outputs (временные файлы, будут перемещены в media_posts через Node.js)
RUN mkdir -p /app/outputs

EXPOSE 8000

# Используем uvicorn без reload для production
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
