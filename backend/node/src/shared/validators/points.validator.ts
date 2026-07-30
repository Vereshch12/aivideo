/**
 * Валидаторы для поинтов
 */

import { validateNumber, validateId } from './common.validator'

export interface TransferPointsRequest {
	toUserId: string
	amount: number
	useEscrow?: boolean
}

export interface IssueCustomPointsRequest {
	name: string
	symbol: string
	totalSupply: number
	metadata?: Record<string, unknown>
	signature?: string
}

/**
 * Валидация перевода поинтов
 */
export const validateTransferPointsRequest = (body: unknown): TransferPointsRequest => {
	if (!body || typeof body !== 'object') {
		throw new Error('Request body must be an object')
	}

	const obj = body as Record<string, unknown>

	// Валидация toUserId - должен быть валидным MongoDB ObjectId
	const toUserId = validateId(obj.toUserId, 'toUserId');
	if (!toUserId || toUserId.trim().length === 0) {
		throw new Error('toUserId is required and cannot be empty')
	}
	// Проверяем формат ObjectId (24 hex символа)
	if (!/^[0-9a-fA-F]{24}$/.test(toUserId)) {
		throw new Error('toUserId must be a valid MongoDB ObjectId')
	}

	// Валидация amount - строгая проверка
	const amount = validateNumber(obj.amount, 'amount', 0.0000001); // Минимум 0.0000001
	if (amount > 1000000) { // Максимум 1 миллион поинтов за один перевод
		throw new Error('Transfer amount exceeds maximum limit of 1,000,000 points')
	}
	if (!Number.isFinite(amount) || isNaN(amount)) {
		throw new Error('Amount must be a valid finite number')
	}

	return {
		toUserId,
		amount,
		useEscrow: obj.useEscrow === true,
	}
}

/**
 * Валидация выпуска кастомных поинтов
 */
export const validateIssueCustomPointsRequest = (body: unknown): IssueCustomPointsRequest => {
	if (!body || typeof body !== 'object') {
		throw new Error('Request body must be an object')
	}

	const obj = body as Record<string, unknown>

	return {
		name: typeof obj.name === 'string' ? obj.name.trim() : '',
		symbol: typeof obj.symbol === 'string' ? obj.symbol.trim().toUpperCase() : '',
		totalSupply: validateNumber(obj.totalSupply, 'totalSupply', 1),
		metadata: obj.metadata && typeof obj.metadata === 'object' ? (obj.metadata as Record<string, unknown>) : {},
		signature: typeof obj.signature === 'string' ? obj.signature : undefined,
	}
}

