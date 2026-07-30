/**
 * Сервис для работы с поинтами
 */
import { pointsRepository } from '../features/points/lib/repositories/points.repository'

export interface CustomBalance {
	symbol: string
	name: string
	balance: number
}

/**
 * Получение баланса пользователя
 */
export const getBalance = async (userId: string) => {
	return await pointsRepository.getBalance(userId)
}

type TransferOpts = {
	fromUserId: string
	toUserId: string
	amount: number
	useEscrow?: boolean
}

/**
 * Перевод поинтов между пользователями с поддержкой escrow
 */
export const transferPoints = async (opts: TransferOpts) => {
	return await pointsRepository.transferPoints({
		fromUserId: opts.fromUserId,
		toUserId: opts.toUserId,
		amount: opts.amount,
		useEscrow: opts.useEscrow,
	})
}

/**
 * Освобождение escrow транзакции
 */
export const releaseEscrow = async (
	escrowTransactionId: string,
	userId: string
) => {
	return await pointsRepository.releaseEscrow(escrowTransactionId, userId)
}

/**
 * Выпуск пользовательских поинтов
 */
type IssueCustomPointsOpts = {
	issuerId: string
	name: string
	symbol: string
	totalSupply: number
	metadata?: Record<string, unknown>
	signature?: string
}

export const issueCustomPoints = async (opts: IssueCustomPointsOpts) => {
	return await pointsRepository.issueCustomPoints({
		issuerId: opts.issuerId,
		name: opts.name,
		symbol: opts.symbol,
		totalSupply: opts.totalSupply,
		metadata: opts.metadata,
		signature: opts.signature,
	})
}

/**
 * Получение маркетплейса поинтов
 */
type MarketplaceQuery = {
	symbol?: string
	issuerId?: string
}

export const getMarketplace = async (query: MarketplaceQuery = {}) => {
	return await pointsRepository.getMarketplace(query)
}

/**
 * Получение истории транзакций пользователя
 */
type GetTransactionsOpts = {
	userId: string
	limit?: number
	offset?: number
}

export const getTransactions = async (opts: GetTransactionsOpts) => {
	return await pointsRepository.getTransactions({
		userId: opts.userId,
		limit: opts.limit,
		offset: opts.offset,
	})
}
