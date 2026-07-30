import express from 'express';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import * as p2pService from '../services/p2pService';
import { emitNewMessage, emitChatUpdate, emitReviewAdded, emitChatsListUpdated, emitDealsListUpdated, emitDealStatusUpdated, emitChatBlocked } from '../services/p2p/utils/websocketHelpers';
import { pointsOperationRateLimiter } from '../middleware/pointsRateLimiter';
import { pointsSecurityCheck } from '../middleware/pointsSecurity';
import { logger } from '../shared/logger/logger';

const router = express.Router();

router.get('/deals', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const type = (Array.isArray(req.query.type) ? req.query.type[0] : req.query.type) as 'buy' | 'sell' | 'my' | 'active' || 'buy';
	const deals = await p2pService.getDeals(userId, type);
	successResponse(res, { deals });
}));

router.post('/deals', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const { type, price, quantity, paymentMethod, additionalInfo } = req.body;

	if (!type || !['buy', 'sell'].includes(type)) {
		return res.status(400).json({ success: false, error: 'Invalid type' });
	}
	if (!price || typeof price !== 'number' || price <= 0) {
		return res.status(400).json({ success: false, error: 'Invalid price' });
	}
	if (!quantity || typeof quantity !== 'number' || quantity <= 0) {
		return res.status(400).json({ success: false, error: 'Invalid quantity' });
	}
	if (!paymentMethod || typeof paymentMethod !== 'string' || !paymentMethod.trim()) {
		return res.status(400).json({ success: false, error: 'Payment method required' });
	}

	try {
		const deal = await p2pService.createDeal(userId, { type, price, quantity, paymentMethod, additionalInfo });
		const dealId = typeof deal._id === 'object' && deal._id !== null ? deal._id.toString() : String(deal._id);
		const dealData = await p2pService.getDeal(dealId);
		
		// Отправляем обновление списка сделок через WebSocket
		const io = (req as any).io;
		if (io) {
			emitDealsListUpdated(io);
		}
		
		successResponse(res, { deal: dealData });
	} catch (error: any) {
		if (error.message && error.message.startsWith('DEAL_LIMIT_')) {
			const [limitType, timeLeft] = error.message.split(':');
			if (limitType === 'DEAL_LIMIT_HOUR') {
				return res.status(429).json({ 
					success: false, 
					error: 'DEAL_LIMIT_HOUR',
					timeLeft: parseInt(timeLeft, 10),
					message: `You have reached the hourly limit of 10 deals. Please wait ${timeLeft} minutes.`
				});
			} else if (limitType === 'DEAL_LIMIT_DAY') {
				return res.status(429).json({ 
					success: false, 
					error: 'DEAL_LIMIT_DAY',
					timeLeft: parseInt(timeLeft, 10),
					message: `You have reached the daily limit of 20 deals. Please wait ${timeLeft} hours.`
				});
			}
		}
		throw error;
	}
}));

// Публичный роут для просмотра сделки (без авторизации)
router.get('/deals/:dealId/public', asyncHandler(async (req, res) => {
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	const deal = await p2pService.getDeal(dealId);
	if (!deal) {
		return res.status(404).json({ success: false, error: 'Deal not found' });
	}
	
	// Получаем отзывы для сделки
	const reviews = await p2pService.getDealReviews(dealId);
	
	successResponse(res, { deal, reviews });
}));

router.get('/deals/:dealId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	const deal = await p2pService.getDeal(dealId);
	if (!deal) {
		return res.status(404).json({ success: false, error: 'Deal not found' });
	}
	successResponse(res, { deal });
}));

router.get('/deals/:dealId/chats', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	const userId = requireAuth(req);
	const chats = await p2pService.getChats(dealId, userId);
	successResponse(res, { chats });
}));

