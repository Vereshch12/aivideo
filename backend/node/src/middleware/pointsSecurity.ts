/**
 * Дополнительная защита для критических операций с поинтсами
 * Защита от использования украденного токена
 */
import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth';
import User from '../models/User';
import { logger } from '../shared/logger/logger';
import crypto from 'crypto';

// Map для хранения последних IP и user-agent для каждого пользователя
const userDeviceFingerprints = new Map<string, {
	ip: string;
	userAgent: string;
	lastSeen: Date;
}>();

// Map для хранения подозрительных попыток
const suspiciousAttempts = new Map<string, number>();

/**
 * Создание device fingerprint из IP и user-agent
 */
const createDeviceFingerprint = (ip: string, userAgent: string): string => {
	const combined = `${ip}:${userAgent}`;
	return crypto.createHash('sha256').update(combined).digest('hex').substring(0, 16);
};

/**
 * Проверка подозрительной активности
 */
const checkSuspiciousActivity = async (
	userId: string,
	ip: string,
	userAgent: string
): Promise<{ isSuspicious: boolean; reason?: string }> => {
	const fingerprint = createDeviceFingerprint(ip, userAgent);
	const stored = userDeviceFingerprints.get(userId);

	// Если это первая операция пользователя - сохраняем fingerprint
	if (!stored) {
		userDeviceFingerprints.set(userId, {
			ip,
			userAgent,
			lastSeen: new Date(),
		});
		return { isSuspicious: false };
	}

	// Проверяем, изменился ли IP или user-agent
	const ipChanged = stored.ip !== ip;
	const userAgentChanged = stored.userAgent !== userAgent;

	// Если изменился IP И user-agent - это подозрительно
	if (ipChanged && userAgentChanged) {
		const attemptKey = `${userId}:${fingerprint}`;
		const attempts = suspiciousAttempts.get(attemptKey) || 0;
		suspiciousAttempts.set(attemptKey, attempts + 1);

		// Если много попыток с нового устройства - блокируем
		if (attempts >= 3) {
			logger.error('🚨 BLOCKED: Multiple suspicious attempts detected', {
				userId,
				oldIp: stored.ip,
				newIp: ip,
				oldUserAgent: stored.userAgent,
				newUserAgent: userAgent,
				attempts: attempts + 1,
			});
			return {
				isSuspicious: true,
				reason: 'Suspicious device change detected. Please re-authenticate.',
			};
		}

		// Логируем подозрительную активность
		logger.warn('⚠️ Suspicious activity detected', {
			userId,
			oldIp: stored.ip,
			newIp: ip,
			oldUserAgent: stored.userAgent,
			newUserAgent: userAgent,
			attempts: attempts + 1,
		});

		return {
			isSuspicious: true,
			reason: 'Device change detected. Please confirm your identity.',
		};
	}

	// Обновляем последнюю активность
	stored.lastSeen = new Date();
	userDeviceFingerprints.set(userId, stored);

	return { isSuspicious: false };
};

/**
 * Middleware для дополнительной защиты критических операций с поинтсами
 * Проверяет device fingerprint и подозрительную активность
 */
export const pointsSecurityCheck = async (
	req: AuthenticatedRequest,
	res: Response,
	next: NextFunction
) => {
	try {
		const userId = req.user?.userId;
		if (!userId) {
			return res.status(401).json({
				success: false,
				error: 'Authentication required',
			});
		}

		// Получаем IP адрес (учитываем прокси)
		const ip = req.ip || 
			(req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
			req.socket.remoteAddress ||
			'unknown';

		const userAgent = req.get('user-agent') || 'unknown';

		// Проверяем подозрительную активность
		const suspicious = await checkSuspiciousActivity(userId, ip, userAgent);

		if (suspicious.isSuspicious) {
			// Для критических операций требуем дополнительное подтверждение
			// В будущем здесь можно добавить 2FA или email подтверждение
			logger.warn('🚨 Points operation blocked due to suspicious activity', {
				userId,
				ip,
				userAgent,
				reason: suspicious.reason,
				path: req.path,
			});

			return res.status(403).json({
				success: false,
				error: suspicious.reason || 'Suspicious activity detected',
				requiresReauth: true,
			});
		}

		// Добавляем информацию о безопасности в request для логирования
		(req as any).securityContext = {
			ip,
			userAgent,
			fingerprint: createDeviceFingerprint(ip, userAgent),
		};

		next();
	} catch (error) {
		logger.error('Points security check error', error as Error, {
			userId: req.user?.userId,
			path: req.path,
		});
		// В случае ошибки разрешаем операцию (fail-open для доступности)
		next();
	}
};

/**
 * Очистка старых записей (каждые 30 минут)
 */
setInterval(() => {
	const now = new Date();
	const maxAge = 30 * 60 * 1000; // 30 минут

	for (const [userId, data] of userDeviceFingerprints.entries()) {
		if (now.getTime() - data.lastSeen.getTime() > maxAge) {
			userDeviceFingerprints.delete(userId);
		}
	}

	// Очистка подозрительных попыток старше 1 часа
	const oneHourAgo = now.getTime() - 60 * 60 * 1000;
	for (const [key] of suspiciousAttempts.entries()) {
		// Простая очистка - можно улучшить, добавив timestamp
		if (Math.random() < 0.1) { // Очищаем 10% случайных записей
			suspiciousAttempts.delete(key);
		}
	}
}, 30 * 60 * 1000);

/**
 * Сброс device fingerprint для пользователя (при успешной переавторизации)
 */
export const resetDeviceFingerprint = (userId: string) => {
	userDeviceFingerprints.delete(userId);
	// Удаляем все подозрительные попытки для этого пользователя
	for (const [key] of suspiciousAttempts.entries()) {
		if (key.startsWith(`${userId}:`)) {
			suspiciousAttempts.delete(key);
		}
	}
};
