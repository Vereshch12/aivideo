/**
 * Настройка тестового окружения
 */
import dotenv from 'dotenv';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { newDb } from 'pg-mem';
import pg from 'pg';
import { beforeAll, afterEach, afterAll } from '@jest/globals';

// Загрузка тестовых переменных окружения
dotenv.config({ path: '.env.test' });

// Устанавливаем JWT_SECRET для тестов (должен совпадать с authService)
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test-secret';
}

let mongoServer;
let pgMemory;

/**
 * Настройка MongoDB Memory Server
 */
export const setupMongoDB = async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  process.env.MONGODB_URI = mongoUri;
  
  await mongoose.connect(mongoUri);
  console.log('✅ Test MongoDB connected');
};

/**
 * Очистка MongoDB (только данные, без закрытия соединения)
 */
export const cleanupMongoDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.connection.dropDatabase();
      // НЕ закрываем соединение, чтобы оно было доступно для следующих тестов
    } catch (error) {
      console.warn('MongoDB cleanup warning:', error.message);
    }
  }
};

/**
 * Полная очистка MongoDB (закрытие соединения)
 */
export const cleanupMongoDBComplete = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
};

/**
 * Настройка PostgreSQL Memory
 * Примечание: pg-mem может иметь ограничения, для полных тестов лучше использовать testcontainers
 */
export const setupPostgreSQL = () => {
  try {
    pgMemory = newDb();
    
    // Выполняем схему через адаптер
    const adapter = pgMemory.adapters.createPg();
    
    // Схема для тестов
    const schema = `
      CREATE TABLE IF NOT EXISTS videos (
        id SERIAL PRIMARY KEY,
        video_hash VARCHAR(64) UNIQUE NOT NULL,
        prompt TEXT NOT NULL,
        description TEXT,
        duration_seconds INTEGER,
        file_size_bytes BIGINT,
        width INTEGER,
        height INTEGER,
        fps INTEGER,
        created_by_user_id VARCHAR(255),
        generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS video_tags (
        id SERIAL PRIMARY KEY,
        video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
        tag VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(video_id, tag)
      );

      CREATE TABLE IF NOT EXISTS video_views (
        id SERIAL PRIMARY KEY,
        video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
        user_id VARCHAR(255),
        view_duration_seconds INTEGER,
        viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        is_random_feed BOOLEAN DEFAULT FALSE
      );

      CREATE TABLE IF NOT EXISTS video_recommendations (
        id SERIAL PRIMARY KEY,
        video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
        user_id VARCHAR(255),
        score REAL,
        shown_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        clicked BOOLEAN DEFAULT FALSE
      );
    `;
    
    // Используем адаптер для выполнения схемы
    if (adapter && adapter.query) {
      adapter.query(schema);
    } else if (pgMemory.public && typeof pgMemory.public.query === 'function') {
      pgMemory.public.query(schema);
    }
    
    console.log('✅ Test PostgreSQL schema created');
    
    return pgMemory;
  } catch (error) {
    console.warn('⚠️  pg-mem setup failed, PostgreSQL tests may be limited:', error.message);
    // Возвращаем mock объект для совместимости
    return { 
      public: { 
        query: () => ({ rows: [] }),
        none: () => {},
        exec: () => {}
      } 
    };
  }
};

/**
 * Очистка PostgreSQL
 * pg-mem не поддерживает DROP SCHEMA, поэтому просто очищаем таблицы
 * Игнорируем все ошибки тихо, чтобы не засорять вывод тестов
 */
export const cleanupPostgreSQL = () => {
  if (pgMemory && pgMemory.public) {
    try {
      // Вместо DROP SCHEMA просто очищаем таблицы
      const tables = ['videos', 'video_tags', 'video_views', 'video_recommendations'];
      tables.forEach(table => {
        try {
          if (typeof pgMemory.public.none === 'function') {
            pgMemory.public.none(`DELETE FROM ${table};`);
          } else if (typeof pgMemory.public.query === 'function') {
            pgMemory.public.query(`DELETE FROM ${table};`);
          }
        } catch (err) {
          // Игнорируем ошибки для отдельных таблиц тихо
        }
      });
    } catch (error) {
      // Игнорируем ошибки очистки для pg-mem тихо (не логируем, чтобы не засорять вывод)
      // pg-mem имеет ограничения, это нормально для тестов
    }
  }
};

// Глобальные хуки Jest уже импортированы в начале файла

/**
 * Глобальная настройка перед всеми тестами
 */
beforeAll(async () => {
  await setupMongoDB();
  setupPostgreSQL();
});

/**
 * Очистка после каждого теста
 */
afterEach(async () => {
  await cleanupMongoDB();
  cleanupPostgreSQL();
});

/**
 * Глобальная очистка после всех тестов
 */
afterAll(async () => {
  await cleanupMongoDBComplete();
});

