/**
 * Общие валидаторы для запросов
 * Использую простые функции, можно потом перейти на zod если понадобится
 */

/**
 * Валидация строки (не пустая, с ограничением длины)
 */
export const validateString = (
	value: unknown,
	fieldName: string,
	minLength = 1,
	maxLength?: number
): string => {
	if (typeof value !== 'string') {
		throw new Error(`${fieldName} must be a string`)
	}
	const trimmed = value.trim()
	if (trimmed.length < minLength) {
		throw new Error(`${fieldName} must be at least ${minLength} characters`)
	}
	if (maxLength && trimmed.length > maxLength) {
		throw new Error(`${fieldName} must be at most ${maxLength} characters`)
	}
	return trimmed
}

/**
 * Валидация email
 */
export const validateEmail = (value: unknown, fieldName = 'email'): string => {
	const str = validateString(value, fieldName, 1, 200)
	const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
	if (!emailRegex.test(str)) {
		throw new Error(`${fieldName} must be a valid email address`)
	}
	return str.toLowerCase()
}

/**
 * Валидация числа (положительное, в диапазоне)
 */
export const validateNumber = (
	value: unknown,
	fieldName: string,
	min?: number,
	max?: number
): number => {
	const num = typeof value === 'number' ? value : Number(value)
	if (!Number.isFinite(num)) {
		throw new Error(`${fieldName} must be a valid number`)
	}
	if (min !== undefined && num < min) {
		throw new Error(`${fieldName} must be at least ${min}`)
	}
	if (max !== undefined && num > max) {
		throw new Error(`${fieldName} must be at most ${max}`)
	}
	return num
}

/**
 * Валидация ID (строка или число)
 */
export const validateId = (value: unknown, fieldName = 'id'): string => {
	if (typeof value === 'number') {
		if (!Number.isFinite(value) || value <= 0) {
			throw new Error(`${fieldName} must be a positive number`)
		}
		return String(value)
	}
	if (typeof value === 'string') {
		if (value.trim().length === 0) {
			throw new Error(`${fieldName} cannot be empty`)
		}
		return value.trim()
	}
	throw new Error(`${fieldName} must be a valid ID`)
}

