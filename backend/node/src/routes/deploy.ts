/**
 * API endpoints для деплоя (внутренние, защищенные)
 * Используются GitHub Actions для получения списка серверов
 */
import express from 'express';
import GpuServer from '../models/GpuServer';
import { logger } from '../shared/logger/logger';
import { appConfig } from '../shared/config/app.config';

const router = express.Router();

// Простая защита через секретный токен (из переменных окружения)
const DEPLOY_TOKEN = process.env.DEPLOY_TOKEN || '';

// Middleware для проверки токена деплоя
const checkDeployToken = (req: express.Request, res: express.Response, next: express.NextFunction) => {
	const token = req.headers['x-deploy-token'] || req.query.token;
	
	if (!DEPLOY_TOKEN) {
		logger.warn('DEPLOY_TOKEN not set, deploy endpoints are unprotected');
		return next();
	}
	
	if (token !== DEPLOY_TOKEN) {
		logger.warn('Invalid deploy token attempt', {
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});
		return res.status(401).json({ error: 'Unauthorized' });
	}
	
	next();
};

/**
 * GET /api/deploy/gpu-servers
 * Получить список активных GPU серверов для деплоя
 * Query params:
 *   - testOnly: если true, возвращает только тестовые серверы
 */
router.get('/gpu-servers', checkDeployToken, async (req, res) => {
	try {
		const testOnly = req.query.testOnly === 'true';
		
		// В продакшене ВСЕГДА исключаем тестовые серверы, даже если запрошены
		if (appConfig.isProduction && testOnly) {
			logger.warn('Attempt to get test servers in production mode - ignoring testOnly parameter', {
				ip: req.ip,
			});
		}
		
		const query: any = { isActive: true };
		// В продакшене всегда исключаем тестовые серверы
		if (appConfig.isProduction) {
			query.isTest = { $ne: true }; // В продакшене только пользовательские серверы
		} else {
			// В разработке можно переключать
			if (testOnly) {
				query.isTest = true;
			} else {
				query.isTest = { $ne: true }; // По умолчанию исключаем тестовые
			}
		}
		
		const servers = await GpuServer.find(query)
			.sort({ priority: 1, createdAt: 1 }) // Сортируем по приоритету
			.select('host port username password sudoPassword name priority isTest')
			.lean();
		
		// Не возвращаем пароли в открытом виде (в будущем нужно шифрование)
		// Пока возвращаем, так как это внутренний endpoint
		res.json({
			success: true,
			count: servers.length,
			servers: servers.map(s => ({
				host: s.host,
				port: s.port,
				username: s.username,
				password: s.password,
				sudoPassword: s.sudoPassword || s.password, // Fallback на password если не указан
				name: s.name,
				priority: s.priority,
				isTest: s.isTest,
			})),
		});
	} catch (error) {
		logger.error('Error getting GPU servers', error as Error);
		res.status(500).json({
			success: false,
			error: 'Internal server error',
		});
	}
});

export default router;

