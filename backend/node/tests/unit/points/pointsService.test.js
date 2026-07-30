/**
 * Unit тесты для pointsService
 */
import { describe, it, expect, beforeEach } from '@jest/globals';
import {
  getBalance,
  transferPoints,
  releaseEscrow,
  issueCustomPoints,
  getMarketplace,
  getTransactions
} from '../../../src/services/pointsService.js';
import { createTestUser, createTestUserWithPassword } from '../../helpers/testHelpers.js';
import { cleanupMongoCollections } from '../../helpers/dbHelpers.js';
import User from '../../../src/models/User.js';
import Transaction from '../../../src/models/Transaction.js';
import CustomPoints from '../../../src/models/CustomPoints.js';

describe('PointsService', () => {
  beforeEach(async () => {
    await cleanupMongoCollections();
  });

  describe('getBalance', () => {
    it('должен вернуть баланс пользователя', async () => {
      const user = await createTestUser({ pointsBalance: 150 });
      const balance = await getBalance(user._id.toString());

      expect(balance.platformPoints).toBe(150);
      expect(balance.customPoints).toBeInstanceOf(Array);
    });

    it('должен вернуть ошибку для несуществующего пользователя', async () => {
      await expect(
        getBalance('507f1f77bcf86cd799439011')
      ).rejects.toThrow('User not found');
    });
  });

  describe('transferPoints', () => {
    it('должен успешно перевести поинты между пользователями', async () => {
      const fromUser = await createTestUser({ pointsBalance: 100 });
      const toUser = await createTestUser({ pointsBalance: 50 });

      const transaction = await transferPoints({
        fromUserId: fromUser._id.toString(),
        toUserId: toUser._id.toString(),
        amount: 30,
        useEscrow: false
      });

      expect(transaction.type).toBe('transfer');
      expect(transaction.status).toBe('completed');
      expect(transaction.amount).toBe(30);

      // Проверяем обновленные балансы
      const updatedFrom = await User.findById(fromUser._id);
      const updatedTo = await User.findById(toUser._id);
      expect(updatedFrom.pointsBalance).toBe(70);
      expect(updatedTo.pointsBalance).toBe(80);
    });

    it('должен вернуть ошибку при недостаточном балансе', async () => {
      const fromUser = await createTestUser({ pointsBalance: 10 });
      const toUser = await createTestUser({ pointsBalance: 50 });

      await expect(
        transferPoints({
          fromUserId: fromUser._id.toString(),
          toUserId: toUser._id.toString(),
          amount: 30,
          useEscrow: false
        })
      ).rejects.toThrow('Insufficient balance');
    });

    it('должен вернуть ошибку при переводе самому себе', async () => {
      const user = await createTestUser({ pointsBalance: 100 });

      await expect(
        transferPoints({
          fromUserId: user._id.toString(),
          toUserId: user._id.toString(),
          amount: 30,
          useEscrow: false
        })
      ).rejects.toThrow('Cannot transfer to yourself');
    });

    it('должен создать escrow транзакцию при useEscrow=true', async () => {
      const fromUser = await createTestUser({ pointsBalance: 100 });
      const toUser = await createTestUser({ pointsBalance: 50 });

      const transaction = await transferPoints({
        fromUserId: fromUser._id.toString(),
        toUserId: toUser._id.toString(),
        amount: 30,
        useEscrow: true
      });

      expect(transaction.type).toBe('escrow');
      expect(transaction.status).toBe('pending');

      // При escrow сумма списывается с отправителя, получатель пока не зачислен
      const updatedFrom = await User.findById(fromUser._id);
      const updatedTo = await User.findById(toUser._id);
      expect(updatedFrom.pointsBalance).toBe(70);
      expect(updatedTo.pointsBalance).toBe(50);
    });
  });

  describe('releaseEscrow', () => {
    it('должен освободить escrow транзакцию', async () => {
      const fromUser = await createTestUser({ pointsBalance: 100 });
      const toUser = await createTestUser({ pointsBalance: 50 });

      // Создаем escrow транзакцию
      const escrowTx = await transferPoints({
        fromUserId: fromUser._id.toString(),
        toUserId: toUser._id.toString(),
        amount: 30,
        useEscrow: true
      });

      // Освобождаем escrow
      const releaseTx = await releaseEscrow(escrowTx._id.toString(), toUser._id.toString());

      expect(releaseTx.type).toBe('escrow_release');
      expect(releaseTx.status).toBe('completed');

      // Проверяем обновленные балансы
      const updatedFrom = await User.findById(fromUser._id);
      const updatedTo = await User.findById(toUser._id);
      expect(updatedFrom.pointsBalance).toBe(70);
      expect(updatedTo.pointsBalance).toBe(80);

      // Escrow транзакция должна быть завершена
      const updatedEscrow = await Transaction.findById(escrowTx._id);
      expect(updatedEscrow.status).toBe('completed');
    });

    it('должен вернуть ошибку при попытке освободить не-escrow транзакцию', async () => {
      const fromUser = await createTestUser({ pointsBalance: 100 });
      const toUser = await createTestUser({ pointsBalance: 50 });

      const normalTx = await transferPoints({
        fromUserId: fromUser._id.toString(),
        toUserId: toUser._id.toString(),
        amount: 30,
        useEscrow: false
      });

      await expect(
        releaseEscrow(normalTx._id.toString(), toUser._id.toString())
      ).rejects.toThrow('Invalid escrow transaction');
    });
  });

  describe('issueCustomPoints', () => {
    it('должен успешно выпустить пользовательские поинты', async () => {
      const issuer = await createTestUser();

      const customPoints = await issueCustomPoints({
        issuerId: issuer._id.toString(),
        name: 'My Token',
        symbol: 'MTK',
        totalSupply: 1000,
        metadata: { description: 'My custom token' }
      });

      expect(customPoints.name).toBe('My Token');
      expect(customPoints.symbol).toBe('MTK');
      expect(customPoints.totalSupply).toBe(1000);
      expect(customPoints.holders.length).toBe(1);
      expect(customPoints.holders[0].balance).toBe(1000);
    });

    it('должен вернуть ошибку при дублирующемся symbol для того же пользователя', async () => {
      const issuer = await createTestUser();

      await issueCustomPoints({
        issuerId: issuer._id.toString(),
        name: 'Token 1',
        symbol: 'DUP',
        totalSupply: 1000
      });

      await expect(
        issueCustomPoints({
          issuerId: issuer._id.toString(),
          name: 'Token 2',
          symbol: 'DUP',
          totalSupply: 2000
        })
      ).rejects.toThrow('Points with this symbol already issued');
    });

    it('должен разрешить одинаковый symbol для разных пользователей', async () => {
      const issuer1 = await createTestUser();
      const issuer2 = await createTestUser();

      const points1 = await issueCustomPoints({
        issuerId: issuer1._id.toString(),
        name: 'Token 1',
        symbol: 'SAME',
        totalSupply: 1000
      });

      const points2 = await issueCustomPoints({
        issuerId: issuer2._id.toString(),
        name: 'Token 2',
        symbol: 'SAME',
        totalSupply: 2000
      });

      expect(points1.symbol).toBe('SAME');
      expect(points2.symbol).toBe('SAME');
    });
  });

  describe('getMarketplace', () => {
    it('должен вернуть список пользовательских поинтов', async () => {
      const issuer = await createTestUser();

      await issueCustomPoints({
        issuerId: issuer._id.toString(),
        name: 'Token 1',
        symbol: 'TK1',
        totalSupply: 1000
      });

      await issueCustomPoints({
        issuerId: issuer._id.toString(),
        name: 'Token 2',
        symbol: 'TK2',
        totalSupply: 2000
      });

      const marketplace = await getMarketplace();

      expect(marketplace.length).toBeGreaterThanOrEqual(2);
      expect(marketplace[0]).toHaveProperty('symbol');
      expect(marketplace[0]).toHaveProperty('name');
    });

    it('должен фильтровать по symbol', async () => {
      const issuer = await createTestUser();

      await issueCustomPoints({
        issuerId: issuer._id.toString(),
        name: 'Token 1',
        symbol: 'FILTER',
        totalSupply: 1000
      });

      const marketplace = await getMarketplace({ symbol: 'FILTER' });

      expect(marketplace.length).toBeGreaterThanOrEqual(1);
      expect(marketplace[0].symbol).toBe('FILTER');
    });
  });

  describe('getTransactions', () => {
    it('должен вернуть историю транзакций пользователя', async () => {
      const user1 = await createTestUser();
      const user2 = await createTestUser();

      // Создаем несколько транзакций
      await transferPoints({
        fromUserId: user1._id.toString(),
        toUserId: user2._id.toString(),
        amount: 10,
        useEscrow: false
      });

      await transferPoints({
        fromUserId: user2._id.toString(),
        toUserId: user1._id.toString(),
        amount: 5,
        useEscrow: false
      });

      const transactions = await getTransactions({
        userId: user1._id.toString(),
        limit: 10,
        offset: 0
      });

      expect(transactions.length).toBeGreaterThanOrEqual(2);
      const user1Str = user1._id.toString();
      transactions.forEach(tx => {
        const isRelated =
          String(tx.fromUserId) === user1Str || String(tx.toUserId) === user1Str;
        expect(isRelated).toBe(true);
      });
    });
  });
});

