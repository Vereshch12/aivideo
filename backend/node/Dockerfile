FROM node:20

WORKDIR /app

# Устанавливаем sshpass и openssh-client для проверки GPU серверов
RUN apt-get update && \
    apt-get install -y sshpass openssh-client && \
    rm -rf /var/lib/apt/lists/*

# Копируем package.json для установки зависимостей
COPY package*.json ./
COPY tsconfig.json ./

# Устанавливаем зависимости (включая dev для сборки)
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi && npm cache clean --force

# Копируем исходный код
COPY . .

# Собираем проект
RUN npm run build

# Удаляем dev зависимости после сборки
RUN npm prune --production && npm cache clean --force

# Создаем директорию для uploads
RUN mkdir -p /app/uploads/media_posts /app/uploads/videos /app/uploads/images /app/uploads/avatars

EXPOSE 3000

# Используем node вместо npm start для лучшей производительности
CMD ["node", "dist/index.js"]

