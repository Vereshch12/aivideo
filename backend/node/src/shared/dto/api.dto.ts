/**
 * DTOs (Data Transfer Objects) для API ответов
 */

/**
 * Базовый успешный ответ
 */
export interface SuccessResponse<T = unknown> {
	success: true
	data: T
	meta?: ResponseMeta
}

/**
 * Базовый ответ с ошибкой
 */
export interface ErrorResponse {
	success: false
	error: string
	code?: string
	details?: Record<string, unknown>
}

/**
 * Метаданные для пагинации
 */
export interface PaginationMeta {
	limit: number
	offset?: number
	cursor?: number
	hasMore: boolean
	total?: number
}

/**
 * Общие метаданные ответа
 */
export interface ResponseMeta {
	pagination?: PaginationMeta
	timestamp?: string
	requestId?: string
}

/**
 * Тип для любого API ответа
 */
export type ApiResponse<T = unknown> = SuccessResponse<T> | ErrorResponse

/**
 * Хелпер для создания успешного ответа
 */
export const createSuccessResponse = <T>(
	data: T,
	meta?: ResponseMeta
): SuccessResponse<T> => ({
	success: true,
	data,
	...(meta && { meta }),
})

/**
 * Хелпер для создания ответа с ошибкой
 */
export const createErrorResponse = (
	error: string,
	code?: string,
	details?: Record<string, unknown>
): ErrorResponse => ({
	success: false,
	error,
	...(code && { code }),
	...(details && { details }),
})

