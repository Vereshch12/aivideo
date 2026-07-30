/**
 * Unit тесты для rewardsService
 */
import { describe, it, expect, beforeEach } from '@jest/globals';
import {
  rewardForView,
  rewardForGeneration,
  rewardForResources,
  rewardForHolding
} from '../../../src/services/rewardsService.js';
import { createTestUser } from '../../helpers/testHelpers.js';
import { cleanupMongoCollections } from '../../helpers/dbHelpers.js';
import User from '../../../src/models/User.js';
import Reward from '../../../src/models/Reward.js';
import CustomPoints from '../../../src/models/CustomPoints.js';

describe('RewardsService', () => {
  beforeEach(async () => {
    await cleanupMongoCollections();
  });

  describe('rewardForView', () => {
    it('должен начислить поинты за случайный просмотр из фида', async () => {
      const user = await createTestUser({ pointsBalance: 50 });

      const reward = await rewardForView({
        userId: user._id.toString(),
        postId: 'video123',
        viewDuration: 30,
        isRandomFeed: true
      });

      expect(reward).toBeTruthy();
      expect(reward.amount).toBe(0.01);
      expect(reward.reason).toBe('view');
      expect(reward.status).toBe('paid');

      const updatedUser = await User.findById(user._id);
      expect(updatedUser.pointsBalance).toBeCloseTo(50.01, 5);
    });

    it('не должен начислить поинты за прямой просмотр (не из фида)', async () => {
      const user = await createTestUser({ pointsBalance: 50 });

      const reward = await rewardForView({
        userId: user._id.toString(),
        postId: 'video123',
        viewDuration: 30,
        isRandomFeed: false
      });

      expect(reward).toBeNull();

      // Баланс не должен измениться
      const updatedUser = await User.findById(user._id);
      expect(updatedUser.pointsBalance).toBe(50);
    });

    it('должен создать запись Reward с правильными метаданными', async () => {
      const user = await createTestUser();

      const reward = await rewardForView({
        userId: user._id.toString(),
        postId: 'video123',
        viewDuration: 45,
        isRandomFeed: true
      });

      const savedReward = await Reward.findById(reward._id);
      expect(savedReward.metadata.videoId).toBe('video123');
      expect(savedReward.metadata.viewDuration).toBe(45);
      expect(savedReward.metadata.isRandomFeed).toBe(true);
    });
  });

  describe('rewardForGeneration', () => {
    it('должен начислить поинты за генерацию контента', async () => {
      const user = await createTestUser({ pointsBalance: 100 });

      const reward = await rewardForGeneration({
        userId: user._id.toString(),
        generationId: 'gen123',
        videoId: 'video456'
      });

      expect(reward).toBeTruthy();
      expect(reward.amount).toBe(10); // Базовая награда за генерацию
      expect(reward.reason).toBe('generation');
      expect(reward.status).toBe('paid');

      // Проверяем обновленный баланс
      const updatedUser = await User.findById(user._id);
      expect(updatedUser.pointsBalance).toBe(110);
    });

    it('должен сохранить метаданные генерации', async () => {
      const user = await createTestUser();

      const reward = await rewardForGeneration({
        userId: user._id.toString(),
        generationId: 'gen789',
        postId: 'post999'
      });

      const savedReward = await Reward.findById(reward._id);
      expect(savedReward.metadata.generationId).toBe('gen789');
      expect(savedReward.metadata.postId).toBe('post999');
    });
  });

  describe('rewardForResources', () => {
    it('должен начислить поинты за предоставление CPU ресурсов', async () => {
      const user = await createTestUser({ pointsBalance: 0 });

      const reward = await rewardForResources({
        userId: user._id.toString(),
        resourceHours: 2,
        gpu: false
      });

      expect(reward).toBeTruthy();
      expect(reward.amount).toBe(20); // 10 базовых * 2 часа
      expect(reward.reason).toBe('resource');
      
      const updatedUser = await User.findById(user._id);
      expect(updatedUser.pointsBalance).toBe(20);
    });

    it('должен начислить больше поинтов за GPU ресурсы', async () => {
      const user = await createTestUser({ pointsBalance: 0 });

      const reward = await rewardForResources({
        userId: user._id.toString(),
        resourceHours: 1,
        gpu: true
      });

      expect(reward).toBeTruthy();
      expect(reward.amount).toBe(50); // 50 базовых * 1 час для GPU
      expect(reward.metadata.gpu).toBe(true);
      
      const updatedUser = await User.findById(user._id);
      expect(updatedUser.pointsBalance).toBe(50);
    });

    it('должен корректно вычислять награду за дробные часы', async () => {
      const user = await createTestUser({ pointsBalance: 0 });

      const reward = await rewardForResources({
        userId: user._id.toString(),
        resourceHours: 0.5,
        gpu: false
      });

      expect(reward.amount).toBe(5); // 10 * 0.5
    });
  });

  describe('rewardForHolding', () => {
    it('должен начислить награду за холдинг пользовательских поинтов', async () => {
      const issuer = await createTestUser();
      
      // Создаем пользовательские поинты с включенными наградами
      const customPoints = await CustomPoints.create({
        issuerId: issuer._id,
        name: 'Hold Token',
        symbol: 'HOLD',
        totalSupply: 1000,
        rewardsEnabled: true,
        rewardRate: 5, // 5% награда
        holders: [{
          userId: issuer._id,
          balance: 1000
        }]
      });

      const reward = await rewardForHolding({
        userId: issuer._id.toString(),
        customPointsId: customPoints._id.toString(),
        rewardRate: 5
      });

      expect(reward).toBeTruthy();
      expect(reward.amount).toBe(50); // 1000 * 5%
      expect(reward.reason).toBe('holding');

      // Проверяем обновленный баланс держателя
      const updatedPoints = await CustomPoints.findById(customPoints._id);
      const holder = updatedPoints.holders.find(h => 
        h.userId.toString() === issuer._id.toString()
      );
      expect(holder.balance).toBe(1050); // 1000 + 50
    });

    it('не должен начислить награду если rewards не включены', async () => {
      const issuer = await createTestUser();
      
      const customPoints = await CustomPoints.create({
        issuerId: issuer._id,
        name: 'No Rewards Token',
        symbol: 'NORE',
        totalSupply: 1000,
        rewardsEnabled: false,
        holders: [{
          userId: issuer._id,
          balance: 1000
        }]
      });

      const reward = await rewardForHolding({
        userId: issuer._id.toString(),
        customPointsId: customPoints._id.toString(),
        rewardRate: 5
      });

      expect(reward).toBeNull();
    });

    it('не должен начислить награду если баланс держателя равен 0', async () => {
      const issuer = await createTestUser();
      
      const customPoints = await CustomPoints.create({
        issuerId: issuer._id,
        name: 'Zero Balance Token',
        symbol: 'ZERO',
        totalSupply: 1000,
        rewardsEnabled: true,
        rewardRate: 5,
        holders: [{
          userId: issuer._id,
          balance: 0
        }]
      });

      const reward = await rewardForHolding({
        userId: issuer._id.toString(),
        customPointsId: customPoints._id.toString(),
        rewardRate: 5
      });

      expect(reward).toBeNull();
    });
  });
});

