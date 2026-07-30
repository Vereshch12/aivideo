/**
 * Unit тесты для storageService
 * Тестирует сохранение файлов (видео и изображений)
 */
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import os from 'os';

describe('StorageService', () => {
  const originalEnv = process.env;
  let testStoragePath;
  let storageService;

  beforeEach(() => {
    // Создаем временную директорию для тестов
    testStoragePath = path.join(os.tmpdir(), `aivideo-test-${Date.now()}`);
    process.env = { ...originalEnv };
    process.env.LOCAL_STORAGE_PATH = testStoragePath;
    process.env.STORAGE_TYPE = 'local';
    
    // Перезагружаем модуль чтобы применить новую переменную окружения
    jest.resetModules();
    storageService = require('../../../src/services/storageService.js');
  });

  afterEach(() => {
    // Очищаем временную директорию после тестов
    if (fs.existsSync(testStoragePath)) {
      try {
        fs.rmSync(testStoragePath, { recursive: true, force: true });
      } catch (error) {
        // Игнорируем ошибки очистки
      }
    }
    process.env = originalEnv;
    jest.resetModules();
  });

  describe('saveVideoFile', () => {
    it('должен сохранить видео файл с автоматически сгенерированным именем', async () => {
      const videoBuffer = Buffer.from('fake-video-content');

      const result = await storageService.saveVideoFile(videoBuffer);

      expect(result).toHaveProperty('filePath');
      expect(result).toHaveProperty('publicUrl');
      expect(result).toHaveProperty('fileSize', videoBuffer.length);
      expect(result).toHaveProperty('fileHash');
      expect(result.publicUrl).toMatch(/^\/api\/videos\/[a-f0-9]+\.mp4$/);
      expect(fs.existsSync(result.filePath)).toBe(true);
      expect(fs.readFileSync(result.filePath)).toEqual(videoBuffer);
    });

    it('должен сохранить видео файл с указанным именем', async () => {
      const videoBuffer = Buffer.from('fake-video-content');
      const filename = 'my-video.mp4';

      const result = await storageService.saveVideoFile(videoBuffer, filename);

      expect(result.filePath).toContain(filename);
      expect(result.publicUrl).toBe(`/api/videos/${filename}`);
      expect(fs.existsSync(result.filePath)).toBe(true);
      expect(fs.readFileSync(result.filePath)).toEqual(videoBuffer);
    });

    it('должен создать директорию если её нет', async () => {
      const videoBuffer = Buffer.from('fake-video-content');
      // Убеждаемся что директории нет
      if (fs.existsSync(testStoragePath)) {
        fs.rmSync(testStoragePath, { recursive: true, force: true });
      }

      await storageService.saveVideoFile(videoBuffer);

      expect(fs.existsSync(testStoragePath)).toBe(true);
    });

    it('должен вычислить правильный хэш файла', async () => {
      const videoBuffer = Buffer.from('test-content');

      const result = await storageService.saveVideoFile(videoBuffer);

      expect(result.fileHash).toBeTruthy();
      expect(result.fileHash).toHaveLength(64); // SHA256 hex string
    });
  });

  describe('saveImageFile', () => {
    it('должен сохранить изображение с автоматически сгенерированным именем', async () => {
      const imageBuffer = Buffer.from('fake-image-content');

      const result = await storageService.saveImageFile(imageBuffer);

      expect(result).toHaveProperty('filePath');
      expect(result).toHaveProperty('publicUrl');
      expect(result).toHaveProperty('fileSize', imageBuffer.length);
      expect(result).toHaveProperty('fileHash');
      expect(result.publicUrl).toMatch(/^\/api\/videos\/[a-f0-9]+\.png$/);
      expect(fs.existsSync(result.filePath)).toBe(true);
      expect(fs.readFileSync(result.filePath)).toEqual(imageBuffer);
    });

    it('должен сохранить изображение с указанным именем', async () => {
      const imageBuffer = Buffer.from('fake-image-content');
      const filename = 'scene_01.png';

      const result = await storageService.saveImageFile(imageBuffer, filename);

      expect(result.filePath).toContain(filename);
      expect(result.publicUrl).toBe(`/api/videos/${filename}`);
      expect(fs.existsSync(result.filePath)).toBe(true);
      expect(fs.readFileSync(result.filePath)).toEqual(imageBuffer);
    });

    it('должен создать директорию если её нет', async () => {
      const imageBuffer = Buffer.from('fake-image-content');
      // Убеждаемся что директории нет
      if (fs.existsSync(testStoragePath)) {
        fs.rmSync(testStoragePath, { recursive: true, force: true });
      }

      await storageService.saveImageFile(imageBuffer);

      expect(fs.existsSync(testStoragePath)).toBe(true);
    });

    it('должен вычислить правильный хэш изображения', async () => {
      const imageBuffer = Buffer.from('test-image-content');

      const result = await storageService.saveImageFile(imageBuffer);

      expect(result.fileHash).toBeTruthy();
      expect(result.fileHash).toHaveLength(64); // SHA256 hex string
    });

    it('должен сохранить изображения с разными расширениями', async () => {
      const imageBuffer = Buffer.from('fake-image');

      const extensions = ['scene_01.png', 'image.jpg', 'photo.jpeg', 'pic.gif', 'img.webp'];

      for (const filename of extensions) {
        const result = await storageService.saveImageFile(imageBuffer, filename);
        expect(result.publicUrl).toBe(`/api/videos/${filename}`);
        expect(fs.existsSync(result.filePath)).toBe(true);
      }
    });
  });

  describe('getFilePathFromUrl', () => {
    it('должен извлечь путь к файлу из публичного URL', () => {
      const publicUrl = '/api/videos/test-video.mp4';
      const result = storageService.getFilePathFromUrl(publicUrl);

      expect(result).toBe(path.join(testStoragePath, 'test-video.mp4'));
    });

    it('должен вернуть null для невалидного URL', () => {
      const invalidUrls = [
        '/api/videos/../etc/passwd',
        '/api/videos/../../secret',
        '/api/videos/file/with/slashes.mp4',
      ];

      for (const url of invalidUrls) {
        const result = storageService.getFilePathFromUrl(url);
        expect(result).toBeNull();
      }
    });

    it('должен обработать URL с изображениями', () => {
      const imageUrl = '/api/videos/scene_01.png';
      const result = storageService.getFilePathFromUrl(imageUrl);

      expect(result).toBe(path.join(testStoragePath, 'scene_01.png'));
    });
  });

  describe('fileExists', () => {
    it('должен вернуть true если файл существует', async () => {
      const videoBuffer = Buffer.from('test-content');
      const result = await storageService.saveVideoFile(videoBuffer, 'existing-file.mp4');
      const publicUrl = result.publicUrl;

      const exists = storageService.fileExists(publicUrl);

      expect(exists).toBe(true);
    });

    it('должен вернуть false если файл не существует', () => {
      const publicUrl = '/api/videos/non-existing-file.mp4';

      const result = storageService.fileExists(publicUrl);

      expect(result).toBe(false);
    });

    it('должен вернуть false для невалидного URL', () => {
      const invalidUrl = '/api/videos/../etc/passwd';
      const result = storageService.fileExists(invalidUrl);

      expect(result).toBe(false);
    });
  });

  describe('deleteVideoFile', () => {
    it('должен удалить существующий файл', async () => {
      const videoBuffer = Buffer.from('test-content');
      const saveResult = await storageService.saveVideoFile(videoBuffer, 'file-to-delete.mp4');
      const publicUrl = saveResult.publicUrl;

      expect(fs.existsSync(saveResult.filePath)).toBe(true);

      const result = await storageService.deleteVideoFile(publicUrl);

      expect(result).toBe(true);
      expect(fs.existsSync(saveResult.filePath)).toBe(false);
    });

    it('должен вернуть false если файл не существует', async () => {
      const publicUrl = '/api/videos/non-existing.mp4';

      const result = await storageService.deleteVideoFile(publicUrl);

      expect(result).toBe(false);
    });

    it('должен обработать ошибку при удалении', async () => {
      // Создаем файл и делаем его недоступным для удаления через мок
      const videoBuffer = Buffer.from('test-content');
      const saveResult = await storageService.saveVideoFile(videoBuffer, 'file-with-error.mp4');
      const publicUrl = saveResult.publicUrl;

      // Используем spy для симуляции ошибки
      const unlinkSyncSpy = jest.spyOn(fs, 'unlinkSync').mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const result = await storageService.deleteVideoFile(publicUrl);

      expect(result).toBe(false);
      unlinkSyncSpy.mockRestore();
    });
  });

  describe('Конфигурация через переменные окружения', () => {
    it('должен использовать кастомный путь из переменной окружения', async () => {
      const customPath = path.join(os.tmpdir(), `custom-test-${Date.now()}`);
      process.env.LOCAL_STORAGE_PATH = customPath;
      
      // Перезагружаем модуль чтобы применить новую переменную окружения
      jest.resetModules();
      const customStorageService = require('../../../src/services/storageService.js');
      
      const imageBuffer = Buffer.from('test');
      const result = await customStorageService.saveImageFile(imageBuffer, 'test.png');

      expect(result.filePath).toContain(customPath);
      expect(fs.existsSync(result.filePath)).toBe(true);
      
      // Очистка
      if (fs.existsSync(customPath)) {
        fs.rmSync(customPath, { recursive: true, force: true });
      }
    });
  });
});

