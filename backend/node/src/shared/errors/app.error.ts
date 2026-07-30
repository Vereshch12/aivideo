/**
 * Базовые классы ошибок для приложения
 */

import { ERROR_CODES, HTTP_STATUS } from '../constants'

export class AppError extends Error {
	constructor(
		public readonly statusCode: number,
		public readonly code: string,
		message: string,
		public readonly details?: Record<string, unknown>
	) {
		super(message)
		this.name = this.constructor.name
		Error.captureStackTrace(this, this.constructor)
	}
}

/**
 * Ошибка валидации (400)
 */
export class ValidationError extends AppError {
	constructor(message: string, details?: Record<string, unknown>) {
		super(HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR, message, details)
	}
}

/**
 * Ошибка аутентификации (401)
 */
export class UnauthenticatedError extends AppError {
	constructor(message = 'Необходимо войти в систему') {
		super(HTTP_STATUS.UNAUTHORIZED, ERROR_CODES.UNAUTHENTICATED, message)
	}
}

/**
 * Ошибка авторизации (403)
 */
export class UnauthorizedError extends AppError {
	constructor(message = 'Недостаточно прав') {
		super(HTTP_STATUS.FORBIDDEN, ERROR_CODES.UNAUTHORIZED, message)
	}
}

/**
 * Ошибка "Не найдено" (404)
 */
export class NotFoundError extends AppError {
	constructor(message = 'Ресурс не найден') {
		super(HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND, message)
	}
}

/**
 * Ошибка конфликта (409)
 */
export class ConflictError extends AppError {
	constructor(message: string, details?: Record<string, unknown>) {
		super(HTTP_STATUS.CONFLICT, ERROR_CODES.CONFLICT, message, details)
	}
}

/**
 * Ошибка базы данных (500)
 */
export class DatabaseError extends AppError {
	constructor(message: string, details?: Record<string, unknown>) {
		super(HTTP_STATUS.INTERNAL_SERVER_ERROR, ERROR_CODES.DATABASE_ERROR, message, details)
	}
}

/**
 * Ошибка внешнего API (500)
 */
export class ExternalApiError extends AppError {
	constructor(message: string, details?: Record<string, unknown>) {
		super(HTTP_STATUS.INTERNAL_SERVER_ERROR, ERROR_CODES.EXTERNAL_API_ERROR, message, details)
	}
}

/**
 * Ошибка бизнес-логики (422)
 */
export class BusinessLogicError extends AppError {
	constructor(message: string, code?: string, details?: Record<string, unknown>) {
		super(422, code || 'BUSINESS_LOGIC_ERROR', message, details)
	}
}

