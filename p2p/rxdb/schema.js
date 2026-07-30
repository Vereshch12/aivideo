/**
 * RxDB схемы для синхронизации видео метаданных
 */

export const videoSchema = {
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: {
      type: 'string',
      maxLength: 100
    },
    videoHash: {
      type: 'string',
      maxLength: 64
    },
    prompt: {
      type: 'string'
    },
    description: {
      type: 'string'
    },
    durationSeconds: {
      type: 'number'
    },
    fileSizeBytes: {
      type: 'number'
    },
    width: {
      type: 'number'
    },
    height: {
      type: 'number'
    },
    fps: {
      type: 'number'
    },
    createdByUserId: {
      type: 'string'
    },
    generatedAt: {
      type: 'number'
    },
    createdAt: {
      type: 'number'
    },
    updatedAt: {
      type: 'number'
    },
    tags: {
      type: 'array',
      items: {
        type: 'string'
      }
    }
  },
  required: ['id', 'videoHash', 'prompt']
};

