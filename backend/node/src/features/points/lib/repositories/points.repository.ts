/**
 * Репозиторий для работы с поинтами (MongoDB)
 */

import mongoose from 'mongoose'
import TransactionModel from '../../../../models/Transaction'
import CustomPointsModel from '../../../../models/CustomPoints'
import User from '../../../../models/User'
import { IUserDocument } from '../../../../models/User'

type ObjectIdLike = mongoose.Types.ObjectId | string

export interface CustomBalance {
	symbol: string
	name: string
	balance: number
}

export interface Transaction {
	id: string
	type: string
	status: string
	amount: number
	fromUserId: string
	toUserId: string
	fromUsername?: string | null
	toUsername?: string | null
	postId?: number | null
	postCaption?: string | null
	postOwnerUsername?: string | null
	createdAt: string
	description?: string
}

export interface IPointsRepository {
	getBalance(userId: string): Promise<{ platformPoints: number; customPoints: CustomBalance[] }>
	transferPoints(opts: { fromUserId: string; toUserId: string; amount: number; useEscrow?: boolean }): Promise<any>
	releaseEscrow(escrowTransactionId: string, userId: string): Promise<any>
	issueCustomPoints(opts: { issuerId: string; name: string; symbol: string; totalSupply: number; metadata?: Record<string, unknown>; signature?: string }): Promise<any>
	getMarketplace(query?: { symbol?: string; issuerId?: string }): Promise<any[]>
	getTransactions(opts: { userId: string; limit?: number; offset?: number }): Promise<Transaction[]>
	debitPoints(userId: string, amount: number): Promise<boolean>
	creditPoints(userId: string, amount: number): Promise<boolean>
	userExists(userId: string): Promise<boolean>
}

class PointsRepository implements IPointsRepository {
	async getBalance(userId: string): Promise<{ platformPoints: number; customPoints: CustomBalance[] }> {
		const user = await User.findById(userId).exec()
		if (!user) {
			throw new Error('User not found')
		}

		const customPointsBalances = await CustomPointsModel.find({
			'holders.userId': userId,
		})
			.select('symbol name holders')
			.exec()

		const customBalances: CustomBalance[] = customPointsBalances.map(cp => {
			const holder = cp.holders?.find(
				(h: any) => h.userId.toString() === userId.toString()
			)
			return {
				symbol: cp.symbol,
				name: cp.name,
				balance: holder ? holder.balance : 0,
			}
		})

		const platformPoints = user.pointsBalance ?? 0
		// Сохраняем точность до 7 знаков после запятой
		const roundedBalance = Math.round(platformPoints * 10000000) / 10000000

		return {
			platformPoints: roundedBalance,
			customPoints: customBalances,
		}
	}

