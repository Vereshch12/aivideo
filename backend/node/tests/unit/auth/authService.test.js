/**
 * Unit тесты для authService
 */
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { registerUser, loginUser, generateToken, verifyToken } from '../../../src/auth/authService.js';
import User from '../../../src/models/User.js';
import { createTestUser, createTestUserWithPassword } from '../../helpers/testHelpers.js';
import { cleanupMongoCollections } from '../../helpers/dbHelpers.js';

describe('AuthService', () => {
  beforeEach(async () => {
    await cleanupMongoCollections();
  });

  describe('registerUser', () => {
    it('должен успешно зарегистрировать нового пользователя', async () => {
      const result = await registerUser({
        username: 'newuser',
        email: 'newuser@example.com',
        password: 'password123'
      });

      expect(result).toHaveProperty('user');
      expect(result.user.username).toBe('newuser');
      expect(result.user.email).toBe('newuser@example.com');
      expect(result.user.pointsBalance).toBe(10); // Welcome bonus (без рефералки)
      
      // Проверяем, что пользователь сохранен в БД
      const user = await User.findOne({ email: 'newuser@example.com' });
      expect(user).toBeTruthy();
      expect(user.passwordHash).not.toBe('password123'); // Пароль должен быть захеширован
    });

    it('должен вернуть ошибку при регистрации с дублирующимся email', async () => {
      await createTestUser({ email: 'duplicate@example.com' });

      await expect(
        registerUser({
          username: 'anotheruser',
          email: 'duplicate@example.com',
          password: 'password123'
        })
      ).rejects.toThrow('User with this email or username already exists');
    });

    it('должен вернуть ошибку при регистрации с дублирующимся username', async () => {
      await createTestUser({ username: 'duplicateuser' });

      await expect(
        registerUser({
          username: 'duplicateuser',
          email: 'another@example.com',
          password: 'password123'
        })
      ).rejects.toThrow('User with this email or username already exists');
    });

    it('должен захешировать пароль', async () => {
      const result = await registerUser({
        username: 'hasheduser',
        email: 'hashed@example.com',
        password: 'plainpassword'
      });

      const user = await User.findById(result.user.id);
      expect(user.passwordHash).not.toBe('plainpassword');
      expect(user.passwordHash.length).toBeGreaterThan(20); // bcryptjs hash длинный
    });
  });

  describe('loginUser', () => {
    it('должен успешно залогинить пользователя с правильными credentials', async () => {
      const testUser = await createTestUserWithPassword('correctpassword', {
        email: 'login@example.com'
      });

      const result = await loginUser({
        email: 'login@example.com',
        password: 'correctpassword'
      });

      expect(result).toHaveProperty('user');
      expect(result.user.id.toString()).toBe(testUser._id.toString());
    });

    it('должен вернуть ошибку при логине с неправильным паролем', async () => {
      await createTestUserWithPassword('correctpassword', {
        email: 'wrongpass@example.com'
      });

      await expect(
        loginUser({
          email: 'wrongpass@example.com',
          password: 'wrongpassword'
        })
      ).rejects.toThrow('Invalid credentials');
    });

    it('должен вернуть ошибку при логине с несуществующим email', async () => {
      await expect(
        loginUser({
          email: 'nonexistent@example.com',
          password: 'anypassword'
        })
      ).rejects.toThrow('Invalid credentials');
    });

    it('должен вернуть ошибку для неактивного пользователя', async () => {
      await createTestUserWithPassword('password', {
        email: 'inactive@example.com',
        isActive: false
      });

      await expect(
        loginUser({
          email: 'inactive@example.com',
          password: 'password'
        })
      ).rejects.toThrow('Account is disabled');
    });
  });

  describe('generateToken и verifyToken', () => {
    it('должен генерировать валидный JWT токен', () => {
      const userId = '507f1f77bcf86cd799439011';
      const token = generateToken(userId);

      expect(token).toBeTruthy();
      expect(typeof token).toBe('string');
      
      // Токен должен содержать 3 части (header.payload.signature)
      const parts = token.split('.');
      expect(parts.length).toBe(3);
    });

    it('должен верифицировать валидный токен', () => {
      const userId = '507f1f77bcf86cd799439011';
      const token = generateToken(userId);
      const decoded = verifyToken(token);

      expect(decoded).toHaveProperty('userId');
      expect(decoded.userId).toBe(userId);
    });

    it('должен вернуть null для невалидного токена', () => {
      expect(verifyToken('invalid.token.here')).toBeNull();
    });

    it('должен вернуть null для истекшего токена', async () => {
      const jwt = (await import('jsonwebtoken')).default;
      const JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
      
      const expiredToken = jwt.sign(
        { userId: '123' },
        JWT_SECRET,
        { expiresIn: '-1h' } // Уже истекший
      );

      expect(verifyToken(expiredToken)).toBeNull();
    });
  });
});

