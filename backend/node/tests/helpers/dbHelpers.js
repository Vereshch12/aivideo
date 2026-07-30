/**
 * Вспомогательные функции для работы с БД в тестах
 */
import mongoose from 'mongoose';

/**
 * Очистка всех коллекций MongoDB
 */
export const clearMongoCollections = async () => {
  if (mongoose.connection.readyState === 0) {
    // БД не подключена, пробуем подключиться если есть URI
    if (process.env.MONGODB_URI) {
      try {
        await mongoose.connect(process.env.MONGODB_URI);
      } catch (error) {
        console.warn('Failed to reconnect MongoDB:', error.message);
        return;
      }
    } else {
      return;
    }
  }
  
  const collections = mongoose.connection.collections;
  
  for (const key in collections) {
    try {
      await collections[key].deleteMany({});
    } catch (error) {
      console.warn(`Failed to clear collection ${key}:`, error.message);
    }
  }
};

/**
 * Синоним для совместимости
 */
export const cleanupMongoCollections = clearMongoCollections;

/**
 * Очистка всех таблиц PostgreSQL (для интеграционных тестов с реальной БД)
 */
export const clearPostgresTables = async () => {
  // Этот метод будет работать только с реальной БД
  // Для тестов используется pg-mem, который очищается в setup.js
  console.warn('clearPostgresTables: используйте cleanupPostgreSQL из setup.js');
};

/**
 * Полная очистка БД перед тестом
 */
export const cleanAllDatabases = async () => {
  await clearMongoCollections();
  // PostgreSQL очищается через setup.js
};

