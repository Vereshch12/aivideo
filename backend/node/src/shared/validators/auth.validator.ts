/**
 * Валидаторы для аутентификации
 */

import { validateString, validateEmail } from './common.validator'

export interface RegisterRequest {
	username: string
	email: string
	password: string
	referralCode?: string
}

export interface LoginRequest {
	email: string
	password: string
}

/**
 * Валидация регистрации
 */
export const validateRegisterRequest = (body: unknown): RegisterRequest => {
	if (!body || typeof body !== 'object') {
		throw new Error('Request body must be an object')
	}

	const obj = body as Record<string, unknown>

	const result: RegisterRequest = {
		username: validateString(obj.username, 'username', 3, 50),
		email: validateEmail(obj.email, 'email'),
		password: validateString(obj.password, 'password', 6, 200),
	}

	// Опциональный реферальный код
	if (obj.referralCode !== undefined) {
		if (typeof obj.referralCode === 'string' && obj.referralCode.trim().length > 0) {
			result.referralCode = obj.referralCode.trim()
		}
	}

	return result
}

/**
 * Валидация логина
 */
export const validateLoginRequest = (body: unknown): LoginRequest => {
	if (!body || typeof body !== 'object') {
		throw new Error('Request body must be an object')
	}

	const obj = body as Record<string, unknown>

	return {
		email: validateEmail(obj.email, 'email'),
		password: validateString(obj.password, 'password', 1),
	}
}

