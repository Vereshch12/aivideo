/**
 * Integration тесты для Video API endpoints
 * Тестирует полный цикл работы с генерацией видео, включая загрузку файлов
 */
// Устанавливаем JWT_SECRET до импорта модулей
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

import { describe, it, expect, beforeEach, beforeAll, jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import videoRouter from '../../src/routes/video.js';
import { cleanupMongoCollections } from '../helpers/dbHelpers.js';
import { createTestUser, generateTestToken } from '../helpers/testHelpers.js';
import User from '../../src/models/User.js';
import path from 'path';
import fs from 'fs';
import axios from 'axios';

// Mock axios для избежания реальных вызовов к Python API
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: jest.fn(() => Promise.resolve({
      data: { success: true, data: { id: 'mock-cloud-task-id' } }
    })),
  },
}));

// Mock matchmakingService
jest.mock('../../src/services/matchmaking.js', () => ({
  __esModule: true,
  default: {
    addTask: jest.fn(() => null), // Always return null to force cloud fallback
    getStats: jest.fn(() => ({ activeResources: 0, pendingTasks: 0 })),
    releaseResource: jest.fn(),
  },
}));

const app = express();
app.use(express.json());
app.use('/api/video', videoRouter);

describe('Video API Integration Tests', () => {
  let authToken;
  let userId;

  beforeAll(async () => {
    // Создаем тестового пользователя
    const user = await createTestUser({
      email: 'videouser@test.com',
      pointsBalance: 500,
    });

    userId = user._id.toString();
    authToken = await generateTestToken(userId);
  });

  beforeEach(async () => {
    await cleanupMongoCollections();
    jest.clearAllMocks();
  });

  describe('POST /api/video/generate', () => {
    describe('JSON запросы (без файлов)', () => {
      it('должен успешно создать задачу генерации с минимальными параметрами', async () => {
        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: 'Create a video about artificial intelligence',
          })
          .expect(200);

        expect(response.body).toHaveProperty('success', true);
        expect(response.body).toHaveProperty('task');
        expect(response.body.task).toHaveProperty('taskId');
      });

      it('должен успешно создать задачу с полными параметрами генерации', async () => {
        const parameters = {
          duration: 30,
          aspectRatio: '9:16',
          style: 'realistic',
          mood: 'happy',
          language: 'ru',
          voiceGender: 'female',
          voiceSpeed: 'normal',
          musicGenre: 'electronic',
          subtitles: true,
          resolution: '1080p',
          fps: 30,
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: 'Create an educational video',
            model: 'gemini',
            parameters,
            preferLocal: false,
          })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.task).toHaveProperty('taskId');
      });

      it('должен обработать задачу с китайским языком', async () => {
        const parameters = {
          language: 'zh',
          aspectRatio: '9:16',
          style: 'animated',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: '创建一个关于AI的视频',
            model: 'gemini',
            parameters,
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен обработать задачу только с соотношением сторон 9:16', async () => {
        const parameters = {
          aspectRatio: '9:16',
          duration: 60,
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: 'TikTok style video',
            parameters,
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен вернуть ошибку при отсутствии prompt', async () => {
        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            model: 'gemini',
          })
          .expect(400);

        expect(response.body.success).toBe(false);
        expect(response.body.error).toBe('Prompt is required');
      });

      it('должен вернуть 401 без авторизации', async () => {
        await request(app)
          .post('/api/video/generate')
          .send({
            prompt: 'Test video',
          })
          .expect(401);
      });

      it('должен использовать значения по умолчанию для опциональных полей', async () => {
        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: 'Simple video',
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });
    });

    describe('Multipart запросы (с аудиофайлом)', () => {
      // Создаем временный тестовый аудиофайл
      const createTestAudioFile = () => {
        const audioContent = Buffer.from('fake-audio-content-for-testing');
        return {
          buffer: audioContent,
          originalname: 'test-audio.mp3',
          mimetype: 'audio/mpeg',
          size: audioContent.length,
        };
      };

      it('должен успешно создать задачу с загруженным аудиофайлом', async () => {
        const audioFile = createTestAudioFile();
        const parameters = {
          duration: 30,
          aspectRatio: '9:16',
          musicGenre: 'none',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Video with custom audio')
          .field('model', 'gemini')
          .field('parameters', JSON.stringify(parameters))
          .field('preferLocal', 'false')
          .attach('audioFile', audioFile.buffer, {
            filename: audioFile.originalname,
            contentType: audioFile.mimetype,
          })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.task).toHaveProperty('taskId');
      });

      it('должен обработать задачу с музыкой и своей аудиодорожкой одновременно', async () => {
        const audioFile = createTestAudioFile();
        const parameters = {
          duration: 60,
          aspectRatio: '9:16',
          musicGenre: 'electronic', // Музыка
          // customAudioFile будет добавлен автоматически из файла
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Video with both music and custom audio')
          .field('model', 'heygen')
          .field('parameters', JSON.stringify(parameters))
          .attach('audioFile', audioFile.buffer, {
            filename: 'background.mp3',
            contentType: 'audio/mpeg',
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен успешно создать задачу с загруженным документом', async () => {
        const documentContent = Buffer.from('This is test document content for video generation');
        const parameters = {
          duration: 30,
          aspectRatio: '9:16',
          language: 'en',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Video based on document')
          .field('model', 'gemini')
          .field('parameters', JSON.stringify(parameters))
          .field('preferLocal', 'false')
          .attach('documentFile', documentContent, {
            filename: 'script.txt',
            contentType: 'text/plain',
          })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.task).toHaveProperty('taskId');
      });

      it('должен обработать задачу с документом PDF', async () => {
        const pdfContent = Buffer.from('%PDF-1.4 fake pdf content');
        const parameters = {
          duration: 60,
          aspectRatio: '9:16',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Video from PDF document')
          .field('model', 'gemini')
          .field('parameters', JSON.stringify(parameters))
          .attach('documentFile', pdfContent, {
            filename: 'info.pdf',
            contentType: 'application/pdf',
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен обработать задачу с аудиофайлом и документом одновременно', async () => {
        const audioFile = createTestAudioFile();
        const documentContent = Buffer.from('Document content for video');
        const parameters = {
          duration: 60,
          aspectRatio: '9:16',
          musicGenre: 'jazz',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Video with audio and document')
          .field('model', 'gemini')
          .field('parameters', JSON.stringify(parameters))
          .attach('audioFile', audioFile.buffer, {
            filename: 'audio.mp3',
            contentType: 'audio/mpeg',
          })
          .attach('documentFile', documentContent, {
            filename: 'script.txt',
            contentType: 'text/plain',
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен отклонить документ с неподдерживаемым форматом', async () => {
        const invalidFile = {
          buffer: Buffer.from('fake-content'),
          originalname: 'test.exe',
          mimetype: 'application/x-msdownload',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Test video')
          .attach('documentFile', invalidFile.buffer, {
            filename: invalidFile.originalname,
            contentType: invalidFile.mimetype,
          })
          .expect(400);

        expect(response.body.success).toBe(false);
      });

      it('должен отклонить файл с неподдерживаемым форматом', async () => {
        const invalidFile = {
          buffer: Buffer.from('fake-content'),
          originalname: 'test.txt',
          mimetype: 'text/plain',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Test video')
          .attach('audioFile', invalidFile.buffer, {
            filename: invalidFile.originalname,
            contentType: invalidFile.mimetype,
          })
          .expect(400);

        expect(response.body.success).toBe(false);
      });

      it('должен отклонить файл превышающий лимит размера', async () => {
        // Создаем файл больше 50MB
        const largeFile = Buffer.alloc(51 * 1024 * 1024); // 51MB
        largeFile.fill('a');

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Test video')
          .attach('audioFile', largeFile, {
            filename: 'large.mp3',
            contentType: 'audio/mpeg',
          })
          .expect(413); // Payload Too Large

        // Multer вернет ошибку 413 для слишком большого файла
      });

      it('должен обработать различные форматы аудио', async () => {
        const formats = [
          { ext: 'mp3', mime: 'audio/mpeg' },
          { ext: 'wav', mime: 'audio/wav' },
          { ext: 'm4a', mime: 'audio/m4a' },
          { ext: 'aac', mime: 'audio/aac' },
        ];

        for (const format of formats) {
          const audioFile = {
            buffer: Buffer.from('test-audio'),
            originalname: `test.${format.ext}`,
            mimetype: format.mime,
          };

          const response = await request(app)
            .post('/api/video/generate')
            .set('Authorization', `Bearer ${authToken}`)
            .field('prompt', `Test with ${format.ext}`)
            .attach('audioFile', audioFile.buffer, {
              filename: audioFile.originalname,
              contentType: audioFile.mimetype,
            })
            .expect(200);

          expect(response.body.success).toBe(true);
        }
      });

      it('должен корректно парсить JSON параметры из FormData', async () => {
        const audioFile = createTestAudioFile();
        const complexParameters = {
          duration: 45,
          aspectRatio: '9:16',
          style: 'animated',
          mood: 'energetic',
          language: 'en',
          voiceGender: 'male',
          voiceSpeed: 'fast',
          backgroundType: 'nature',
          musicGenre: 'rock',
          subtitles: true,
          resolution: '4k',
          fps: 60,
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Complex video generation')
          .field('parameters', JSON.stringify(complexParameters))
          .attach('audioFile', audioFile.buffer, {
            filename: 'complex.mp3',
            contentType: 'audio/mpeg',
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен обработать некорректный JSON в parameters', async () => {
        const audioFile = createTestAudioFile();

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .field('prompt', 'Test video')
          .field('parameters', 'invalid-json-{')
          .attach('audioFile', audioFile.buffer, {
            filename: 'test.mp3',
            contentType: 'audio/mpeg',
          })
          .expect(200); // Должен обработать с пустыми parameters

        expect(response.body.success).toBe(true);
      });
    });

    describe('Комбинации параметров', () => {
      it('должен обработать задачу с музыкой без своей аудиодорожки', async () => {
        const parameters = {
          duration: 30,
          aspectRatio: '9:16',
          musicGenre: 'jazz',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: 'Video with music only',
            parameters,
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен обработать задачу без музыки и без своей аудиодорожки', async () => {
        const parameters = {
          duration: 30,
          aspectRatio: '9:16',
          musicGenre: 'none',
        };

        const response = await request(app)
          .post('/api/video/generate')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            prompt: 'Silent video',
            parameters,
          })
          .expect(200);

        expect(response.body.success).toBe(true);
      });

      it('должен обработать задачу с разными моделями', async () => {
        const models = ['gemini', 'heygen', 'synthesia'];

        for (const model of models) {
          const response = await request(app)
            .post('/api/video/generate')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
              prompt: `Test with ${model}`,
              model,
            })
            .expect(200);

          expect(response.body.success).toBe(true);
        }
      });
    });
  });

  describe('GET /api/video/task/:taskId', () => {
    it('должен вернуть статус задачи', async () => {
      const response = await request(app)
        .get('/api/video/task/test-task-id')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('status');
      expect(response.body.status).toHaveProperty('taskId', 'test-task-id');
      expect(response.body.status).toHaveProperty('status');
    });

    it('должен вернуть 401 без авторизации', async () => {
      await request(app)
        .get('/api/video/task/test-task-id')
        .expect(401);
    });
  });
});

