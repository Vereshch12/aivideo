/**
 * Специальный rate limiter для операций с поинтсами
 * Более строгие лимиты для предотвращения злоупотреблений
 */
import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth';

// Map для хранения запросов по userId (более надежно чем по IP)
const pointsRequestCounts = new Map<string, number[]>();

/**
 * Rate limiter для операций с поинтсами на основе userId
 * Ограничивает количество операций с поинтсами на пользователя
 */
export const pointsOperationRateLimiter = (
	maxRequests = 20, // Максимум 20 операций
	windowMs = 60000 // В минуту
) => {
	return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
		// Если пользователь не авторизован, пропускаем (будет обработано authenticateToken)
		if (!req.user?.userId) {
			return next();
		}

		const userId = req.user.userId;
		const now = Date.now();
		const windowStart = now - windowMs;

		if (!pointsRequestCounts.has(userId)) {
			pointsRequestCounts.set(userId, []);
		}

		const requests = pointsRequestCounts.get(userId)!;

		// Удаляем старые запросы
		const recentRequests = requests.filter(
			(time: number) => time > windowStart
		);
		pointsRequestCounts.set(userId, recentRequests);

		if (recentRequests.length >= maxRequests) {
			return res.status(429).json({
				success: false,
				error: 'Too many points operations. Please wait before trying again.',
				retryAfter: Math.ceil((recentRequests[0] + windowMs - now) / 1000),
			});
		}

		recentRequests.push(now);
		pointsRequestCounts.set(userId, recentRequests);
		next();
	};
};

/**
 * Очистка старых записей (каждые 5 минут)
 */
setInterval(() => {
	const now = Date.now();
	const maxAge = 300000; // 5 минут

	for (const [userId, requests] of pointsRequestCounts.entries()) {
		const recentRequests = requests.filter(
			(time: number) => time > now - maxAge
		);
		if (recentRequests.length === 0) {
			pointsRequestCounts.delete(userId);
		} else {
			pointsRequestCounts.set(userId, recentRequests);
		}
	}
}, 300000);
