/**
 * Integration тесты для Videos API endpoints
 * Тестирует раздачу файлов (видео и изображений)
 */
import { describe, it, expect, beforeEach, beforeAll, jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import videosRouter from '../../src/routes/videos.js';
import fs from 'fs';
import path from 'path';
// Не импортируем напрямую, используем моки

// Мокируем fs для тестирования
jest.mock('fs', () => {
  const actualFs = jest.requireActual('fs');
  const { Readable } = require('stream');
  
  return {
    __esModule: true,
    default: {
      ...actualFs,
      existsSync: jest.fn(),
      statSync: jest.fn(),
      createReadStream: jest.fn((filePath, options) => {
        // Создаем реальный поток с тестовыми данными
        const stream = new Readable({
          read() {
            let size = 1024;
            if (options && options.end !== undefined) {
              const start = options.start || 0;
              size = options.end - start + 1;
            }
            const testData = Buffer.alloc(size, 'x');
            this.push(testData);
            this.push(null); // Завершаем поток
          }
        });
        // Эмулируем немедленное чтение
        process.nextTick(() => {
          stream.read();
        });
        return stream;
      }),
    },
  };
});

const app = express();
app.use('/api/videos', videosRouter);

describe('Videos API Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.LOCAL_STORAGE_PATH = '/test/uploads/videos';
    // Сбрасываем моки перед каждым тестом
    const fs = jest.requireMock('fs');
    fs.default.existsSync.mockClear();
    fs.default.statSync.mockClear();
    fs.default.createReadStream.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('GET /api/videos/:filename', () => {
    it('должен вернуть видео файл', async () => {
      const filename = 'test-video.mp4';
      const fileSize = 1024; // Уменьшаем размер для теста

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .buffer()
        .parse((res, callback) => {
          res.setEncoding('binary');
          let data = '';
          res.on('data', chunk => { data += chunk; });
          res.on('end', () => callback(null, Buffer.from(data, 'binary')));
        })
        .expect(200);

      expect(response.headers['content-type']).toBe('video/mp4');
      expect(response.headers['content-length']).toBe(String(fileSize));
      expect(fs.default.createReadStream).toHaveBeenCalled();
    }, 10000);

    it('должен вернуть изображение PNG', async () => {
      const filename = 'scene_01.png';
      const fileSize = 512; // Уменьшаем размер для теста

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .buffer()
        .parse((res, callback) => {
          res.setEncoding('binary');
          let data = '';
          res.on('data', chunk => { data += chunk; });
          res.on('end', () => callback(null, Buffer.from(data, 'binary')));
        })
        .expect(200);

      expect(response.headers['content-type']).toBe('image/png');
      expect(response.headers['content-length']).toBe(String(fileSize));
    }, 10000);

    it('должен вернуть изображение JPEG', async () => {
      const filename = 'image.jpg';
      const fileSize = 256;

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .buffer()
        .parse((res, callback) => {
          res.setEncoding('binary');
          let data = '';
          res.on('data', chunk => { data += chunk; });
          res.on('end', () => callback(null, Buffer.from(data, 'binary')));
        })
        .expect(200);

      expect(response.headers['content-type']).toBe('image/jpeg');
    }, 10000);

    it('должен поддерживать Range запросы для streaming', async () => {
      const filename = 'large-video.mp4';
      const filePath = '/test/uploads/videos/large-video.mp4';
      const fileSize = 10 * 1024 * 1024; // 10MB

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .set('Range', 'bytes=0-1023')
        .expect(206); // Partial Content

      expect(response.headers['content-range']).toBe(`bytes 0-1023/${fileSize}`);
      expect(response.headers['accept-ranges']).toBe('bytes');
      expect(response.headers['content-length']).toBe('1024');
      expect(fs.default.createReadStream).toHaveBeenCalledWith(
        expect.stringContaining(filename),
        { start: 0, end: 1023 }
      );
    });

    it('должен обработать Range запрос с началом и концом', async () => {
      const filename = 'video.mp4';
      const filePath = '/test/uploads/videos/video.mp4';
      const fileSize = 5000;

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .set('Range', 'bytes=1000-1999')
        .expect(206);

      expect(response.headers['content-range']).toBe(`bytes 1000-1999/${fileSize}`);
      expect(fs.default.createReadStream).toHaveBeenCalledWith(
        expect.stringContaining(filename),
        { start: 1000, end: 1999 }
      );
    });

    it('должен обработать Range запрос только с началом', async () => {
      const filename = 'video.mp4';
      const filePath = '/test/uploads/videos/video.mp4';
      const fileSize = 5000;

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .set('Range', 'bytes=2000-')
        .expect(206);

      expect(response.headers['content-range']).toBe(`bytes 2000-4999/${fileSize}`);
      expect(fs.default.createReadStream).toHaveBeenCalledWith(
        expect.stringContaining(filename),
        { start: 2000, end: 4999 }
      );
    });

    it('должен вернуть 404 если файл не существует', async () => {
      const filename = 'non-existing.mp4';
      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(false);

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .expect(404);

      expect(response.body).toHaveProperty('error', 'Video not found');
    });

    it('должен защититься от path traversal атак', async () => {
      const maliciousFilenames = [
        '../etc/passwd',
        '../../secret',
        'file/with/slashes.mp4',
        '..\\windows\\system32',
      ];

      for (const filename of maliciousFilenames) {
        const response = await request(app)
          .get(`/api/videos/${encodeURIComponent(filename)}`)
          .expect(400);

        expect(response.body).toHaveProperty('error', 'Invalid filename');
      }
    });

    it('должен обработать различные форматы изображений', async () => {
      const formats = [
        { filename: 'image.png', mime: 'image/png' },
        { filename: 'image.jpg', mime: 'image/jpeg' },
        { filename: 'image.jpeg', mime: 'image/jpeg' },
        { filename: 'image.gif', mime: 'image/gif' },
        { filename: 'image.webp', mime: 'image/webp' },
      ];

      const fs = jest.requireMock('fs');
      for (const format of formats) {
        fs.default.existsSync.mockReturnValue(true);
        fs.default.statSync.mockReturnValue({ size: 1024 });

        const response = await request(app)
          .get(`/api/videos/${format.filename}`)
          .expect(200);

        expect(response.headers['content-type']).toBe(format.mime);
      }
    });

    it('должен обработать различные форматы видео', async () => {
      const formats = [
        { filename: 'video.mp4', mime: 'video/mp4' },
        { filename: 'video.webm', mime: 'video/webm' },
        { filename: 'video.ogg', mime: 'video/ogg' },
        { filename: 'video.mov', mime: 'video/quicktime' },
      ];

      const fs = jest.requireMock('fs');
      for (const format of formats) {
        fs.default.existsSync.mockReturnValue(true);
        fs.default.statSync.mockReturnValue({ size: 1024 });

        const response = await request(app)
          .get(`/api/videos/${format.filename}`)
          .expect(200);

        expect(response.headers['content-type']).toBe(format.mime);
      }
    });

    it('должен вернуть 416 для невалидного Range запроса', async () => {
      const filename = 'video.mp4';
      const fileSize = 1000;

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      // Range запрос где start > end
      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .set('Range', 'bytes=500-200')
        .expect(416);

      expect(response.body).toHaveProperty('error', 'Range Not Satisfiable');
    });

    it('должен обработать Range запрос с start > fileSize', async () => {
      const filename = 'video.mp4';
      const fileSize = 1000;

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: fileSize });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .set('Range', 'bytes=2000-3000')
        .expect(416);

      expect(response.body).toHaveProperty('error', 'Range Not Satisfiable');
    });

    it('должен использовать application/octet-stream для неизвестных расширений', async () => {
      const filename = 'file.unknown';

      const fs = jest.requireMock('fs');
      fs.default.existsSync.mockReturnValue(true);
      fs.default.statSync.mockReturnValue({ size: 1024 });

      const response = await request(app)
        .get(`/api/videos/${filename}`)
        .expect(200);

      expect(response.headers['content-type']).toBe('application/octet-stream');
    });
  });
});

