/**
 * Хелперы для роутов
 */
import { Request, Response, NextFunction } from 'express'
import { UnauthenticatedError } from '../errors/app.error'
import { AuthenticatedRequest } from '../../middleware/auth'
import { createSuccessResponse } from '../dto/api.dto'
import { HTTP_STATUS } from '../constants'

type AsyncHandler = (
	req: Request,
	res: Response,
	next: NextFunction
) => Promise<any>

/**
 * Обертка для async роутов - автоматически ловит ошибки
 */
export const asyncHandler = (fn: AsyncHandler) =>
	(req: Request, res: Response, next: NextFunction) =>
		Promise.resolve(fn(req, res, next)).catch(next)

/**
 * Проверка аутентификации - выбрасывает ошибку если не авторизован
 */
export const requireAuth = (req: AuthenticatedRequest): string => {
	if (!req.user?.userId) {
		throw new UnauthenticatedError()
	}
	return req.user.userId
}

/**
 * Успешный ответ с данными
 */
export const successResponse = <T>(
	res: Response,
	data: T,
	statusCode: number = HTTP_STATUS.OK,
	meta?: { pagination?: any; [key: string]: unknown }
) => {
	res.status(statusCode).json(createSuccessResponse(data, meta))
}

/**
 * Ответ с ошибкой (лучше использовать AppError в сервисах)
 * @deprecated Используй throw AppError в сервисах вместо этого
 */
export const errorResponse = (
	res: Response,
	message: string,
	statusCode: number = HTTP_STATUS.BAD_REQUEST,
	code?: string
) => {
	res.status(statusCode).json({
		success: false,
		error: message,
		...(code && { code }),
	})
}