router.post('/deals/:dealId/chats', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	try {
		const chat = await p2pService.createChat(dealId, userId);
		const chatId = typeof chat._id === 'object' && chat._id !== null ? chat._id.toString() : String(chat._id);
		const chatData = await p2pService.getChat(chatId);
		if (!chatData) {
			return res.status(404).json({ success: false, error: 'Chat not found' });
		}
		
		// НЕ отправляем обновление списка чатов при создании чата
		// Чат появится в списке только после первого сообщения через событие new_message
		
		successResponse(res, { chat: chatData });
	} catch (error: any) {
		// Если ошибка дубликата, пытаемся найти существующий чат
		if (error.code === 11000 || error.name === 'MongoServerError') {
			const deal = await p2pService.getDeal(dealId);
			if (deal) {
				const chats = await p2pService.getChats(dealId, userId);
				const existingChat = chats.find(c => c.buyerId === userId);
				if (existingChat) {
					const chatData = await p2pService.getChat(existingChat.id);
					if (chatData) {
						return successResponse(res, { chat: chatData });
					}
				}
			}
		}
		throw error;
	}
}));

router.get('/chats/:chatId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
	const limitParam = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
	const limit = limitParam ? parseInt(String(limitParam), 10) : undefined;
	const afterTimestampParam = Array.isArray(req.query.afterTimestamp) ? req.query.afterTimestamp[0] : req.query.afterTimestamp;
	const afterTimestamp = afterTimestampParam ? String(afterTimestampParam) : undefined;
	const chat = await p2pService.getChat(chatId, limit, afterTimestamp);
	if (!chat) {
		return res.status(404).json({ success: false, error: 'Chat not found' });
	}
	successResponse(res, { chat });
}));

// Удалено: /chats/:chatId/updates - не нужен с WebSocket (моментальная доставка)

router.post('/chats/:chatId/messages', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
	const { text } = req.body;

	if (!text || typeof text !== 'string' || !text.trim()) {
		return res.status(400).json({ success: false, error: 'Message text required' });
	}

	const message = await p2pService.sendMessage(chatId, userId, text.trim());
	const chat = await p2pService.getChat(chatId);
	if (!chat) {
		return res.status(404).json({ success: false, error: 'Chat not found' });
	}
	
	// Отправляем сообщение через WebSocket всем участникам чата (моментальная доставка)
	const io = (req as any).io;
	if (!io) {
		console.error('[P2P] WebSocket io not available in request');
	} else if (chat.messages && chat.messages.length > 0) {
		// Берем последнее сообщение из чата (оно уже трансформировано)
		const lastMessage = chat.messages[chat.messages.length - 1];
		const isFirstMessage = chat.messages.length === 1;
		
		console.log(`[P2P] Sending message via WebSocket for chat ${chatId}`, {
			messageId: lastMessage.id,
			text: lastMessage.text?.substring(0, 50),
			dealId: chat.dealId,
			isFirstMessage,
		});
		
		emitNewMessage(io, chatId, lastMessage, {
			buyerReady: chat.buyerReady,
			sellerReady: chat.sellerReady,
			status: chat.status,
			moneyTransferred: chat.moneyTransferred,
			buyerId: chat.buyerId, // Передаем buyerId для проверки на фронтенде
			sellerId: chat.sellerId, // Передаем sellerId для проверки на фронтенде
		}, chat.dealId, [chat.buyerId, chat.sellerId].filter(Boolean));
		
		// КРИТИЧЕСКИ ВАЖНО: Если это первое сообщение в чате, отправляем обновление списка чатов
		// с полными данными чата, чтобы создатель сделки увидел новый чат в списке БЕЗ ОБНОВЛЕНИЯ СТРАНИЦЫ
		if (isFirstMessage && chat.dealId) {
			console.log(`[P2P] First message in chat ${chatId}, emitting chats_list_updated with new chat data for deal ${chat.dealId}`);
			emitChatsListUpdated(io, chat.dealId, chat);
		}
	} else {
		console.warn(`[P2P] No messages in chat ${chatId} to send via WebSocket`);
	}
	
	// Возвращаем обновленный чат
	successResponse(res, { chat });
}));

