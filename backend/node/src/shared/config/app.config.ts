/**
 * Централизованная конфигурация приложения
 * Все env переменные здесь, с валидацией и типами
 */

import dotenv from 'dotenv'

dotenv.config()

/**
 * Валидация обязательных переменных окружения
 */
const requireEnv = (key: string): string => {
	const value = process.env[key]
	if (!value) {
		throw new Error(`Missing required environment variable: ${key}`)
	}
	return value
}

/**
 * Конфигурация приложения
 */
export const appConfig = {
	// Server
	env: process.env.NODE_ENV || 'development',
	port: parseInt(process.env.PORT || '3000', 10),
	isDevelopment: process.env.NODE_ENV === 'development',
	isProduction: process.env.NODE_ENV === 'production',
	isTest: process.env.NODE_ENV === 'test',

	// CORS
	cors: {
		allowedOrigins: process.env.CORS_ORIGINS?.split(',') || [
			'http://localhost:8080',
			'http://localhost:3000',
		],
		credentials: true,
	},

	// Database - MongoDB
	mongodb: {
		uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/aivideo',
	},

	// Database - PostgreSQL
	postgres: {
		host: process.env.POSTGRES_HOST || 'localhost',
		port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
		database: process.env.POSTGRES_DB || 'aivideo',
		user: process.env.POSTGRES_USER || 'postgres',
		password: process.env.POSTGRES_PASSWORD || 'postgres',
		maxConnections: parseInt(process.env.POSTGRES_MAX_CONNECTIONS || '20', 10),
	},

	// Database - ClickHouse (Analytics)
	clickhouse: {
		host: process.env.CLICKHOUSE_HOST || 'localhost',
		port: parseInt(process.env.CLICKHOUSE_PORT || '8123', 10),
		database: process.env.CLICKHOUSE_DB || 'aivideo_analytics',
		user: process.env.CLICKHOUSE_USER || 'default',
		password: process.env.CLICKHOUSE_PASSWORD || '',
		enabled: process.env.CLICKHOUSE_ENABLED !== 'false',
	},

	// Redis (для кеша и очередей)
	redis: {
		host: process.env.REDIS_HOST || 'localhost',
		port: parseInt(process.env.REDIS_PORT || '6379', 10),
		password: process.env.REDIS_PASSWORD,
		db: parseInt(process.env.REDIS_DB || '0', 10),
		enabled: process.env.REDIS_ENABLED === 'true',
	},

	// JWT
	jwt: {
		secret: requireEnv('JWT_SECRET'),
		accessTokenExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
		refreshTokenExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
	},

	// Storage
	storage: {
		type: process.env.STORAGE_TYPE || 'local', // local | s3 | gcs
		localPath: process.env.LOCAL_STORAGE_PATH || '/app/uploads/media',
		s3Bucket: process.env.S3_BUCKET,
		s3Region: process.env.S3_REGION,
	},

	// GPU Servers Configuration
	gpuServers: {
		// ГЛАВНЫЙ ФЛАГ: Отключение всей GPU функциональности
		// Если DISABLE_GPU=true, все GPU функции отключены
		disabled: process.env.DISABLE_GPU === 'true' || process.env.DISABLE_GPU === '1',
		
		// Использовать только серверы пользователей (true) или тестовый сервер (false)
		// В ПРОДАКШЕНЕ ВСЕГДА true (только пользовательские серверы)
		// В разработке можно переключать через USE_USER_SERVERS env переменную
		// ВАЖНО: Если GPU отключен, эта опция игнорируется
		useUserServers: (() => {
			// Если GPU отключен, не используем серверы
			if (process.env.DISABLE_GPU === 'true' || process.env.DISABLE_GPU === '1') {
				console.log(`⚠️ GPU Servers: DISABLED (DISABLE_GPU=true) - GPU functionality is turned off`);
				return false;
			}
			
			const isProduction = process.env.NODE_ENV === 'production';
			// В продакшене всегда используем пользовательские серверы
			if (isProduction) {
				console.log(`🔧 GPU Servers Config: PRODUCTION mode - always using user servers (USE_USER_SERVERS=true)`);
				return true;
			}
			// В разработке можно переключать через переменную окружения
			const value = process.env.USE_USER_SERVERS === 'true';
			console.log(`🔧 GPU Servers Config: DEVELOPMENT mode - USE_USER_SERVERS=${process.env.USE_USER_SERVERS || 'undefined'} (parsed: ${value})`);
			return value;
		})(),
	},

	// External APIs
	apis: {
		pythonApiUrl: process.env.PYTHON_API_URL || 'http://localhost:8000',
	},

	// Rate Limiting
	rateLimit: {
		enabled: process.env.RATE_LIMIT_ENABLED !== 'false',
		// Увеличенные лимиты для обычных запросов - 500 запросов в минуту
		maxRequests: parseInt(process.env.RATE_LIMIT_MAX || '500', 10),
		windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
		useRedis: process.env.RATE_LIMIT_USE_REDIS === 'true',
		// Еще более мягкие лимиты для загрузки постов (feed, posts/my, users/:username)
		// Это обычное поведение пользователя при прокрутке и переключении вкладок
		postsReadMaxRequests: parseInt(process.env.RATE_LIMIT_POSTS_READ_MAX || '1000', 10),
		postsReadWindowMs: parseInt(process.env.RATE_LIMIT_POSTS_READ_WINDOW_MS || '60000', 10),
	},

	// Logging
	logging: {
		level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
		format: process.env.LOG_FORMAT || 'json', // json | text
		enableFileLogging: process.env.LOG_FILE_ENABLED === 'true',
		logFilePath: process.env.LOG_FILE_PATH || './logs/app.log',
	},

	// Analytics Dashboard
	analytics: {
		dashboardUsername: process.env.ANALYTICS_DASHBOARD_USERNAME || 'admin',
		dashboardPassword: process.env.ANALYTICS_DASHBOARD_PASSWORD || 'admin',
	},

	// Admin Panel
	admin: {
		adminUsername: process.env.ADMIN_USERNAME || 'admin',
		adminPassword: process.env.ADMIN_PASSWORD || 'admin',
	},
} as const

/**
 * Тип конфигурации для использования в коде
 */
export type AppConfig = typeof appConfig

