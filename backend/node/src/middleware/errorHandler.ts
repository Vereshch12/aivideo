/**
 * Middleware для обработки ошибок
 */
import { Request, Response, NextFunction } from 'express'
import { AppError } from '../shared/errors/app.error'
import { logger } from '../shared/logger/logger'
import { HTTP_STATUS, ERROR_CODES } from '../shared/constants'
import { createErrorResponse } from '../shared/dto/api.dto'

export const errorHandler = (
	err: unknown,
	req: Request,
	res: Response,
	_next: NextFunction
) => {
	// Логируем ошибку
	if (err instanceof AppError) {
		logger.warn('Application error', {
			code: err.code,
			statusCode: err.statusCode,
			message: err.message,
			details: err.details,
			path: req.path,
			method: req.method,
		})
	} else {
		logger.error('Unhandled error', err as Error, {
			path: req.path,
			method: req.method,
			body: req.body,
		})
	}

	// Проверяем, что ответ еще не был отправлен
	if (res.headersSent) {
		logger.warn('Response already sent, cannot send error response', {
			path: req.path,
			method: req.method,
		})
		return
	}

	// Формируем ответ
	if (err instanceof AppError) {
		return res.status(err.statusCode).json(
			createErrorResponse(err.message, err.code, err.details)
		)
	}

	// Ошибки валидации и бизнес-логики -> 400
	const errorMessage = (err as Error)?.message || 'Internal Server Error';
	const isValidationOrBadRequest =
		errorMessage.includes('must be') ||
		errorMessage.includes('must be a') ||
		errorMessage.includes('cannot be empty') ||
		errorMessage.includes('required') ||
		errorMessage.includes('Insufficient balance') ||
		errorMessage.includes('already exists');
	if (isValidationOrBadRequest) {
		return res.status(HTTP_STATUS.BAD_REQUEST).json(
			createErrorResponse(errorMessage, ERROR_CODES.VALIDATION_ERROR)
		);
	}

	// Неизвестная ошибка
	const statusCode = (err as any)?.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR

	res.status(statusCode).json(
		createErrorResponse(errorMessage, ERROR_CODES.INTERNAL_ERROR)
	)
}

export const notFoundHandler = (_req: Request, res: Response) => {
	res.status(HTTP_STATUS.NOT_FOUND).json(
		createErrorResponse('Endpoint not found', ERROR_CODES.NOT_FOUND)
	)
}
