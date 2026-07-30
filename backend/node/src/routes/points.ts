/**
 * API endpoints для системы поинтов
 */
import express from 'express'
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth'
import {
	getBalance,
	transferPoints,
	releaseEscrow,
	issueCustomPoints,
	getMarketplace,
	getTransactions,
} from '../services/pointsService'
import { parseLimit, parseOffset } from '../shared/utils/parsers'
import { validateTransferPointsRequest, validateIssueCustomPointsRequest } from '../shared/validators/points.validator'
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers'
import { pointsOperationRateLimiter } from '../middleware/pointsRateLimiter'
import { pointsSecurityCheck } from '../middleware/pointsSecurity'
import { logger } from '../shared/logger/logger'

const router = express.Router()

// GET /api/points/balance - получение баланса
router.get('/balance', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const balance = await getBalance(userId)
	successResponse(res, { balance })
}))

// POST /api/points/transfer - P2P перевод с escrow
// КРИТИЧЕСКАЯ ЗАЩИТА: Rate limiting + строгая валидация + логирование + device fingerprint
router.post('/transfer', 
	authenticateToken,
	pointsSecurityCheck, // Дополнительная защита от украденного токена
	pointsOperationRateLimiter(10, 60000), // Максимум 10 переводов в минуту
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		// КРИТИЧЕСКАЯ ЗАЩИТА: fromUserId ВСЕГДА берется из токена, НИКОГДА из запроса
		const fromUserId = requireAuth(req);
		
		// КРИТИЧЕСКАЯ ЗАЩИТА: Строгая валидация входных данных
		const data = validateTransferPointsRequest(req.body);
		
		// КРИТИЧЕСКАЯ ЗАЩИТА: Дополнительная проверка - нельзя переводить самому себе
		if (fromUserId === data.toUserId) {
			logger.warn('⚠️ Attempted self-transfer blocked', { userId: fromUserId });
			return res.status(400).json({ 
				success: false, 
				error: 'Cannot transfer points to yourself' 
			});
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Логирование всех операций перевода
		logger.info('💰 Points transfer initiated', {
			fromUserId,
			toUserId: data.toUserId,
			amount: data.amount,
			useEscrow: data.useEscrow,
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});

		try {
			const transaction = await transferPoints({
				fromUserId, // ВСЕГДА из токена
				toUserId: data.toUserId,
				amount: data.amount,
				useEscrow: data.useEscrow,
			});

			// Логирование успешной операции
			logger.info('✅ Points transfer completed', {
				transactionId: transaction._id?.toString(),
				fromUserId,
				toUserId: data.toUserId,
				amount: data.amount,
			});

			successResponse(res, { transaction });
		} catch (error: any) {
			// Логирование ошибок
			logger.error('❌ Points transfer failed', {
				error: error.message,
				fromUserId,
				toUserId: data.toUserId,
				amount: data.amount,
				ip: req.ip,
			});
			throw error;
		}
	})
)

// POST /api/points/issue - выпуск пользовательских поинтов
router.post('/issue', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const issuerId = requireAuth(req)
	const data = validateIssueCustomPointsRequest(req.body)
	const customPoints = await issueCustomPoints({ issuerId, ...data })
	successResponse(res, { customPoints })
}))

// GET /api/points/market - обмен поинтов
router.get('/market', asyncHandler(async (req, res) => {
	const { symbol, issuerId } = req.query
	const market = await getMarketplace({
		symbol: typeof symbol === 'string' && symbol.trim() ? symbol.trim() : undefined,
		issuerId: typeof issuerId === 'string' && issuerId.trim() ? issuerId.trim() : undefined,
	})
	successResponse(res, { market })
}))

// POST /api/points/escrow/release - освобождение escrow транзакции
// КРИТИЧЕСКАЯ ЗАЩИТА: Rate limiting + строгая валидация + логирование
router.post('/escrow/release',
	authenticateToken,
	pointsOperationRateLimiter(5, 60000), // Максимум 5 освобождений в минуту
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		// КРИТИЧЕСКАЯ ЗАЩИТА: userId ВСЕГДА берется из токена
		const userId = requireAuth(req);
		const { escrowTransactionId } = req.body;

		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация escrowTransactionId
		if (!escrowTransactionId || typeof escrowTransactionId !== 'string' || escrowTransactionId.trim().length === 0) {
			return res.status(400).json({
				success: false,
				error: 'Escrow transaction ID is required',
			});
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Логирование всех операций освобождения escrow
		logger.info('💰 Escrow release initiated', {
			userId,
			escrowTransactionId,
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});

		try {
			const releaseTx = await releaseEscrow(escrowTransactionId, userId);

			// Логирование успешной операции
			logger.info('✅ Escrow release completed', {
				transactionId: releaseTx._id?.toString(),
				userId,
				escrowTransactionId,
			});

			successResponse(res, { transaction: releaseTx });
		} catch (error: any) {
			// Логирование ошибок
			logger.error('❌ Escrow release failed', {
				error: error.message,
				userId,
				escrowTransactionId,
				ip: req.ip,
			});
			throw error;
		}
	})
)

// GET /api/points/transactions - история транзакций
router.get('/transactions', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const transactions = await getTransactions({
		userId,
		limit: parseLimit(req.query.limit, 50),
		offset: parseOffset(req.query.offset, 0),
	})
	successResponse(res, { transactions })
}))

export default router
