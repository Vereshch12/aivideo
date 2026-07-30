/**
 * Middleware для аутентификации (JWT)
 */
import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../auth/authService';
import { JwtPayload } from '../types/common';
import { parse as parseCookie } from 'cookie';
import User from '../models/User';

export interface AuthenticatedRequest extends Request {
	user?: JwtPayload;
}

export const authenticateToken = async (
	req: AuthenticatedRequest,
	res: Response,
	next: NextFunction
) => {
	try {
		const cookieHeader = req.headers.cookie || '';
		const cookies = cookieHeader ? parseCookie(cookieHeader) : {};
		const tokenFromCookie = cookies['access_token'];

		const authHeader = req.headers['authorization'] as string | undefined;
		const tokenFromHeader =
			authHeader && authHeader.startsWith('Bearer ')
				? authHeader.split(' ')[1]
				: undefined;

		const token = tokenFromCookie || tokenFromHeader;

		if (!token) {
			console.log('❌ No token found. Cookies:', Object.keys(cookies), 'Auth header:', !!authHeader);
			return res.status(401).json({ error: 'Access token required' });
		}

		let payload;
		try {
			payload = verifyToken(token);
			if (!payload || !payload.userId) {
				return res
					.status(401)  // Используем 401 вместо 403 для expired token, чтобы фронтенд мог обновить токен
					.json({ success: false, error: 'Invalid or expired token' });
			}
		} catch (error) {
			// Если токен истек или невалиден, возвращаем 401 для автоматического обновления
			return res
				.status(401)
				.json({ success: false, error: 'Invalid or expired token' });
		}

		// Проверяем, не забанен ли пользователь
		try {
			const user = await User.findById(payload.userId).select('bannedUntil banReason').lean();
			if (user) {
				const bannedUntil = (user as any).bannedUntil;
				const now = new Date();
				let isBanned = false;
				let isPermanent = false;
				
				// Проверяем поле bannedUntil
				// Если поле undefined или null - пользователь не забанен
				// Если поле Date - проверяем, не истек ли бан
				// Постоянный бан определяется как дата в далеком будущем (2099)
				if (bannedUntil !== undefined && bannedUntil !== null) {
					try {
						const banDate = new Date(bannedUntil);
						if (!isNaN(banDate.getTime())) {
							isBanned = banDate > now;
							// Постоянный бан определяется как дата в далеком будущем (2099)
							isPermanent = banDate.getFullYear() >= 2099;
						}
					} catch (e) {
						// Если не удалось создать Date, считаем что бан истек
						isBanned = false;
					}
				}
				// Если bannedUntil === undefined или null, пользователь не забанен
				
				if (isBanned) {
					return res.status(403).json({
						success: false,
						error: 'Account banned',
						banned: true,
						bannedUntil: bannedUntil,
						isPermanent,
						banReason: (user as any).banReason || 'No reason provided',
					});
				}
			}
		} catch (error) {
			// Если ошибка при проверке бана, продолжаем (не блокируем пользователя)
			console.error('Error checking user ban status:', error);
		}

		req.user = payload
		next();
	} catch (error) {
		// Используем 401 для expired/invalid token, чтобы фронтенд мог обновить токен
		return res.status(401).json({ success: false, error: (error as Error).message || 'Invalid or expired token' });
	}
};

/**
 * Опциональный middleware для аутентификации
 * Не требует токен, но добавляет user в req если токен валиден
 * Позволяет делать роуты доступными как для авторизованных, так и для неавторизованных пользователей
 */
export const optionalAuthenticateToken = async (
	req: AuthenticatedRequest,
	res: Response,
	next: NextFunction
) => {
	try {
		const cookieHeader = req.headers.cookie || '';
		const cookies = cookieHeader ? parseCookie(cookieHeader) : {};
		const tokenFromCookie = cookies['access_token'];

		const authHeader = req.headers['authorization'] as string | undefined;
		const tokenFromHeader =
			authHeader && authHeader.startsWith('Bearer ')
				? authHeader.split(' ')[1]
				: undefined;

		const token = tokenFromCookie || tokenFromHeader;

		// Если токена нет - просто продолжаем без user
		if (!token) {
			req.user = undefined;
			return next();
		}

		// Если токен есть - пытаемся его верифицировать
		try {
			const payload = verifyToken(token);
			if (payload && payload.userId) {
				// Проверяем, не забанен ли пользователь (только если токен валиден)
				try {
					const user = await User.findById(payload.userId).select('bannedUntil').lean();
					if (user) {
						const bannedUntil = (user as any).bannedUntil;
						const now = new Date();
						let isBanned = false;
						
						// Проверяем поле bannedUntil
						// Если поле undefined или null - пользователь не забанен
						// Если поле Date - проверяем, не истек ли бан
						// Постоянный бан определяется как дата в далеком будущем (2099)
						if (bannedUntil !== undefined && bannedUntil !== null) {
							try {
								const banDate = new Date(bannedUntil);
								if (!isNaN(banDate.getTime())) {
									isBanned = banDate > now;
								}
							} catch (e) {
								// Если не удалось создать Date, считаем что бан истек
								isBanned = false;
							}
						}
						// Если bannedUntil === undefined или null, пользователь не забанен
						
						if (isBanned) {
							// Если забанен - не устанавливаем user
							req.user = undefined;
						} else {
							req.user = payload;
						}
					} else {
						req.user = payload;
					}
				} catch (error) {
					// Если ошибка при проверке бана, устанавливаем user (не блокируем)
					req.user = payload;
				}
			} else {
				req.user = undefined;
			}
		} catch (error) {
			// Если токен невалиден - просто продолжаем без user
			req.user = undefined;
		}

		next();
	} catch (error) {
		// В случае любой ошибки продолжаем без user
		req.user = undefined;
		next();
	}
};
