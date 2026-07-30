/**
 * Middleware для авторизации доступа к аналитическому дашборду
 */
import { Request, Response, NextFunction } from 'express'
import { appConfig } from '../shared/config/app.config'
import { logger } from '../shared/logger/logger'

export interface AnalyticsAuthRequest extends Request {
	analyticsAuthenticated?: boolean
}

/**
 * Basic Auth для дашборда аналитики
 */
export const analyticsAuth = (
	req: AnalyticsAuthRequest,
	res: Response,
	next: NextFunction
): void => {
	const authHeader = req.headers.authorization

	if (!authHeader || !authHeader.startsWith('Basic ')) {
		res.setHeader('WWW-Authenticate', 'Basic realm="Analytics Dashboard"')
		res.status(401).json({
			success: false,
			error: 'Authentication required',
		})
		return
	}

	try {
		const base64Credentials = authHeader.split(' ')[1]
		const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8')
		const [username, password] = credentials.split(':')

		if (
			username === appConfig.analytics.dashboardUsername &&
			password === appConfig.analytics.dashboardPassword
		) {
			req.analyticsAuthenticated = true
			next()
		} else {
			res.setHeader('WWW-Authenticate', 'Basic realm="Analytics Dashboard"')
			res.status(401).json({
				success: false,
				error: 'Invalid credentials',
			})
		}
	} catch (error) {
		logger.error('Analytics auth error', error as Error)
		res.status(401).json({
			success: false,
			error: 'Authentication failed',
		})
	}
}

/**
 * Проверка авторизации через сессию (для веб-интерфейса)
 */
export const checkAnalyticsSession = (
	req: AnalyticsAuthRequest,
	res: Response,
	next: NextFunction
): void => {
	// Проверяем сессию из cookie
	const sessionToken = req.cookies?.analytics_session

	if (sessionToken === 'authenticated') {
		req.analyticsAuthenticated = true
		next()
		return
	}

	// Если нет сессии, проверяем Basic Auth
	analyticsAuth(req, res, next)
}

