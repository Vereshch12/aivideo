/**
 * Integration тесты для Auth API endpoints
 */
import { describe, it, expect, beforeAll, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import router from '../../src/routes/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { cleanupMongoCollections } from '../helpers/dbHelpers.js';
import User from '../../src/models/User.js';

const app = express();
app.use(express.json());
app.use('/api/auth', router);
app.use(errorHandler);

describe('Auth API Integration Tests', () => {
  beforeEach(async () => {
    await cleanupMongoCollections();
  });

  describe('POST /api/auth/register', () => {
    it('должен успешно зарегистрировать нового пользователя', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'newuser',
          email: 'newuser@example.com',
          password: 'password123'
        })
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('user');
      expect(response.body.data.user.username).toBe('newuser');
      expect(response.body.data.user.email).toBe('newuser@example.com');
      // Токен теперь в cookies, а не в body
      expect(response.headers['set-cookie']).toBeDefined();
    });

    it('должен вернуть ошибку при отсутствии обязательных полей', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'testuser'
          // email и password отсутствуют
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBeDefined();
      expect(
        /required|must be|cannot be empty/i.test(response.body.error)
      ).toBe(true);
    });

    it('должен вернуть ошибку при слишком коротком пароле', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'testuser',
          email: 'test@example.com',
          password: '12345' // Меньше 6 символов
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('6 characters');
    });

    it('должен вернуть ошибку при дублирующемся email', async () => {
      // Создаем первого пользователя
      await request(app)
        .post('/api/auth/register')
        .send({
          username: 'user1',
          email: 'duplicate@example.com',
          password: 'password123'
        });

      // Пытаемся создать второго с тем же email
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'user2',
          email: 'duplicate@example.com',
          password: 'password123'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      // Создаем тестового пользователя
      await request(app)
        .post('/api/auth/register')
        .send({
          username: 'loginuser',
          email: 'login@example.com',
          password: 'password123'
        });
    });

    it('должен успешно залогинить пользователя', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'login@example.com',
          password: 'password123'
        })
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('user');
      expect(response.body.data.user.email).toBe('login@example.com');
      expect(response.headers['set-cookie']).toBeDefined();
    });

    it('должен вернуть ошибку при неправильном пароле', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'login@example.com',
          password: 'wrongpassword'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('должен вернуть ошибку при несуществующем email', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'anypassword'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/auth/me', () => {
    it('должен вернуть текущего пользователя с валидным токеном', async () => {
      const agent = request.agent(app);
      await agent
        .post('/api/auth/register')
        .send({
          username: 'meuser',
          email: 'me@example.com',
          password: 'password123'
        })
        .expect(200);

      const response = await agent.get('/api/auth/me').expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('user');
      expect(response.body.data.user.email).toBe('me@example.com');
    });

    it('должен вернуть 401 без токена', async () => {
      await request(app).get('/api/auth/me').expect(401);
    });

    it('должен вернуть 401 с невалидным токеном', async () => {
      await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.token.here')
        .expect(401);
    });
  });
});

