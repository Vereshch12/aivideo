/**
 * Валидаторы для комментариев
 */

import { validateString, validateNumber } from './common.validator'

export interface CreateCommentRequest {
	postId: number
	text: string
}

/**
 * Валидация создания комментария
 */
export const validateCreateCommentRequest = (body: unknown): CreateCommentRequest => {
	if (!body || typeof body !== 'object') {
		throw new Error('Request body must be an object')
	}

	const obj = body as Record<string, unknown>

	return {
		postId: validateNumber(obj.postId, 'postId', 1),
		text: validateString(obj.text, 'text', 1, 1000),
	}
}

