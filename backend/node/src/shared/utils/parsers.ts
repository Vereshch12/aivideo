/**
 * Утилиты для парсинга параметров запросов
 */

/**
 * Парсит число из query параметра с fallback значением
 */
export const parseNumber = (val: unknown, fallback: number): number => {
	if (typeof val === 'number') return val
	if (Array.isArray(val)) val = val[0]
	const s = typeof val === 'string' ? val : String(val ?? '')
	const n = parseInt(s, 10)
	return Number.isFinite(n) ? n : fallback
}

/**
 * Парсит число с ограничениями (min, max)
 */
export const parseNumberWithLimits = (
	val: unknown,
	fallback: number,
	min?: number,
	max?: number
): number => {
	const num = parseNumber(val, fallback)
	if (min !== undefined && num < min) return min
	if (max !== undefined && num > max) return max
	return num
}

/**
 * Парсит limit с дефолтным значением и ограничением максимума
 */
export const parseLimit = (value: unknown, fallback = 20, max = 50): number => {
	const num = parseNumber(value, fallback)
	return Math.min(Math.max(Math.trunc(num), 1), max)
}

/**
 * Парсит offset с дефолтным значением
 */
export const parseOffset = (value: unknown, fallback = 0): number => {
	const num = parseNumber(value, fallback)
	return Math.max(Math.trunc(num), 0)
}

/**
 * Парсит cursor (ID для пагинации)
 */
export const parseCursor = (value: unknown): number | undefined => {
	const num = parseNumber(value, NaN)
	return Number.isFinite(num) && num > 0 ? num : undefined
}

/**
 * Валидация postId (должен быть положительным числом)
 */
export const validatePostId = (postId: unknown): number => {
	const id = typeof postId === 'number' ? postId : parseInt(String(postId || ''), 10)
	if (!Number.isFinite(id) || id <= 0) {
		throw new Error('postId must be a positive number')
	}
	return id
}

