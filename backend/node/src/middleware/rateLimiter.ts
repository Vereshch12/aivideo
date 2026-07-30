/**
 * Rate limiting middleware
 */
import { Request, Response, NextFunction } from 'express';

// Разные Map для разных типов лимитов
const requestCounts = new Map<string, number[]>();
const postsReadRequestCounts = new Map<string, number[]>();

/**
 * Простой rate limiter на основе IP адреса
 */
export const rateLimiter = (maxRequests = 500, windowMs = 60000) => {
	return (req: Request, res: Response, next: NextFunction) => {
		const ip = req.ip || req.connection.remoteAddress || 'unknown';
		const now = Date.now();
		const windowStart = now - windowMs;

		if (!requestCounts.has(ip)) {
			requestCounts.set(ip, []);
		}

		const requests = requestCounts.get(ip)!;

		// Удаляем старые запросы
		const recentRequests = requests.filter(
			(time: number) => time > windowStart
		);
		requestCounts.set(ip, recentRequests);

		if (recentRequests.length >= maxRequests) {
			return res.status(429).json({
				error: 'Too many requests',
				retryAfter: Math.ceil((recentRequests[0] + windowMs - now) / 1000),
			});
		}

		recentRequests.push(now);
		requestCounts.set(ip, recentRequests);
		next();
	};
};

/**
 * Мягкий rate limiter для эндпоинтов чтения постов (feed, posts/my, users/:username)
 * Используется для обычного поведения пользователя при прокрутке и переключении вкладок
 */
export const postsReadRateLimiter = (maxRequests = 1000, windowMs = 60000) => {
	return (req: Request, res: Response, next: NextFunction) => {
		const ip = req.ip || req.connection.remoteAddress || 'unknown';
		const now = Date.now();
		const windowStart = now - windowMs;

		if (!postsReadRequestCounts.has(ip)) {
			postsReadRequestCounts.set(ip, []);
		}

		const requests = postsReadRequestCounts.get(ip)!;

		// Удаляем старые запросы
		const recentRequests = requests.filter(
			(time: number) => time > windowStart
		);
		postsReadRequestCounts.set(ip, recentRequests);

		if (recentRequests.length >= maxRequests) {
			return res.status(429).json({
				error: 'Too many requests',
				retryAfter: Math.ceil((recentRequests[0] + windowMs - now) / 1000),
			});
		}

		recentRequests.push(now);
		postsReadRequestCounts.set(ip, recentRequests);
		next();
	};
};

/**
 * Очистка старых записей
 */
setInterval(() => {
	const now = Date.now();
	const cleanupWindow = 60000; // 1 минута
	
	// Очистка обычных запросов
	for (const [ip, requests] of requestCounts.entries()) {
		const recentRequests = requests.filter(
			(time: number) => now - time < cleanupWindow
		);
		if (recentRequests.length === 0) {
			requestCounts.delete(ip);
		} else {
			requestCounts.set(ip, recentRequests);
		}
	}
	
	// Очистка запросов на чтение постов
	for (const [ip, requests] of postsReadRequestCounts.entries()) {
		const recentRequests = requests.filter(
			(time: number) => now - time < cleanupWindow
		);
		if (recentRequests.length === 0) {
			postsReadRequestCounts.delete(ip);
		} else {
			postsReadRequestCounts.set(ip, recentRequests);
		}
	}
}, 60000); // Каждую минуту