	async transferPoints(opts: { fromUserId: string; toUserId: string; amount: number; useEscrow?: boolean; metadata?: any }): Promise<any> {
		const { fromUserId, toUserId, amount, useEscrow = false, metadata } = opts

		// КРИТИЧЕСКАЯ ПРОВЕРКА: fromUserId и toUserId не должны быть пустыми
		if (!fromUserId || !toUserId || typeof fromUserId !== 'string' || typeof toUserId !== 'string') {
			throw new Error('Invalid user IDs')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: Нормализуем ID (убираем пробелы, приводим к строке)
		const normalizedFromUserId = String(fromUserId).trim();
		const normalizedToUserId = String(toUserId).trim();

		if (normalizedFromUserId === normalizedToUserId) {
			throw new Error('Cannot transfer to yourself')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: amount должен быть валидным числом
		if (typeof amount !== 'number' || !Number.isFinite(amount) || isNaN(amount)) {
			throw new Error('Invalid transfer amount')
		}

		if (amount <= 0) {
			throw new Error('Transfer amount must be positive')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: Максимальная сумма перевода
		if (amount > 1000000) {
			throw new Error('Transfer amount exceeds maximum limit')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: Проверяем формат ObjectId
		if (!mongoose.Types.ObjectId.isValid(normalizedFromUserId)) {
			throw new Error('Invalid sender ID format')
		}

		if (!mongoose.Types.ObjectId.isValid(normalizedToUserId)) {
			throw new Error('Invalid recipient ID format')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: Проверяем существование отправителя
		const fromUser = await User.findById(normalizedFromUserId).select('_id pointsBalance').exec()
		if (!fromUser) {
			throw new Error('Sender not found')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: Проверяем баланс отправителя ПЕРЕД операцией
		const currentBalance = fromUser.pointsBalance ?? 0;
		if (currentBalance < amount) {
			throw new Error('Insufficient balance')
		}

		// КРИТИЧЕСКАЯ ПРОВЕРКА: Проверяем существование получателя
		const toUser = await User.findById(normalizedToUserId).select('_id').exec()
		if (!toUser) {
			throw new Error('Recipient not found')
		}

		// КРИТИЧЕСКАЯ ОПЕРАЦИЯ: Атомарное списание с проверкой баланса
		// Используем normalizedFromUserId для безопасности
		const debitResult = await User.updateOne(
			{
				_id: new mongoose.Types.ObjectId(normalizedFromUserId),
				pointsBalance: { $gte: amount },
			},
			{
				$inc: { pointsBalance: -amount },
			}
		).exec()

		if (!debitResult.matchedCount) {
			throw new Error('Sender not found or insufficient balance')
		}
		if (!debitResult.modifiedCount) {
			throw new Error('Insufficient balance')
		}

		// Используем нормализованные ID для всех операций
		const fromUserIdObj = new mongoose.Types.ObjectId(normalizedFromUserId);
		const toUserIdObj = new mongoose.Types.ObjectId(normalizedToUserId);

		if (useEscrow) {
			const escrowTx = new TransactionModel({
				fromUserId: fromUserIdObj,
				toUserId: toUserIdObj,
				amount,
				type: 'escrow',
				status: 'pending',
				metadata: { useEscrow },
			})
			await escrowTx.save()
			return escrowTx
		}

		// КРИТИЧЕСКАЯ ОПЕРАЦИЯ: Атомарное начисление получателю
		const creditResult = await User.updateOne(
			{ _id: toUserIdObj },
			{ $inc: { pointsBalance: amount } }
		).exec()

		if (!creditResult.matchedCount) {
			// КРИТИЧЕСКАЯ ЗАЩИТА: Откат операции если получатель исчез
			await User.updateOne(
				{ _id: fromUserIdObj },
				{ $inc: { pointsBalance: amount } }
			).exec()
			throw new Error('Recipient disappeared during transfer')
		}

		// Создаем транзакцию для аудита
		const transaction = new TransactionModel({
			fromUserId: fromUserIdObj,
			toUserId: toUserIdObj,
			amount,
			type: metadata?.type === 'p2p_deal' ? 'p2p_deal' : 'transfer',
			status: 'completed',
			metadata: { useEscrow: false, ...metadata },
			completedAt: new Date(),
		})
		await transaction.save()

		return transaction
	}

	async releaseEscrow(escrowTransactionId: string, userId: string): Promise<any> {
		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация входных данных
		if (!escrowTransactionId || typeof escrowTransactionId !== 'string' || escrowTransactionId.trim().length === 0) {
			throw new Error('Invalid escrow transaction ID')
		}
		if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
			throw new Error('Invalid user ID')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Проверка формата ObjectId
		if (!mongoose.Types.ObjectId.isValid(escrowTransactionId)) {
			throw new Error('Invalid escrow transaction ID format')
		}
		if (!mongoose.Types.ObjectId.isValid(userId)) {
			throw new Error('Invalid user ID format')
		}

		const normalizedUserId = String(userId).trim();
		const escrowTx = await TransactionModel.findById(escrowTransactionId)

		if (!escrowTx || escrowTx.type !== 'escrow') {
			throw new Error('Invalid escrow transaction')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Строгая проверка прав доступа
		const escrowToUserId = typeof escrowTx.toUserId === 'object' && escrowTx.toUserId !== null
			? String(escrowTx.toUserId)
			: String(escrowTx.toUserId);
		
		if (escrowToUserId !== normalizedUserId) {
			throw new Error('Unauthorized: Only recipient can release escrow')
		}

		if (escrowTx.status !== 'pending') {
			throw new Error('Escrow already processed')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через creditPoints
		const toUserIdObj = new mongoose.Types.ObjectId(normalizedUserId);
		const credited = await this.creditPoints(normalizedUserId, escrowTx.amount);
		if (!credited) {
			throw new Error('Failed to credit points from escrow')
		}

		escrowTx.status = 'completed'
		escrowTx.completedAt = new Date()
		await escrowTx.save()

		const releaseTx = new TransactionModel({
			fromUserId: escrowTx.fromUserId,
			toUserId: toUserIdObj,
			amount: escrowTx.amount,
			type: 'escrow_release',
			status: 'completed',
			escrowId: escrowTx._id,
			completedAt: new Date(),
		})
		await releaseTx.save()

		return releaseTx
	}

	async issueCustomPoints(opts: { issuerId: string; name: string; symbol: string; totalSupply: number; metadata?: Record<string, unknown>; signature?: string }): Promise<any> {
		const { issuerId, name, symbol, totalSupply, metadata = {}, signature } = opts

		const issuer = await User.findById(issuerId).exec()
		if (!issuer) {
			throw new Error('Issuer not found')
		}

		const existing = await CustomPointsModel.findOne({
			issuerId,
			symbol: symbol.toUpperCase(),
		}).exec()

		if (existing) {
			throw new Error('Points with this symbol already issued by this user')
		}

		const customPoints = new CustomPointsModel({
			issuerId,
			name,
			symbol: symbol.toUpperCase(),
			totalSupply,
			metadata: metadata || {},
			verification: {
				signature: signature || '',
				verified: false,
			},
			holders: [
				{
					userId: issuerId,
					balance: totalSupply,
				},
			],
		})

		await customPoints.save()
		return customPoints
	}

	async getMarketplace(query?: { symbol?: string; issuerId?: string }): Promise<any[]> {
		const q: Record<string, unknown> = {}

		if (query?.symbol) q.symbol = String(query.symbol).toUpperCase()
		if (query?.issuerId) q.issuerId = query.issuerId

		const customPoints = await CustomPointsModel.find(q)
			.populate('issuerId', 'username')
			.sort({ createdAt: -1 })
			.limit(100)
			.exec()

		return customPoints.map(cp => ({
			id: cp._id,
			name: cp.name,
			symbol: cp.symbol,
			totalSupply: cp.totalSupply,
			issuer: cp.issuerId.username || cp.issuerId._id,
			metadata: cp.metadata,
			verified: cp.verification.verified,
			createdAt: cp.createdAt,
		}))
	}

	async getTransactions(opts: { userId: string; limit?: number; offset?: number }): Promise<Transaction[]> {
		const { userId, limit = 50, offset = 0 } = opts

		// Для реферальных транзакций показываем ТОЛЬКО тому, кто пригласил (toUserId - получатель бонуса)
		// Тот, кого пригласили (fromUserId), НЕ должен видеть реферальные транзакции
		// Транзакции награды за регистрацию реферала (referrer_registration_bonus) показываем ТОЛЬКО получателю (toUserId)
		// Для остальных - показываем и отправителю, и получателю
		const txDocs = await TransactionModel.find({
			$or: [
				// Обычные транзакции от пользователя (исключая реферальные и бонусы за регистрацию реферала)
				{ 
					fromUserId: userId, 
					type: { $ne: 'referral' },
					$nor: [
						{ 'metadata.rewardReason': 'referrer_registration_bonus' }
					]
				},
				// Все транзакции к пользователю, НО исключая реферальные (они обрабатываются отдельно)
				{ toUserId: userId, type: { $ne: 'referral' } },
				// Реферальные транзакции ТОЛЬКО для того, кто пригласил (toUserId), НЕ для приглашенного (fromUserId)
				{ toUserId: userId, type: 'referral' },
			],
		})
			.populate('fromUserId', 'username')
			.populate('toUserId', 'username')
			.sort({ createdAt: -1 })
			.limit(limit)
			.skip(offset)
			.exec()

		const currentId = String(userId)

		const postIds = txDocs
			.map(doc => {
				const metadata = doc.metadata as any
				// Поддерживаем как postId, так и старый videoId для обратной совместимости
				const id = metadata?.postId || metadata?.videoId
				if (!id) return null
				const postId = typeof id === 'number'
					? id
					: parseInt(String(id), 10)
				return !isNaN(postId) ? postId : null
			})
			.filter((id): id is number => id !== null)

		let postMap: Record<number, { caption: string; id: number; ownerId: string | null }> = {}
		if (postIds.length > 0) {
			const pool = (await import('../../../../db/postgres')).default
			const client = await pool.connect()
			try {
				const result = await client.query<{ id: number; caption: string; created_by_user_id: string | null }>(
					'SELECT id, caption, created_by_user_id FROM posts WHERE id = ANY($1)',
					[postIds]
				)
				postMap = result.rows.reduce((acc: Record<number, { caption: string; id: number; ownerId: string | null }>, row: { id: number; caption: string; created_by_user_id: string | null }) => {
					acc[row.id] = { caption: row.caption || '', id: row.id, ownerId: row.created_by_user_id }
					return acc
				}, {} as Record<number, { caption: string; id: number; ownerId: string | null }>)
			} catch (error) {
				console.error('Error fetching post info:', error)
			} finally {
				client.release()
			}
		}

		const ownerIds = Object.values(postMap)
			.map(p => p.ownerId)
			.filter((id): id is string => id !== null)

		let ownerUsernameMap: Record<string, string> = {}
		if (ownerIds.length > 0) {
			// Фильтруем только валидные ObjectId для запроса к MongoDB
			const validObjectIds = ownerIds.filter(id => mongoose.Types.ObjectId.isValid(id))
			if (validObjectIds.length > 0) {
				const owners = await User.find({ _id: { $in: validObjectIds } })
					.select('username _id')
					.lean()
				ownerUsernameMap = owners.reduce((acc: Record<string, string>, owner: any) => {
					acc[String(owner._id)] = owner.username
					return acc
				}, {})
			}
			// Для невалидных ID (например, "anonymous_user") добавляем дефолтные значения
			for (const invalidId of ownerIds) {
				if (!mongoose.Types.ObjectId.isValid(invalidId) && !ownerUsernameMap[invalidId]) {
					ownerUsernameMap[invalidId] = invalidId === 'anonymous_user' ? 'Anonymous' : 'Unknown User'
				}
			}
		}

		return txDocs.map(doc => {
			const from = (doc.fromUserId as any)?._id || doc.fromUserId
			const to = (doc.toUserId as any)?._id || doc.toUserId
			const fromId = String(from)
			const toId = String(to)
			const fromUsername = (doc.fromUserId as any)?.username || null
			const toUsername = (doc.toUserId as any)?.username || null

			// Убеждаемся что amount это число (используем Number для правильного преобразования)
			let baseAmount: number;
			if (typeof doc.amount === 'number' && Number.isFinite(doc.amount)) {
				baseAmount = doc.amount;
			} else {
				const parsed = Number(doc.amount);
				baseAmount = Number.isFinite(parsed) ? parsed : 0;
			}
			const isSender = fromId === currentId && toId !== currentId
			const isRecipient = toId === currentId && fromId !== currentId
			const isSelfTransaction = fromId === currentId && toId === currentId // Для welcome bonus без рефералки

			// Для реферальных транзакций: реферер (получатель) видит положительную сумму
			// Пользователь, который заработал (отправитель), не видит эту транзакцию как отдельную
			// (она отображается только у реферера)
			// Для video_generation транзакций всегда отрицательная сумма (списание)
			// Для reward транзакций (включая welcome bonus) всегда положительная сумма для получателя
			const signedAmount =
				doc.type === 'video_generation'
					? -baseAmount
					: doc.type === 'reward' || doc.type === 'referral'
						? baseAmount // Для reward/referral всегда положительная для получателя
						: isRecipient || isSelfTransaction
							? baseAmount
							: isSender && !isRecipient
								? -baseAmount
								: baseAmount

			const metadata = doc.metadata as any
			
			let transactionType = doc.type
			if (doc.type === 'reward' && metadata && metadata.reason) {
				transactionType = metadata.reason
			}
			// Для реферальных транзакций используем тип 'referral'
			if (doc.type === 'referral') {
				transactionType = 'referral'
			}
			// Для P2P сделок
			if (doc.type === 'p2p_deal' || (metadata && metadata.dealId)) {
				transactionType = 'p2p_deal'
			}
			
			// Для реферальных транзакций не извлекаем детали о посте (приватность)
			let postId: number | null = null
			let postInfo: { caption: string; id: number; ownerId: string | null } | null = null
			let postOwnerUsername: string | null = null
			
			if (doc.type !== 'referral') {
				// Поддерживаем как postId, так и старый videoId для обратной совместимости
				const id = metadata?.postId || metadata?.videoId
				if (id) {
					const parsedId = typeof id === 'number'
						? id
						: parseInt(String(id), 10)
					if (!isNaN(parsedId)) {
						postId = parsedId
					}
				}
				postInfo = (postId !== null && postId in postMap) ? postMap[postId] : null
				postOwnerUsername = postInfo?.ownerId ? ownerUsernameMap[postInfo.ownerId] || null : null
			}

			return {
				id: String(doc._id),
				type: transactionType,
				status: doc.status,
				amount: signedAmount,
				fromUserId: fromId,
				toUserId: toId,
				fromUsername: fromUsername,
				toUsername: toUsername,
				postId: postInfo ? postInfo.id : null,
				postCaption: postInfo ? postInfo.caption : null,
				postOwnerUsername: postOwnerUsername,
				createdAt: doc.createdAt ? doc.createdAt.toISOString() : new Date().toISOString(),
				description: (() => {
					// Для video_generation транзакций используем описание из metadata
					if (doc.type === 'video_generation' && metadata) {
						const costBreakdown = metadata.costBreakdown as any;
						if (costBreakdown) {
							const parts: string[] = [];
							if (costBreakdown.llm) {
								parts.push(`Script: ${costBreakdown.llm.model}`);
							}
							if (costBreakdown.video) {
								parts.push(`Video: ${costBreakdown.video.model} (${costBreakdown.video.scenes} scenes)`);
							}
							return parts.join(', ') || metadata?.description || undefined;
						}
					}
					// Для reward транзакций (админские бонусы) используем message из metadata
					if (doc.type === 'reward' && metadata) {
						return metadata?.message || metadata?.description || undefined;
					}
					return metadata?.description || metadata?.message || undefined;
				})(),
			}
		})
	}

	async debitPoints(userId: string, amount: number): Promise<boolean> {
		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация входных данных
		if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
			throw new Error('Invalid user ID')
		}
		if (typeof amount !== 'number' || !Number.isFinite(amount) || isNaN(amount) || amount <= 0) {
			throw new Error('Invalid amount')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Нормализация userId
		const normalizedUserId = String(userId).trim();
		if (!mongoose.Types.ObjectId.isValid(normalizedUserId)) {
			throw new Error('Invalid user ID format')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Атомарное списание с проверкой баланса
		const result = await User.updateOne(
			{
				_id: new mongoose.Types.ObjectId(normalizedUserId),
				pointsBalance: { $gte: amount },
			},
			{
				$inc: { pointsBalance: -amount },
			}
		).exec()
		return result.modifiedCount > 0
	}

	async creditPoints(userId: string, amount: number): Promise<boolean> {
		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация входных данных
		if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
			throw new Error('Invalid user ID')
		}
		if (typeof amount !== 'number' || !Number.isFinite(amount) || isNaN(amount) || amount <= 0) {
			throw new Error('Invalid amount')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Нормализация userId
		const normalizedUserId = String(userId).trim();
		if (!mongoose.Types.ObjectId.isValid(normalizedUserId)) {
			throw new Error('Invalid user ID format')
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Атомарное начисление
		const result = await User.updateOne(
			{ _id: new mongoose.Types.ObjectId(normalizedUserId) },
			{ $inc: { pointsBalance: amount } }
		).exec()
		return result.modifiedCount > 0
	}

	async userExists(userId: string): Promise<boolean> {
		const user = await User.findById(userId).select('_id').exec()
		return !!user
	}
}

export const pointsRepository = new PointsRepository()