router.post('/chats/:chatId/ready', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
	const chatData = await p2pService.setReadyForDeal(chatId, userId);
	
	// Отправляем обновление через WebSocket
	const io = (req as any).io;
	if (io && chatData.messages.length > 0) {
		const lastMessage = chatData.messages[chatData.messages.length - 1];
		emitChatUpdate(io, chatId, lastMessage, {
			buyerReady: chatData.buyerReady,
			sellerReady: chatData.sellerReady,
			status: chatData.status,
			moneyTransferred: chatData.moneyTransferred,
		}, chatData.dealId, chatData.buyerId, chatData.sellerId);
		
		// Отправляем события блокировки для других чатов
		const blockedChatIds = (chatData as any).blockedChatIds || [];
		for (const blockedChatId of blockedChatIds) {
			emitChatBlocked(io, blockedChatId, chatData.dealId, {
				buyerReady: false,
				sellerReady: false,
				status: 'blocked',
				moneyTransferred: false,
			});
		}
		
		// Обновляем список чатов для этой сделки (чтобы опубликовавший увидел изменения)
		emitChatsListUpdated(io, chatData.dealId);
		
		// Если сделка перешла в статус in_progress, обновляем статус сделки
		// НЕ вызываем emitDealsListUpdated, чтобы не сбрасывать индикаторы!
		if (chatData.status === 'in_progress') {
			emitDealStatusUpdated(io, chatData.dealId, 'in_progress', chatData.buyerId, chatData.sellerId);
		}
	}
	
	successResponse(res, { chat: chatData });
}));

router.post('/chats/:chatId/money-transferred', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
	const { amount } = req.body;
	const chatData = await p2pService.markMoneyTransferred(chatId, userId, amount);
	
	const io = (req as any).io;
	const dealId = chatData.dealId ? String(chatData.dealId) : undefined;
	const participantIds = [chatData.buyerId, chatData.sellerId].filter(Boolean) as string[];
	const chatPayload = {
		buyerReady: chatData.buyerReady,
		sellerReady: chatData.sellerReady,
		status: chatData.status,
		moneyTransferred: chatData.moneyTransferred,
		buyerId: chatData.buyerId,
		sellerId: chatData.sellerId,
	};

	if (io && chatData.messages.length >= 2) {
		const msg1 = chatData.messages[chatData.messages.length - 2];
		const msg2 = chatData.messages[chatData.messages.length - 1];
		emitNewMessage(io, chatId, msg1, chatPayload, dealId, participantIds);
		emitNewMessage(io, chatId, msg2, chatPayload, dealId, participantIds);
	} else if (io && chatData.messages.length === 1) {
		emitNewMessage(io, chatId, chatData.messages[0], chatPayload, dealId, participantIds);
	}

	if (io && dealId) {
		emitChatsListUpdated(io, dealId);
	}
	
	const deal = chatData.dealId ? await p2pService.getDeal(chatData.dealId.toString()) : null;
	successResponse(res, { chat: chatData, deal: deal || undefined });
}));

router.post('/chats/:chatId/money-not-received', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
	const chatData = await p2pService.markMoneyNotReceived(chatId);
	successResponse(res, { chat: chatData });
}));

router.post('/chats/:chatId/mark-read', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
	const chatData = await p2pService.markChatAsRead(chatId, userId);
	successResponse(res, { chat: chatData });
}));

