/**
 * Middleware для обработки ошибок подписок
 */
import { Response, NextFunction } from 'express'
import { SubscriptionError } from '../../services/subscriptionService'

export const handleSubscriptionError = (
	error: unknown,
	res: Response,
	next: NextFunction
) => {
	if (error instanceof SubscriptionError) {
		return res.status(error.statusCode).json({
			success: false,
			error: error.message,
			code: error.code,
		})
	}
	return next(error)
}

