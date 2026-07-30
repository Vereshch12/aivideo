/**
 * API endpoints для работы с GPU серверами пользователей
 */
import express from 'express';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import {
	checkServer,
	calculateServerCapacity,
	addUserGpuServer,
	getUserGpuServers,
	getUserGpuServer,
	deployToServer,
	toggleServerStatus,
	toggleServerPause,
	updateServerModels,
	deactivateAndCleanupServer,
} from '../services/gpuServerService';
import { logger } from '../shared/logger/logger';

const router = express.Router();

/**
 * POST /api/gpu-servers/check
 * Проверка сервера и получение его характеристик
 */
router.post(
	'/check',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const { host, port, username, password, sudoPassword } = req.body;

		if (!host || !port || !username || !password) {
			return res.status(400).json({
				success: false,
				error: 'Missing required fields: host, port, username, password',
			});
		}

		const checkResult = await checkServer(host, port, username, password, sudoPassword);
		
		if (!checkResult.success) {
			return res.status(400).json({
				success: false,
				error: checkResult.error || 'Server check failed',
			});
		}

		const capacity = calculateServerCapacity(checkResult.specs);

		successResponse(res, {
			check: checkResult,
			capacity,
		});
	})
);

/**
 * POST /api/gpu-servers
 * Добавление GPU сервера пользователя
 */
router.post(
	'/',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const { name, host, port, username, password, sudoPassword, selectedModels } = req.body;

		if (!name || !host || !port || !username || !password) {
			return res.status(400).json({
				success: false,
				error: 'Missing required fields: name, host, port, username, password',
			});
		}

		// Валидация и преобразование типов
		const portNumber = typeof port === 'string' ? parseInt(port, 10) : Number(port);
		if (isNaN(portNumber) || portNumber < 1 || portNumber > 65535) {
			return res.status(400).json({
				success: false,
				error: 'Invalid port: must be a number between 1 and 65535',
			});
		}

		// Валидация selectedModels
		let validatedModels: string[] = [];
		if (selectedModels !== undefined && selectedModels !== null) {
			if (Array.isArray(selectedModels)) {
				validatedModels = selectedModels.filter(m => 
					typeof m === 'string' && ['local', 'image', 'text'].includes(m)
				);
			} else {
				return res.status(400).json({
					success: false,
					error: 'selectedModels must be an array',
				});
			}
		}

		try {
			const server = await addUserGpuServer(userId, {
				name: String(name).trim(),
				host: String(host).trim(),
				port: portNumber,
				username: String(username).trim(),
				password: String(password),
				sudoPassword: sudoPassword ? String(sudoPassword) : undefined,
				selectedModels: validatedModels,
			});

			// Не возвращаем пароли в ответе
			// Преобразуем в plain object если это Mongoose document
			const serverObj = typeof (server as any).toObject === 'function' 
				? (server as any).toObject() 
				: JSON.parse(JSON.stringify(server));
			const safeServer = {
				...serverObj,
				password: undefined,
				sudoPassword: undefined,
			};

			successResponse(res, { server: safeServer });
		} catch (error: any) {
			logger.error('Error adding GPU server', error as Error, {
				userId,
				host,
				port: portNumber,
				errorMessage: error.message,
				errorStack: error.stack,
			});
			// Пробрасываем ошибку для обработки в errorHandler
			throw error;
		}
	})
);

/**
 * GET /api/gpu-servers
 * Получение списка GPU серверов пользователя
 */
router.get(
	'/',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const servers = await getUserGpuServers(userId);
		
		// Не возвращаем пароли в ответе
		const safeServers = servers.map(s => ({
			...s,
			password: undefined,
			sudoPassword: undefined,
		}));

		successResponse(res, { servers: safeServers });
	})
);

/**
 * GET /api/gpu-servers/:id
 * Получение информации о конкретном GPU сервере
 */
router.get(
	'/:id',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const serverId = String(req.params.id);

		const server = await getUserGpuServer(serverId, userId);
		
		if (!server) {
			return res.status(404).json({
				success: false,
				error: 'Server not found',
			});
		}

		// Не возвращаем пароли в ответе
		const safeServer = {
			...server,
			password: undefined,
			sudoPassword: undefined,
		};

		successResponse(res, { server: safeServer });
	})
);

/**
 * POST /api/gpu-servers/:id/deploy
 * Запуск деплоя на сервер
 */
router.post(
	'/:id/deploy',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const serverId = String(req.params.id);

		const result = await deployToServer(serverId, userId);
		
		if (!result.success) {
			return res.status(400).json({
				success: false,
				error: result.error || 'Deployment failed',
			});
		}

		successResponse(res, { 
			message: 'Deployment started',
			status: 'pending',
		});
	})
);

/**
 * PATCH /api/gpu-servers/:id/toggle
 * Активация/деактивация сервера
 */
router.patch(
	'/:id/toggle',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const serverId = String(req.params.id);
		const { isActive } = req.body;

		if (typeof isActive !== 'boolean') {
			return res.status(400).json({
				success: false,
				error: 'isActive must be a boolean',
			});
		}

		await toggleServerStatus(serverId, userId, isActive);

		successResponse(res, { 
			message: `Server ${isActive ? 'activated' : 'deactivated'}`,
			isActive,
		});
	})
);

/**
 * PATCH /api/gpu-servers/:id/pause
 * Постановка сервера на паузу / снятие с паузы
 */
router.patch(
	'/:id/pause',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const serverId = String(req.params.id);
		const { isPaused } = req.body;

		if (typeof isPaused !== 'boolean') {
			return res.status(400).json({
				success: false,
				error: 'isPaused must be a boolean',
			});
		}

		await toggleServerPause(serverId, userId, isPaused);

		successResponse(res, { 
			message: `Server ${isPaused ? 'paused' : 'resumed'}`,
			isPaused,
		});
	})
);

/**
 * PATCH /api/gpu-servers/:id/models
 * Обновление включенных моделей на сервере
 */
router.patch(
	'/:id/models',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const serverId = String(req.params.id);
		const { enabledModels } = req.body;

		logger.info('PATCH /api/gpu-servers/:id/models request', {
			serverId,
			userId,
			enabledModels,
			enabledModelsType: typeof enabledModels,
			isArray: Array.isArray(enabledModels),
		});

		if (!Array.isArray(enabledModels)) {
			logger.warn('Invalid enabledModels format', {
				serverId,
				userId,
				enabledModels,
				type: typeof enabledModels,
			});
			return res.status(400).json({
				success: false,
				error: 'enabledModels must be an array',
			});
		}

		await updateServerModels(serverId, userId, enabledModels);

		logger.info('✅ Server models updated via API', { serverId, userId, enabledModels });

		successResponse(res, { 
			message: 'Server models updated',
			enabledModels,
		});
	})
);

/**
 * DELETE /api/gpu-servers/:id
 * Деактивация и очистка сервера (удаление из БД + очистка на сервере)
 */
router.delete(
	'/:id',
	authenticateToken,
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		const userId = requireAuth(req);
		const serverId = String(req.params.id);

		const result = await deactivateAndCleanupServer(serverId, userId);
		
		if (!result.success) {
			return res.status(400).json({
				success: false,
				error: result.error || 'Failed to deactivate server',
			});
		}

		successResponse(res, { 
			message: 'Server deactivated and cleaned up',
		});
	})
);

export default router;