router.post('/chats/:chatId/transfer-points', 
	authenticateToken,
	pointsSecurityCheck, // Дополнительная защита от украденного токена
	pointsOperationRateLimiter(5, 60000), // Максимум 5 переводов в минуту для P2P
	asyncHandler(async (req: AuthenticatedRequest, res) => {
		// КРИТИЧЕСКАЯ ЗАЩИТА: userId ВСЕГДА берется из токена
		const userId = requireAuth(req);
		const chatId = Array.isArray(req.params.chatId) ? req.params.chatId[0] : req.params.chatId;
		
		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация chatId
		if (!chatId || typeof chatId !== 'string' || chatId.trim().length === 0) {
			return res.status(400).json({ success: false, error: 'Invalid chat ID' });
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Логирование всех P2P переводов
		logger.info('💰 P2P points transfer initiated', {
			userId,
			chatId,
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});

		try {
			const { quantity } = req.body;
			const result = await p2pService.transferPoints(chatId, userId, quantity);
			const chatData = result as any;
			const dealData = (result as any).deal;
	
			if (!chatData) {
				logger.error('❌ Chat not found after transfer', { userId, chatId });
				return res.status(404).json({ success: false, error: 'Chat not found' });
			}

			// Извлекаем dealId после проверки на null
			const dealId = chatData.dealId;

			// Логирование успешной операции
			logger.info('✅ P2P points transfer completed', {
				userId,
				chatId,
				dealId,
			});

			// Отправляем обновление через WebSocket
			const io = (req as any).io;
			if (io && chatData.messages.length > 0) {
				const lastMessage = chatData.messages[chatData.messages.length - 1];
				emitChatUpdate(io, chatId, lastMessage, {
					buyerReady: chatData.buyerReady,
					sellerReady: chatData.sellerReady,
					status: chatData.status,
					moneyTransferred: chatData.moneyTransferred,
				}, dealId, chatData.buyerId, chatData.sellerId);
				
				// Обновляем список чатов для этой сделки
				emitChatsListUpdated(io, dealId);
				
				// Обновляем статус сделки для всех, кто подписан на эту сделку
				const p2pDeal = await p2pService.getDeal(dealId);
				emitDealStatusUpdated(io, dealId, 'completed', p2pDeal?.buyerId, p2pDeal?.sellerId);
				
				// Обновляем список сделок для всех пользователей
				emitDealsListUpdated(io);
			}
		
			successResponse(res, { chat: chatData, deal: dealData || undefined });
		} catch (error: any) {
			// Логирование ошибок
			logger.error('❌ P2P points transfer failed', {
				error: error.message,
				userId,
				chatId,
				ip: req.ip,
			});
			throw error;
		}
	})
);

router.get('/deals/:dealId/reviews', asyncHandler(async (req, res) => {
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	const reviews = await p2pService.getDealReviews(dealId);
	successResponse(res, { reviews });
}));

router.post('/deals/:dealId/reviews', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	const { reviewedUserId, rating, comment } = req.body;

	if (!reviewedUserId || typeof reviewedUserId !== 'string') {
		return res.status(400).json({ success: false, error: 'Reviewed user ID required' });
	}
	if (!rating || !['positive', 'negative'].includes(rating)) {
		return res.status(400).json({ success: false, error: 'Invalid rating' });
	}

	const review = await p2pService.leaveReview(dealId, userId, reviewedUserId, rating, comment);
	const reviewId = typeof review._id === 'object' && review._id !== null ? review._id.toString() : String(review._id);
	const dealIdObj = typeof review.dealId === 'object' && review.dealId !== null ? review.dealId.toString() : String(review.dealId);
	const reviewerId = typeof review.reviewerId === 'object' && review.reviewerId !== null ? review.reviewerId.toString() : String(review.reviewerId);
	const reviewedUserIdObj = typeof review.reviewedUserId === 'object' && review.reviewedUserId !== null ? review.reviewedUserId.toString() : String(review.reviewedUserId);
	
	// Получаем username для reviewer и reviewedUser
	const reviewer = await (await import('../models/User')).default.findById(reviewerId).select('username').lean();
	const reviewedUser = await (await import('../models/User')).default.findById(reviewedUserIdObj).select('username').lean();
	
	const reviewData = {
		id: reviewId,
		dealId: dealIdObj,
		reviewerId,
		reviewerUsername: reviewer?.username || undefined,
		reviewedUserId: reviewedUserIdObj,
		reviewedUsername: reviewedUser?.username || undefined,
		rating: review.rating,
		comment: review.comment,
		createdAt: review.createdAt.toISOString()
	};
	
	// Отправляем обновление через WebSocket
	const io = (req as any).io;
	if (io) {
		emitReviewAdded(io, dealIdObj, reviewData);
	}
	
	successResponse(res, { review: reviewData });
}));

