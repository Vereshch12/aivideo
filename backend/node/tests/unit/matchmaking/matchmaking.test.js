/**
 * Unit тесты для matchmaking сервиса
 */
import { describe, it, expect, beforeEach } from '@jest/globals';
import matchmakingService from '../../../src/services/matchmaking.js';

describe('MatchmakingService', () => {
  beforeEach(() => {
    matchmakingService.resetForTesting();
  });

  describe('registerResource', () => {
    it('должен зарегистрировать ресурс', () => {
      matchmakingService.registerResource('peer1', {
        gpu: true,
        cpu: true,
        capabilities: ['video_generation']
      });

      const stats = matchmakingService.getStats();
      expect(stats.availableResources).toBeGreaterThan(0);
    });

    it('должен зарегистрировать несколько ресурсов', () => {
      matchmakingService.registerResource('peer1', { gpu: true, cpu: true });
      matchmakingService.registerResource('peer2', { gpu: false, cpu: true });
      matchmakingService.registerResource('peer3', { gpu: true, cpu: true });

      const stats = matchmakingService.getStats();
      expect(stats.availableResources).toBe(3);
    });
  });

  describe('addTask и processPendingTasks', () => {
    it('должен добавить задачу в очередь', () => {
      const task = {
        userId: 'user1',
        prompt: 'Generate video',
        model: 'gemini'
      };

      const result = matchmakingService.addTask(task);
      const stats = matchmakingService.getStats();
      
      expect(stats.pendingTasks).toBeGreaterThan(0);
    });

    it('должен распределить задачу доступному ресурсу', () => {
      // Регистрируем ресурс
      matchmakingService.registerResource('peer1', { gpu: true, cpu: true });

      // Добавляем задачу
      const task = {
        userId: 'user1',
        prompt: 'Generate video',
        model: 'gemini'
      };

      const assignment = matchmakingService.addTask(task);
      
      expect(assignment).toBeTruthy();
      expect(assignment.assignedTo).toBe('peer1');
      expect(assignment.task).toEqual(expect.objectContaining({ prompt: 'Generate video' }));
    });

    it('должен вернуть null если нет доступных ресурсов', () => {
      const task = {
        userId: 'user1',
        prompt: 'Generate video',
        model: 'gemini'
      };

      const assignment = matchmakingService.addTask(task);
      
      // Задача должна быть добавлена в очередь, но не назначена
      const stats = matchmakingService.getStats();
      expect(stats.pendingTasks).toBeGreaterThan(0);
    });
  });

  describe('releaseResource', () => {
    it('должен освободить ресурс после завершения задачи', () => {
      matchmakingService.registerResource('peer1', { gpu: true, cpu: true });
      
      // Делаем ресурс busy
      const task = { userId: 'user1', prompt: 'test' };
      matchmakingService.addTask(task);

      // Освобождаем ресурс
      matchmakingService.releaseResource('peer1');

      const stats = matchmakingService.getStats();
      expect(stats.availableResources).toBe(1);
      expect(stats.busyResources).toBe(0);
    });
  });

  describe('unregisterResource', () => {
    it('должен удалить ресурс из списка', () => {
      matchmakingService.registerResource('peer1', { gpu: true, cpu: true });
      matchmakingService.registerResource('peer2', { gpu: true, cpu: true });

      let stats = matchmakingService.getStats();
      expect(stats.availableResources).toBe(2);

      matchmakingService.unregisterResource('peer1');

      stats = matchmakingService.getStats();
      expect(stats.availableResources).toBe(1);
    });
  });

  describe('getStats', () => {
    it('должен вернуть статистику matchmaking', () => {
      matchmakingService.registerResource('peer1', { gpu: true, cpu: true });
      
      const stats = matchmakingService.getStats();
      
      expect(stats).toHaveProperty('availableResources');
      expect(stats).toHaveProperty('busyResources');
      expect(stats).toHaveProperty('pendingTasks');
      expect(typeof stats.availableResources).toBe('number');
      expect(typeof stats.busyResources).toBe('number');
      expect(typeof stats.pendingTasks).toBe('number');
    });
  });
});

