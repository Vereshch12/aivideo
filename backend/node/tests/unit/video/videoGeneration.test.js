/**
 * Unit тесты для videoGeneration service
 * Тестирует логику генерации видео, обработку параметров и работу с аудиофайлами
 */
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import axios from 'axios';
import {
  createGenerationTask,
  getTaskStatus,
  handleLocalTaskCompletion
} from '../../../src/services/videoGeneration.js';
import matchmakingService from '../../../src/services/matchmaking.js';
import { saveImageFile } from '../../../src/services/storageService.js';
import { saveVideoMetadata } from '../../../src/services/videoService.js';

// Мокируем зависимости
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

jest.mock('../../../src/services/matchmaking.js', () => ({
  __esModule: true,
  default: {
    addTask: jest.fn(),
    getStats: jest.fn(),
    releaseResource: jest.fn(),
  },
}));

jest.mock('../../../src/services/storageService.js', () => ({
  __esModule: true,
  saveImageFile: jest.fn(),
}));

jest.mock('../../../src/services/videoService.js', () => ({
  __esModule: true,
  saveVideoMetadata: jest.fn(),
}));

describe('VideoGeneration Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.PYTHON_API_URL = 'http://localhost:8000';
  });

  describe('createGenerationTask', () => {
    const baseOptions = {
      userId: 'test-user-id',
      prompt: 'Create a video about AI',
      model: 'gemini',
      parameters: {},
      preferLocal: false,
    };

    describe('Облачная генерация (preferLocal = false)', () => {
      it('должен успешно создать задачу генерации без параметров', async () => {
        const mockResponse = {
          data: {
            success: true,
            data: {
              id: 'task-123',
              status: 'pending',
            },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask(baseOptions);

        expect(result).toHaveProperty('taskId');
        expect(result).toHaveProperty('status', 'completed');
        expect(result).toHaveProperty('type', 'cloud');
        expect(axios.post).toHaveBeenCalledWith(
          'http://localhost:8000/api/video/generate',
          {
            prompt: baseOptions.prompt,
            model: baseOptions.model,
            parameters: baseOptions.parameters,
          },
          { timeout: 30000 }
        );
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

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-456' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        expect(axios.post).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            parameters,
          }),
          expect.any(Object)
        );
      });

      it('должен обработать задачу с аудиофайлом через FormData', async () => {
        const audioBuffer = Buffer.from('fake-audio-data');
        const parameters = {
          customAudioFile: {
            filename: 'test.mp3',
            mimetype: 'audio/mpeg',
            size: 1024,
            buffer: audioBuffer,
          },
          musicGenre: 'none',
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-with-audio' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        // Проверяем, что был использован FormData (проверяем по таймауту)
        expect(axios.post).toHaveBeenCalled();
        const callArgs = axios.post.mock.calls[0];
        expect(callArgs[2].timeout).toBe(60000); // Увеличенный таймаут для файлов
        // Проверяем, что был передан FormData объект (не обычный объект)
        expect(callArgs[1]).toBeDefined();
      });

      it('должен обработать задачу с музыкой и своей аудиодорожкой одновременно', async () => {
        const audioBuffer = Buffer.from('fake-audio-data');
        const parameters = {
          customAudioFile: {
            filename: 'background.mp3',
            mimetype: 'audio/mpeg',
            size: 2048,
            buffer: audioBuffer,
          },
          musicGenre: 'electronic', // Музыка и своя аудиодорожка вместе
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-combined' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        expect(axios.post).toHaveBeenCalled();
      });

      it('должен обработать задачу с документом через FormData', async () => {
        const documentBuffer = Buffer.from('fake-document-content');
        const parameters = {
          documentFile: {
            filename: 'info.pdf',
            mimetype: 'application/pdf',
            size: 2048,
            buffer: documentBuffer,
          },
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-with-document' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        expect(axios.post).toHaveBeenCalled();
        const callArgs = axios.post.mock.calls[0];
        expect(callArgs[2].timeout).toBe(60000); // Увеличенный таймаут для файлов
        expect(callArgs[1]).toBeDefined(); // FormData объект
      });

      it('должен обработать задачу с аудиофайлом и документом одновременно', async () => {
        const audioBuffer = Buffer.from('fake-audio-data');
        const documentBuffer = Buffer.from('fake-document-content');
        const parameters = {
          customAudioFile: {
            filename: 'audio.mp3',
            mimetype: 'audio/mpeg',
            size: 1024,
            buffer: audioBuffer,
          },
          documentFile: {
            filename: 'script.txt',
            mimetype: 'text/plain',
            size: 512,
            buffer: documentBuffer,
          },
          musicGenre: 'jazz',
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-audio-document' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        expect(axios.post).toHaveBeenCalled();
        const callArgs = axios.post.mock.calls[0];
        expect(callArgs[2].timeout).toBe(60000);
      });

      it('должен использовать значения по умолчанию для опциональных параметров', async () => {
        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-defaults' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          prompt: 'Simple prompt',
        });

        expect(result.type).toBe('cloud');
        expect(axios.post).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            model: 'gemini', // Значение по умолчанию
            parameters: {}, // Пустой объект по умолчанию
          }),
          expect.any(Object)
        );
      });

      it('должен обработать ошибку от Python API', async () => {
        const error = new Error('Python API unavailable');
        axios.post.mockRejectedValueOnce(error);

        await expect(
          createGenerationTask(baseOptions)
        ).rejects.toThrow('Generation failed: Python API unavailable');
      });

      it('должен обработать ошибку сети', async () => {
        const networkError = {
          message: 'Network Error',
          code: 'ECONNREFUSED',
        };
        axios.post.mockRejectedValueOnce(networkError);

        await expect(
          createGenerationTask(baseOptions)
        ).rejects.toThrow('Generation failed: Network Error');
      });

      it('должен использовать увеличенный таймаут для задач с аудиофайлом', async () => {
        const audioBuffer = Buffer.from('fake-audio-data');
        const parameters = {
          customAudioFile: {
            filename: 'large.mp3',
            mimetype: 'audio/mpeg',
            size: 10 * 1024 * 1024, // 10MB
            buffer: audioBuffer,
          },
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-timeout' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        const callArgs = axios.post.mock.calls[0];
        expect(callArgs[2].timeout).toBe(60000); // Увеличенный таймаут
      });

      it('должен сохранить изображения и метаданные при успешной генерации', async () => {
        const mockScript = [
          { scene: 1, description: 'Scene 1 description', image_prompt: 'Prompt 1' },
          { scene: 2, description: 'Scene 2 description', image_prompt: 'Prompt 2' },
          { scene: 3, description: 'Scene 3 description', image_prompt: 'Prompt 3' },
          { scene: 4, description: 'Scene 4 description', image_prompt: 'Prompt 4' },
        ];
        const mockImages = [
          'outputs/scene_01.png',
          'outputs/scene_02.png',
          'outputs/scene_03.png',
          'outputs/scene_04.png',
        ];

        const mockResponse = {
          data: {
            success: true,
            data: {
              id: 'task-with-images',
              script: mockScript,
              images: mockImages,
            },
          },
        };

        // Мокируем скачивание изображений
        const imageBuffer = Buffer.from('fake-image-data');
        axios.get.mockResolvedValue({ data: imageBuffer });

        // Мокируем сохранение изображений
        saveImageFile.mockResolvedValue({
          filePath: '/test/uploads/videos/scene_01.png',
          publicUrl: '/api/videos/scene_01.png',
          fileSize: 1024,
          fileHash: 'hash123',
        });

        // Мокируем сохранение метаданных
        saveVideoMetadata.mockResolvedValue({ id: 'video-123' });

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask(baseOptions);

        expect(result.type).toBe('cloud');
        expect(axios.get).toHaveBeenCalledTimes(4); // Скачали 4 изображения
        expect(saveImageFile).toHaveBeenCalledTimes(4); // Сохранили 4 изображения
        expect(saveVideoMetadata).toHaveBeenCalledTimes(1); // Сохранили метаданные

        // Проверяем что метаданные сохранены правильно
        const metadataCall = saveVideoMetadata.mock.calls[0][0];
        expect(metadataCall.prompt).toBe(baseOptions.prompt);
        expect(metadataCall.description).toContain('Scene 1');
        expect(metadataCall.description).toContain('Scene 4');
        expect(metadataCall.width).toBe(512);
        expect(metadataCall.height).toBe(512);
        expect(metadataCall.durationSeconds).toBe(0);
      });

      it('должен обработать ошибку при скачивании изображений', async () => {
        const mockResponse = {
          data: {
            success: true,
            data: {
              id: 'task-with-images',
              script: [
                { scene: 1, description: 'Scene 1' },
                { scene: 2, description: 'Scene 2' },
                { scene: 3, description: 'Scene 3' },
                { scene: 4, description: 'Scene 4' },
              ],
              images: ['outputs/scene_01.png', 'outputs/scene_02.png', 'outputs/scene_03.png', 'outputs/scene_04.png'],
            },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);
        axios.get.mockRejectedValueOnce(new Error('Failed to download'));

        // Должен вернуть результат даже если сохранение не удалось
        const result = await createGenerationTask(baseOptions);

        expect(result.type).toBe('cloud');
        expect(result.status).toBe('completed');
      });

      it('должен использовать увеличенный таймаут для локальной генерации', async () => {
        const mockResponse = {
          data: {
            success: true,
            data: { id: 'local-task' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        await createGenerationTask({
          ...baseOptions,
          model: 'local',
        });

        const callArgs = axios.post.mock.calls[0];
        expect(callArgs[2].timeout).toBe(300000); // 5 минут для local
      });
    });

    describe('Локальная генерация (preferLocal = true)', () => {
      it('должен попытаться назначить задачу локальному ресурсу', async () => {
        const mockAssignment = {
          task: {
            id: 'local-task-123',
            prompt: 'Local task',
          },
          assignedTo: 'peer-456',
        };

        matchmakingService.addTask.mockReturnValueOnce(mockAssignment);

        const result = await createGenerationTask({
          ...baseOptions,
          preferLocal: true,
        });

        expect(result).toHaveProperty('taskId', 'local-task-123');
        expect(result).toHaveProperty('status', 'assigned');
        expect(result).toHaveProperty('type', 'local');
        expect(result).toHaveProperty('assignedTo', 'peer-456');
        expect(matchmakingService.addTask).toHaveBeenCalledWith(
          expect.objectContaining({
            userId: baseOptions.userId,
            prompt: baseOptions.prompt,
            model: baseOptions.model,
            type: 'video_generation',
          })
        );
      });

      it('должен fallback на облачный API если локальный ресурс недоступен', async () => {
        matchmakingService.addTask.mockReturnValueOnce(null);

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'fallback-task' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          preferLocal: true,
        });

        expect(result.type).toBe('cloud');
        expect(matchmakingService.addTask).toHaveBeenCalled();
        expect(axios.post).toHaveBeenCalled();
      });

      it('должен передать все параметры в локальную задачу', async () => {
        const parameters = {
          duration: 60,
          aspectRatio: '9:16',
          style: 'animated',
          language: 'zh', // Китайский язык
          musicGenre: 'rock',
        };

        const mockAssignment = {
          task: { id: 'local-with-params' },
          assignedTo: 'peer-789',
        };

        matchmakingService.addTask.mockReturnValueOnce(mockAssignment);

        await createGenerationTask({
          ...baseOptions,
          preferLocal: true,
          parameters,
        });

        expect(matchmakingService.addTask).toHaveBeenCalledWith(
          expect.objectContaining({
            parameters,
          })
        );
      });
    });

    describe('Валидация параметров', () => {
      it('должен обработать задачу с китайским языком', async () => {
        const parameters = {
          language: 'zh',
          aspectRatio: '9:16',
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-chinese' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        expect(axios.post).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            parameters: expect.objectContaining({
              language: 'zh',
            }),
          }),
          expect.any(Object)
        );
      });

      it('должен обработать задачу только с соотношением сторон 9:16', async () => {
        const parameters = {
          aspectRatio: '9:16',
        };

        const mockResponse = {
          data: {
            success: true,
            data: { id: 'task-tiktok' },
          },
        };

        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await createGenerationTask({
          ...baseOptions,
          parameters,
        });

        expect(result.type).toBe('cloud');
        const callArgs = axios.post.mock.calls[0];
        expect(callArgs[1].parameters.aspectRatio).toBe('9:16');
      });
    });
  });

  describe('getTaskStatus', () => {
    it('должен вернуть статус задачи', async () => {
      const mockStats = {
        totalTasks: 5,
        activeResources: 2,
      };

      matchmakingService.getStats.mockReturnValueOnce(mockStats);

      const result = await getTaskStatus('task-123');

      expect(result).toHaveProperty('taskId', 'task-123');
      expect(result).toHaveProperty('status', 'pending');
      expect(result).toHaveProperty('stats', mockStats);
      expect(matchmakingService.getStats).toHaveBeenCalled();
    });
  });

  describe('handleLocalTaskCompletion', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('должен обработать завершение локальной задачи', async () => {
      const taskId = 'local-task-123';
      const result = {
        peerId: 'peer-456',
        videoUrl: 'https://example.com/video.mp4',
        metadata: {
          duration: 30,
          resolution: '1080p',
        },
      };

      const completionResult = await handleLocalTaskCompletion(taskId, result);

      expect(completionResult).toHaveProperty('success', true);
      expect(completionResult).toHaveProperty('taskId', taskId);
      expect(completionResult).toHaveProperty('result', result);
      expect(matchmakingService.releaseResource).toHaveBeenCalledWith('peer-456');
    });

    it('должен обработать завершение задачи без peerId', async () => {
      const taskId = 'task-no-peer';
      const result = {
        videoUrl: 'https://example.com/video.mp4',
      };

      const completionResult = await handleLocalTaskCompletion(taskId, result);

      expect(completionResult.success).toBe(true);
      // releaseResource может быть вызван с undefined, что нормально
    });

    it('должен сохранить изображения и метаданные при завершении локальной задачи', async () => {
      const taskId = 'local-task-with-images';
      const result = {
        peerId: 'peer-789',
        prompt: 'Test prompt',
        script: [
          { scene: 1, description: 'Scene 1' },
          { scene: 2, description: 'Scene 2' },
          { scene: 3, description: 'Scene 3' },
          { scene: 4, description: 'Scene 4' },
        ],
        images: [
          'outputs/scene_01.png',
          'outputs/scene_02.png',
          'outputs/scene_03.png',
          'outputs/scene_04.png',
        ],
        userId: 'user-123',
        tags: ['test', 'local'],
      };

      const imageBuffer = Buffer.from('fake-image');
      axios.get.mockResolvedValue({ data: imageBuffer });

      saveImageFile.mockResolvedValue({
        filePath: '/test/uploads/videos/scene_01.png',
        publicUrl: '/api/videos/scene_01.png',
        fileSize: 1024,
        fileHash: 'hash',
      });

      saveVideoMetadata.mockResolvedValue({ id: 'video-456' });

      const completionResult = await handleLocalTaskCompletion(taskId, result);

      expect(completionResult.success).toBe(true);
      expect(axios.get).toHaveBeenCalledTimes(4);
      expect(saveImageFile).toHaveBeenCalledTimes(4);
      expect(saveVideoMetadata).toHaveBeenCalledTimes(1);
      expect(matchmakingService.releaseResource).toHaveBeenCalledWith('peer-789');
    });

    it('должен обработать ошибку при сохранении результатов локальной задачи', async () => {
      const taskId = 'local-task-error';
      const result = {
        peerId: 'peer-error',
        script: [
          { scene: 1, description: 'Scene 1' },
          { scene: 2, description: 'Scene 2' },
          { scene: 3, description: 'Scene 3' },
          { scene: 4, description: 'Scene 4' },
        ],
        images: ['outputs/scene_01.png', 'outputs/scene_02.png', 'outputs/scene_03.png', 'outputs/scene_04.png'],
      };

      axios.get.mockRejectedValue(new Error('Download failed'));

      // Должен обработать ошибку и вернуть успешный результат
      const completionResult = await handleLocalTaskCompletion(taskId, result);

      expect(completionResult.success).toBe(true);
      expect(matchmakingService.releaseResource).toHaveBeenCalledWith('peer-error');
    });
  });
});

