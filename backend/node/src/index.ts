/**
 * Node.js координационный сервер
 * Express API + WebSocket для real-time коммуникации
 * Enterprise-level архитектура для масштабирования
 */
import express, { Request, Response } from 'express';
import { createServer } from 'http';
import { Server as IOServer } from 'socket.io';
import cors from 'cors';
import { appConfig } from './shared/config/app.config';
import { logger } from './shared/logger/logger';
import { connectMongoDB } from './db/mongo'
import { connectPostgreSQL } from './db/postgres'
import { connectClickHouse } from './db/clickhouse'
import router from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { rateLimiter } from './middleware/rateLimiter';
import matchmakingService from './services/matchmaking';

const app = express();
const httpServer = createServer(app);

// Увеличенные таймауты для длительных операций генерации (GPU может занимать 5-15 минут)
// Таймаут для сервера: 20 минут (1200 секунд) чтобы избежать 504 Gateway Timeout
httpServer.timeout = 1200000; // 20 минут в миллисекундах
httpServer.keepAliveTimeout = 1200000; // 20 минут
httpServer.headersTimeout = 1210000; // 20 минут + 10 секунд буфер

const corsOptions = {
	origin: (
		origin: string | undefined,
		callback: (err: Error | null, allow?: boolean) => void
	) => {
		// Разрешаем запросы без origin (например, из curl или Postman)
		if (!origin) {
			return callback(null, true);
		}

		const allowedOrigins = appConfig.cors.allowedOrigins;

		// Разрешаем если origin в списке разрешенных
		if (allowedOrigins.includes(origin)) {
			return callback(null, true);
		}

		// В production разрешаем все origins (для упрощения)
		// Или можно логировать и блокировать
		if (appConfig.isProduction) {
			logger.warn('Allowing origin in production', { origin });
			return callback(null, true);
		}

		// В development блокируем неизвестные origins
		logger.warn('CORS blocked origin', { origin });
		callback(new Error('Not allowed by CORS'));
	},
	credentials: appConfig.cors.credentials,
	methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
	allowedHeaders: [
		'Content-Type',
		'Authorization',
		'X-Requested-With',
		'Accept',
		'Cookie',
		'Set-Cookie',
	],
	exposedHeaders: ['Set-Cookie'],
};

export const io = new IOServer(httpServer, {
	cors: {
		origin: '*',
		methods: ['GET', 'POST'],
	},
});

// Middleware
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());
app.use(rateLimiter(appConfig.rateLimit.maxRequests, appConfig.rateLimit.windowMs));

// Статическая раздача медиа постов
import path from 'path';
import fs from 'fs';
import { getPostMediaStoragePath } from './services/postMediaStorageService';

// Используем ту же функцию что и в postMediaStorageService для единообразия
const postMediaPath = getPostMediaStoragePath();

// Создаем директорию если не существует
if (!fs.existsSync(postMediaPath)) {
	fs.mkdirSync(postMediaPath, { recursive: true });
}

app.use('/api/media-posts', express.static(postMediaPath, {
	etag: true,
	lastModified: true,
	maxAge: '1d',
	setHeaders: (res) => {
		res.set('Cache-Control', 'public, max-age=86400');
	}
}));

// Статическая раздача аватаров
const avatarsPath = path.join(process.cwd(), 'uploads', 'avatars');
if (!fs.existsSync(avatarsPath)) {
	fs.mkdirSync(avatarsPath, { recursive: true });
}

app.use('/api/avatars', express.static(avatarsPath, {
	etag: true,
	lastModified: true,
	maxAge: '1d',
	setHeaders: (res) => {
		res.set('Cache-Control', 'public, max-age=86400');
	}
}));

// Статическая раздача файлов продуктов (логотип, фото)
const productsPath = path.join(process.cwd(), 'uploads', 'products');
if (!fs.existsSync(productsPath)) {
	fs.mkdirSync(productsPath, { recursive: true });
}
app.use('/api/products/files', express.static(productsPath, {
	etag: true,
	lastModified: true,
	maxAge: '1d',
	setHeaders: (res) => {
		res.set('Cache-Control', 'public, max-age=86400');
	}
}));

// Добавляем io в request для использования в роутах (ПЕРЕД роутами!)
app.use((req: any, res, next) => {
	req.io = io;
	next();
});

// Routes
app.use('/api', router);

app.get('/', (_req: Request, res: Response) => {
	res.json({
		message: 'AI Content Platform Backend API',
		version: '0.1.0',
		status: 'running',
		environment: appConfig.env,
	});
});

