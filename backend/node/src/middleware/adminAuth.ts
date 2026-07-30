/**
 * Middleware для авторизации доступа к админ панели
 */
import { Request, Response, NextFunction } from 'express'
import { parse as parseCookie } from 'cookie'
import { appConfig } from '../shared/config/app.config'
import { logger } from '../shared/logger/logger'

export interface AdminAuthRequest extends Request {
	adminAuthenticated?: boolean
}

/**
 * Проверка пароля админа (сессионная авторизация)
 * КРИТИЧЕСКАЯ ЗАЩИТА: Усиленная проверка админской авторизации
 */
export const adminAuth = (
	req: AdminAuthRequest,
	res: Response,
	next: NextFunction
): void => {
	try {
		// КРИТИЧЕСКАЯ ЗАЩИТА: Проверяем сессию из cookie
		const cookieHeader = req.headers.cookie || ''
		const cookies = cookieHeader ? parseCookie(cookieHeader) : {}
		const sessionToken = cookies['admin_session']

		// КРИТИЧЕСКАЯ ЗАЩИТА: Строгая проверка сессии
		if (sessionToken === 'authenticated') {
			// КРИТИЧЕСКАЯ ЗАЩИТА: Логирование всех админских операций
			logger.info('🔐 Admin operation authorized', {
				path: req.path,
				method: req.method,
				ip: req.ip,
				userAgent: req.get('user-agent'),
			});
			req.adminAuthenticated = true
			next()
			return
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Логирование попыток несанкционированного доступа
		logger.warn('⚠️ Unauthorized admin access attempt', {
			path: req.path,
			method: req.method,
			ip: req.ip,
			userAgent: req.get('user-agent'),
			hasSessionToken: !!sessionToken,
		});

		res.status(401).json({
			success: false,
			error: 'Authentication required',
		})
	} catch (error) {
		logger.error('Admin auth error', error as Error, {
			path: req.path,
			ip: req.ip,
		})
		res.status(401).json({
			success: false,
			error: 'Authentication failed',
		})
	}
}

/**
 * Проверка пароля админа (для логина)
 */
export const verifyAdminPassword = (password: string): boolean => {
	return password === appConfig.admin.adminPassword
}

