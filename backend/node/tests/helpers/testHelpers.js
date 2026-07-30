/**
 * Вспомогательные функции для тестов
 */
import User from '../../src/models/User.js';
import Transaction from '../../src/models/Transaction.js';
import CustomPoints from '../../src/models/CustomPoints.js';
import Reward from '../../src/models/Reward.js';

/**
 * Создание тестового пользователя
 */
export const createTestUser = async (overrides = {}) => {
  const defaultUser = {
    username: `testuser_${Date.now()}`,
    email: `test_${Date.now()}@example.com`,
    passwordHash: '$2b$10$rOzJq8q7v4kP7K4q8K8K8u', // Тестовый хэш
    pointsBalance: overrides.pointsBalance ?? 100,
    ...overrides
  };

  return await User.create(defaultUser);
};

/**
 * Создание тестового пользователя с реальным хэшем пароля
 */
export const createTestUserWithPassword = async (password = 'testpass123', overrides = {}) => {
  const bcrypt = (await import('bcryptjs')).default;
  const passwordHash = await bcrypt.hash(password, 10);

  return await createTestUser({
    passwordHash,
    ...overrides
  });
};

/**
 * Генерация JWT токена для тестового пользователя
 */
export const generateTestToken = async (userId) => {
  const jwt = (await import('jsonwebtoken')).default;
  const JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
  
  return jwt.sign(
    { userId: userId.toString() },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
};

/**
 * Создание тестовой транзакции
 */
export const createTestTransaction = async (overrides = {}) => {
  const fromUser = overrides.fromUserId || (await createTestUser())._id;
  const toUser = overrides.toUserId || (await createTestUser())._id;

  const defaultTx = {
    fromUserId: fromUser,
    toUserId: toUser,
    amount: 10,
    type: 'transfer',
    status: 'completed',
    ...overrides
  };

  return await Transaction.create(defaultTx);
};

/**
 * Создание тестовых пользовательских поинтов
 */
export const createTestCustomPoints = async (issuerId, overrides = {}) => {
  const defaultPoints = {
    issuerId,
    name: 'Test Points',
    symbol: `TEST${Date.now()}`,
    totalSupply: 1000,
    metadata: {},
    verification: {
      verified: false
    },
    holders: [{
      userId: issuerId,
      balance: 1000
    }],
    ...overrides
  };

  return await CustomPoints.create(defaultPoints);
};

/**
 * Ожидание (для async операций)
 */
export const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Мок для Express request
 */
export const createMockRequest = (overrides = {}) => {
  return {
    body: {},
    params: {},
    query: {},
    headers: {},
    user: null,
    ...overrides
  };
};

/**
 * Мок для Express response
 * Используем динамический импорт jest для совместимости
 */
export const createMockResponse = () => {
  // Сначала создаем базовые функции
  const mockFn = (impl) => {
    const fn = function(...args) {
      if (impl) return impl.apply(this, args);
      return this;
    };
    fn.mockReturnThis = () => fn;
    fn.mockReturnValue = (val) => {
      fn.impl = () => val;
      return fn;
    };
    return fn;
  };

  const res = {
    status: mockFn(),
    json: mockFn(),
    send: mockFn(),
    cookie: mockFn(),
    clearCookie: mockFn(),
  };

  // Если jest доступен, используем его
  if (typeof jest !== 'undefined') {
    try {
      res.status = jest.fn().mockReturnThis();
      res.json = jest.fn().mockReturnThis();
      res.send = jest.fn().mockReturnThis();
      res.cookie = jest.fn().mockReturnThis();
      res.clearCookie = jest.fn().mockReturnThis();
    } catch (e) {
      // Если jest.fn не доступен, используем наши моки
    }
  }
  return res;
};

/**
 * Мок для Express next
 */
export const createMockNext = () => {
  const fn = function() {};
  
  if (typeof jest !== 'undefined') {
    try {
      return jest.fn();
    } catch (e) {
      // Если jest.fn не доступен
    }
  }
  return fn;
};

