/**
 * Константы приложения
 */

/**
 * HTTP статус коды
 */
export const HTTP_STATUS = {
	OK: 200,
	CREATED: 201,
	NO_CONTENT: 204,
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	TOO_MANY_REQUESTS: 429,
	INTERNAL_SERVER_ERROR: 500,
} as const

/**
 * Коды ошибок приложения
 */
export const ERROR_CODES = {
	VALIDATION_ERROR: 'VALIDATION_ERROR',
	UNAUTHENTICATED: 'UNAUTHENTICATED',
	UNAUTHORIZED: 'UNAUTHORIZED',
	NOT_FOUND: 'NOT_FOUND',
	CONFLICT: 'CONFLICT',
	RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
	INTERNAL_ERROR: 'INTERNAL_ERROR',
	DATABASE_ERROR: 'DATABASE_ERROR',
	EXTERNAL_API_ERROR: 'EXTERNAL_API_ERROR',
} as const

/**
 * Лимиты по умолчанию
 */
export const DEFAULT_LIMITS = {
	PAGINATION: {
		MIN: 1,
		MAX: 50,
		DEFAULT: 20,
	},
	FILE_SIZE: {
		MAX_VIDEO_MB: 50,
		MAX_AUDIO_MB: 10,
		MAX_DOCUMENT_MB: 5,
	},
	RATE_LIMIT: {
		REQUESTS: 100,
		WINDOW_MS: 60000, // 1 minute
	},
} as const

/**
 * Типы событий для Event Bus
 */
export const EVENT_TYPES = {
	POST: {
		CREATED: 'post.created',
		VIEWED: 'post.viewed',
		LIKED: 'post.liked',
		UNLIKED: 'post.unliked',
	},
	USER: {
		REGISTERED: 'user.registered',
		UPDATED: 'user.updated',
	},
	COMMENT: {
		CREATED: 'comment.created',
		DELETED: 'comment.deleted',
	},
	POINTS: {
		TRANSFERRED: 'points.transferred',
		ISSUED: 'points.issued',
	},
	SUBSCRIPTION: {
		FOLLOWED: 'subscription.followed',
		UNFOLLOWED: 'subscription.unfollowed',
	},
} as const

/**
 * Типы задач для очередей
 */
export const TASK_TYPES = {
	CONTENT_GENERATION: 'content_generation',
	CONTENT_PROCESSING: 'content_processing',
	NOTIFICATION: 'notification',
	ANALYTICS: 'analytics',
} as const

/**
 * Статусы задач
 */
export const TASK_STATUS = {
	PENDING: 'pending',
	ASSIGNED: 'assigned',
	PROCESSING: 'processing',
	COMPLETED: 'completed',
	FAILED: 'failed',
} as const