router.delete('/deals/:dealId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const dealId = Array.isArray(req.params.dealId) ? req.params.dealId[0] : req.params.dealId;
	
	await p2pService.deleteDeal(dealId, userId);
	
	// Отправляем обновление через WebSocket
	const io = (req as any).io;
	if (io) {
		emitDealsListUpdated(io);
	}
	
	successResponse(res, { success: true });
}));

router.put('/reviews/:reviewId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const reviewId = Array.isArray(req.params.reviewId) ? req.params.reviewId[0] : req.params.reviewId;
	const { rating, comment } = req.body;
	
	if (rating && !['positive', 'negative'].includes(rating)) {
		return res.status(400).json({ success: false, error: 'Invalid rating' });
	}
	
	const review = await p2pService.updateReview(reviewId, userId, rating, comment);
	const reviewIdStr = typeof review._id === 'object' && review._id !== null ? review._id.toString() : String(review._id);
	const dealIdObj = typeof review.dealId === 'object' && review.dealId !== null ? review.dealId.toString() : String(review.dealId);
	
	// Получаем username для reviewer и reviewedUser
	const reviewer = await (await import('../models/User')).default.findById(userId).select('username').lean();
	const reviewedUser = await (await import('../models/User')).default.findById(review.reviewedUserId).select('username').lean();
	
	const reviewData = {
		id: reviewIdStr,
		dealId: dealIdObj,
		reviewerId: userId,
		reviewerUsername: reviewer?.username || undefined,
		reviewedUserId: typeof review.reviewedUserId === 'object' && review.reviewedUserId !== null 
			? review.reviewedUserId.toString() 
			: String(review.reviewedUserId),
		reviewedUsername: reviewedUser?.username || undefined,
		rating: review.rating,
		comment: review.comment,
		createdAt: review.createdAt.toISOString()
	};
	
	// Отправляем обновление через WebSocket
	const io = (req as any).io;
	if (io) {
		emitReviewAdded(io, dealIdObj, reviewData);
	}
	
	successResponse(res, { review: reviewData });
}));

router.delete('/reviews/:reviewId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req);
	const reviewId = Array.isArray(req.params.reviewId) ? req.params.reviewId[0] : req.params.reviewId;
	
	// Получаем отзыв перед удалением, чтобы узнать dealId для WebSocket
	const review = await (await import('../models/P2PReview')).default.findById(reviewId);
	if (!review) {
		return res.status(404).json({ success: false, error: 'Review not found' });
	}
	const dealIdObj = typeof review.dealId === 'object' && review.dealId !== null ? review.dealId.toString() : String(review.dealId);
	
	await p2pService.deleteReview(reviewId, userId);
	
	// Отправляем обновление через WebSocket
	const io = (req as any).io;
	if (io) {
		emitReviewAdded(io, dealIdObj, null); // null означает удаление
	}
	
	successResponse(res, { success: true });
}));

/** Публичный список завершённых сделок пользователя (для профиля) */
router.get('/users/:userId/deals', asyncHandler(async (req, res) => {
	const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
	const deals = await p2pService.getCompletedDealsByUserId(userId);
	successResponse(res, { deals });
}));

router.get('/users/:userId/reviews', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
	const type = (Array.isArray(req.query.type) ? req.query.type[0] : req.query.type) as 'received' | 'sent' || 'received';
	const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || 15), 10) || 15));
	const skip = Math.max(0, parseInt(String(req.query.skip || 0), 10) || 0);

	const reviews = await p2pService.getUserReviews(userId, type, limit, skip);
	successResponse(res, { reviews });
}));

export default router;