app.get('/health', (_req: Request, res: Response) => {
	res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Error handlers (must be last)
app.use(notFoundHandler);
app.use(errorHandler);

// WebSocket connection handlers
io.on('connection', socket => {
	logger.info('WebSocket client connected', { socketId: socket.id });

	// P2P Chat handlers - моментальная доставка сообщений
	socket.on('join_chat', async (data: { chatId: string; userId: string }) => {
		try {
			const { chatId, userId } = data;
			// Присоединяемся к комнате чата
			socket.join(`chat:${chatId}`);
			logger.info('User joined chat room', { chatId, userId, socketId: socket.id });
		} catch (error) {
			logger.error('Error joining chat', error as Error, { socketId: socket.id });
		}
	});

	socket.on('leave_chat', (data: { chatId: string }) => {
		try {
			const { chatId } = data;
			socket.leave(`chat:${chatId}`);
			logger.info('User left chat room', { chatId, socketId: socket.id });
		} catch (error) {
			logger.error('Error leaving chat', error as Error, { socketId: socket.id });
		}
	});

	// P2P Deal handlers - подписка на обновления сделок
	socket.on('join_deal', async (data: { dealId: string; userId: string }) => {
		try {
			const { dealId, userId } = data;
			// Присоединяемся к комнате сделки
			socket.join(`deal:${dealId}`);
			logger.info('User joined deal room', { dealId, userId, socketId: socket.id });
		} catch (error) {
			logger.error('Error joining deal', error as Error, { socketId: socket.id });
		}
	});

	socket.on('leave_deal', (data: { dealId: string }) => {
		try {
			const { dealId } = data;
			socket.leave(`deal:${dealId}`);
			logger.info('User left deal room', { dealId, socketId: socket.id });
		} catch (error) {
			logger.error('Error leaving deal', error as Error, { socketId: socket.id });
		}
	});

	// Регистрация ресурсов для matchmaking
	socket.on('register_resource', (data: unknown) => {
		try {
			const payload =
				typeof data === 'object' && data !== null ? (data as any) : {};
			const { gpu = false, cpu = true, capabilities = [] } = payload;
			matchmakingService.registerResource(socket.id, {
				gpu: gpu || false,
				cpu: cpu || true,
				capabilities: capabilities || [],
				socketId: socket.id,
			});

			socket.emit('resource_registered', {
				peerId: socket.id,
				status: 'registered',
			});
		} catch (error) {
			logger.error('Error in register_resource', error as Error, { socketId: socket.id });
			socket.emit('error', { message: (error as Error).message });
		}
	});

	// Запрос задачи генерации
	socket.on('request_task', async () => {
		try {
			const assignment = matchmakingService.processPendingTasks();

			if (assignment && assignment.assignedTo === socket.id) {
				socket.emit('task_assigned', {
					task: assignment.task,
					resource: assignment.resource,
				});
			} else {
				socket.emit('no_task_available');
			}
		} catch (error) {
			logger.error('Error in request_task', error as Error, { socketId: socket.id });
			socket.emit('error', { message: (error as Error).message });
		}
	});

	// Завершение задачи
	socket.on('task_completed', () => {
		try {
			matchmakingService.releaseResource(socket.id);
			socket.emit('task_accepted', { success: true });
		} catch (error) {
			logger.error('Error in task_completed', error as Error, { socketId: socket.id });
			socket.emit('error', { message: (error as Error).message });
		}
	});

	// Статистика matchmaking
	socket.on('get_stats', () => {
		const stats = matchmakingService.getStats();
		socket.emit('stats', stats);
	});

	socket.on('disconnect', () => {
		logger.info('WebSocket client disconnected', { socketId: socket.id });
		matchmakingService.unregisterResource(socket.id);
	});
});

// Initialize database connections
const initializeDB = async () => {
	try {
		await connectMongoDB();
	} catch (error) {
		logger.warn('MongoDB connection failed, continuing without it', {
			error: (error as Error).message,
		});
	}

	try {
		await connectPostgreSQL();
	} catch (error) {
		logger.warn('PostgreSQL connection failed, continuing without it', {
			error: (error as Error).message,
		});
	}

	try {
		await connectClickHouse();
	} catch (error) {
		logger.warn('ClickHouse connection failed, continuing without analytics', {
			error: (error as Error).message,
		});
	}
};

// Start server (даже если БД не подключены)
initializeDB()
	.then(() => {
		httpServer.listen(appConfig.port, () => {
			logger.info('Server started', {
				port: appConfig.port,
				environment: appConfig.env,
				apiUrl: `http://localhost:${appConfig.port}/api`,
				healthUrl: `http://localhost:${appConfig.port}/health`,
			});
		});
	})
	.catch(error => {
		logger.error('Database initialization warning', error as Error);
		// Запускаем сервер даже если БД не подключены (для разработки)
		httpServer.listen(appConfig.port, () => {
			logger.warn('Server started without database connections', {
				port: appConfig.port,
			});
		});
	});
