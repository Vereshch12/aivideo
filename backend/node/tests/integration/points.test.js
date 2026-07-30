/**
 * Integration тесты для Points API endpoints
 */
import { describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import pointsRouter from '../../src/routes/points.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { createTestUser, generateTestToken } from '../helpers/testHelpers.js';
import User from '../../src/models/User.js';

const app = express();
app.use(express.json());
app.use('/api/points', pointsRouter);
app.use(errorHandler);

describe('Points API Integration Tests', () => {
  let authToken;
  let userId;
  let user2Id;

  beforeEach(async () => {
    // Создаем пользователей перед каждым тестом (global afterEach очищает БД)
    const user1 = await createTestUser({
      email: `pointsuser1_${Date.now()}@test.com`,
      pointsBalance: 200,
    });
    const user2 = await createTestUser({
      email: `pointsuser2_${Date.now()}@test.com`,
      pointsBalance: 100,
    });
    userId = user1._id.toString();
    user2Id = user2._id.toString();
    authToken = await generateTestToken(userId);
  });

  describe('GET /api/points/balance', () => {
    it('должен вернуть баланс авторизованного пользователя', async () => {
      const response = await request(app)
        .get('/api/points/balance')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('balance');
      expect(response.body.data.balance).toHaveProperty('platformPoints');
      expect(response.body.data.balance.platformPoints).toBe(200);
    });

    it('должен вернуть 401 без авторизации', async () => {
      await request(app)
        .get('/api/points/balance')
        .expect(401);
    });
  });

  describe('POST /api/points/transfer', () => {
    it('должен успешно перевести поинты', async () => {
      const response = await request(app)
        .post('/api/points/transfer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          toUserId: user2Id,
          amount: 50,
          useEscrow: false
        })
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('transaction');
      expect(response.body.data.transaction.amount).toBe(50);

      const user1 = await User.findById(userId);
      const user2 = await User.findById(user2Id);
      expect(user1.pointsBalance).toBe(150);
      expect(user2.pointsBalance).toBe(150);
    });

    it('должен вернуть ошибку при недостаточном балансе', async () => {
      const response = await request(app)
        .post('/api/points/transfer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          toUserId: user2Id,
          amount: 500, // Больше чем баланс (200)
          useEscrow: false
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('должен вернуть ошибку при отсутствии обязательных полей', async () => {
      const response = await request(app)
        .post('/api/points/transfer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          // toUserId и amount отсутствуют
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('должен создать escrow транзакцию при useEscrow=true', async () => {
      const response = await request(app)
        .post('/api/points/transfer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          toUserId: user2Id,
          amount: 50,
          useEscrow: true
        })
        .expect(200);

      expect(response.body.data.transaction.type).toBe('escrow');
      expect(response.body.data.transaction.status).toBe('pending');
    });
  });

  describe('POST /api/points/issue', () => {
    it('должен успешно выпустить пользовательские поинты', async () => {
      const response = await request(app)
        .post('/api/points/issue')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Test Token',
          symbol: 'TEST',
          totalSupply: 1000,
          metadata: {
            description: 'Test token description'
          }
        })
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('customPoints');
      expect(response.body.data.customPoints.name).toBe('Test Token');
      expect(response.body.data.customPoints.symbol).toBe('TEST');
      expect(response.body.data.customPoints.totalSupply).toBe(1000);
    });

    it('должен вернуть ошибку при отсутствии обязательных полей', async () => {
      const response = await request(app)
        .post('/api/points/issue')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Test Token'
          // symbol и totalSupply отсутствуют
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/points/market', () => {
    it('должен вернуть маркетплейс поинтов', async () => {
      // Создаем несколько пользовательских поинтов
      await request(app)
        .post('/api/points/issue')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Token 1',
          symbol: 'TK1',
          totalSupply: 1000
        });

      const response = await request(app)
        .get('/api/points/market')
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('market');
      expect(Array.isArray(response.body.data.market)).toBe(true);
    });

    it('должен фильтровать по symbol', async () => {
      await request(app)
        .post('/api/points/issue')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Filter Token',
          symbol: 'FILTER',
          totalSupply: 1000
        });

      const response = await request(app)
        .get('/api/points/market?symbol=FILTER')
        .expect(200);

      expect(response.body.data.market.length).toBeGreaterThanOrEqual(1);
      expect(response.body.data.market[0].symbol).toBe('FILTER');
    });
  });

  describe('GET /api/points/transactions', () => {
    it('должен вернуть историю транзакций', async () => {
      // Создаем транзакцию
      await request(app)
        .post('/api/points/transfer')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          toUserId: user2Id,
          amount: 20,
          useEscrow: false
        });

      const response = await request(app)
        .get('/api/points/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('transactions');
      expect(Array.isArray(response.body.data.transactions)).toBe(true);
    });

    it('должен поддерживать пагинацию', async () => {
      const response = await request(app)
        .get('/api/points/transactions?limit=10&offset=0')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.data.transactions.length).toBeLessThanOrEqual(10);
    });
  });
});

