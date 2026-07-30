/**
 * Unit тесты для auth middleware
 */
import { describe, it, expect, beforeEach } from '@jest/globals';
import { authenticateToken } from '../../../src/middleware/auth.js';
import { createMockRequest, createMockResponse, createMockNext, generateTestToken } from '../../helpers/testHelpers.js';
import { createTestUser } from '../../helpers/testHelpers.js';
import { cleanupMongoCollections } from '../../helpers/dbHelpers.js';

describe('authenticateToken middleware', () => {
  beforeEach(async () => {
    await cleanupMongoCollections();
  });

  it('должен пропустить запрос с валидным токеном', async () => {
    const user = await createTestUser();
    const token = await generateTestToken(user._id.toString());

    const req = createMockRequest({
      headers: {
        authorization: `Bearer ${token}`
      }
    });
    const res = createMockResponse();
    const next = createMockNext();

    await authenticateToken(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toHaveProperty('userId');
    expect(req.user.userId).toBe(user._id.toString());
  });

  it('должен вернуть 401 без токена', async () => {
    const req = createMockRequest({
      headers: {}
    });
    const res = createMockResponse();
    const next = createMockNext();

    await authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.any(String) })
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('должен вернуть 401 с невалидным токеном', async () => {
    const req = createMockRequest({
      headers: {
        authorization: 'Bearer invalid.token.here'
      }
    });
    const res = createMockResponse();
    const next = createMockNext();

    await authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, error: expect.any(String) })
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('должен обработать токен без префикса Bearer', async () => {
    const user = await createTestUser();
    const token = await generateTestToken(user._id.toString());

    const req = createMockRequest({
      headers: {
        authorization: token
      }
    });
    const res = createMockResponse();
    const next = createMockNext();

    await authenticateToken(req, res, next);

    // Должен вернуть 401, так как токен без Bearer не будет распознан
    expect(res.status).toHaveBeenCalledWith(401);
  });
});

