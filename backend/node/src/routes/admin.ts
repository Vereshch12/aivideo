/**
 * API endpoints для админ панели
 */
import express from 'express'
import { AdminAuthRequest, adminAuth, verifyAdminPassword } from '../middleware/adminAuth'
import { asyncHandler, successResponse } from '../shared/middleware/route.helpers'
import { logger } from '../shared/logger/logger'
import User from '../models/User'
import pool from '../db/postgres'
import { postRepository } from '../features/post/lib/repositories/post.repository'
import { deletePost } from '../services/postService'
import Transaction from '../models/Transaction'
import { pointsRepository } from '../features/points/lib/repositories/points.repository'
import mongoose from 'mongoose'
import { createGenerationTask } from '../services/contentGeneration'
import { savePost } from '../services/postService'
import axios from 'axios'
import { appConfig } from '../shared/config/app.config'
import { serializeCookie } from '../utils/cookie'
import fs from 'fs'
import path from 'path'
import { commentRepository } from '../features/comments/lib/repositories/comment.repository'
import { getPostComments } from '../services/commentsService'
import { validatePostId } from '../shared/utils/parsers'
import { NotFoundError } from '../shared/errors/app.error'

const router = express.Router()

/**
 * POST /api/admin/login - Вход в админ панель
 */
router.post(
	'/login',
	asyncHandler(async (req, res) => {
		const { password } = req.body

		if (!password) {
			return res.status(400).json({
				success: false,
				error: 'Password is required',
			})
		}

		if (verifyAdminPassword(password)) {
			// Устанавливаем сессионную cookie
			res.setHeader('Set-Cookie', [
				serializeCookie('admin_session', 'authenticated', {
					maxAge: 24 * 60 * 60, // 24 часа в секундах
				}),
			])

			successResponse(res, { authenticated: true })
		} else {
			res.status(401).json({
				success: false,
				error: 'Invalid password',
			})
		}
	})
)

/**
 * POST /api/admin/logout - Выход из админ панели
 */
router.post(
	'/logout',
	asyncHandler(async (req, res) => {
		res.setHeader('Set-Cookie', [
			serializeCookie('admin_session', '', { maxAge: 0, expires: new Date(0) }),
		])
		successResponse(res, { loggedOut: true })
	})
)

/**
 * GET /api/admin/users - Список всех пользователей
 */
router.get(
	'/users',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const { limit = '50', offset = '0', search = '' } = req.query
		const limitNum = parseInt(limit as string, 10) || 50
		const offsetNum = parseInt(offset as string, 10) || 0
		const searchQuery = (search as string) || ''

		try {
			let query: any = {}
			
			if (searchQuery) {
				query = {
					$or: [
						{ username: { $regex: searchQuery, $options: 'i' } },
						{ email: { $regex: searchQuery, $options: 'i' } },
					],
				}
			}

			const users = await User.find(query)
				.select('username email pointsBalance createdAt isActive bannedUntil banReason')
				.sort({ createdAt: -1 })
				.limit(limitNum)
				.skip(offsetNum)
				.lean()

			const total = await User.countDocuments(query)

			const now = new Date()
			successResponse(res, {
				users: users.map(u => {
					const bannedUntil = (u as any).bannedUntil
					// Пользователь забанен, если:
					// bannedUntil !== null && bannedUntil !== undefined && bannedUntil > now (бан, который еще не истек)
					// Если bannedUntil === null или bannedUntil === undefined, пользователь не забанен
					let isBanned = false
					let isPermanent = false
					
					if (bannedUntil !== undefined && bannedUntil !== null) {
						try {
							const banDate = new Date(bannedUntil)
							if (!isNaN(banDate.getTime())) {
								isBanned = banDate > now
								// Постоянный бан определяется как дата в далеком будущем (2099)
								isPermanent = banDate.getFullYear() >= 2099
							}
						} catch (e) {
							// Если не удалось создать Date, считаем что бан истек
							isBanned = false
						}
					}
					
					return {
						id: String(u._id),
						username: u.username,
						email: u.email,
						pointsBalance: u.pointsBalance || 0,
						createdAt: u.createdAt,
						isActive: u.isActive !== false,
						bannedUntil: bannedUntil !== undefined ? bannedUntil : null,
						banReason: (u as any).banReason || null,
						isBanned: isBanned,
					}
				}),
				total,
				hasMore: offsetNum + limitNum < total,
			})
		} catch (error) {
			logger.error('Error fetching users', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch users',
			})
		}
	})
)

/**
 * GET /api/admin/posts - Список всех постов
 */
router.get(
	'/posts',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const { limit = '50', offset = '0' } = req.query
		const limitNum = parseInt(limit as string, 10) || 50
		const offsetNum = parseInt(offset as string, 10) || 0

		try {
			const client = await pool.connect()
			try {
				const result = await client.query(
					`SELECT id, caption, description, post_type, created_by_user_id, created_at
					FROM posts
					ORDER BY created_at DESC
					LIMIT $1 OFFSET $2`,
					[limitNum, offsetNum]
				)

				const totalResult = await client.query('SELECT COUNT(*) as count FROM posts')
				const total = parseInt(totalResult.rows[0].count, 10)

				successResponse(res, {
					posts: result.rows.map(p => ({
						id: p.id,
						caption: p.caption,
						description: p.description,
						postType: p.post_type,
						createdByUserId: p.created_by_user_id,
						createdAt: p.created_at,
					})),
					total,
					hasMore: offsetNum + limitNum < total,
				})
			} finally {
				client.release()
			}
		} catch (error) {
			logger.error('Error fetching posts', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch posts',
			})
		}
	})
)

/**
 * DELETE /api/admin/posts/:postId - Удаление поста (модерация)
 */
router.delete(
	'/posts/:postId',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const postId = String(req.params.postId)

		if (!postId || isNaN(parseInt(postId, 10))) {
			return res.status(400).json({
				success: false,
				error: 'Invalid postId',
			})
		}

		try {
			// Получаем пост для удаления медиа файлов
			const post = await postRepository.findById(parseInt(postId, 10))
			
			if (!post) {
				return res.status(404).json({
					success: false,
					error: 'Post not found',
				})
			}

			// Удаляем пост (используем системный userId для админа)
			// Для админа разрешаем удаление любого поста
			const client = await pool.connect()
			try {
				await client.query('BEGIN')

				// Удаляем медиа файлы
				if (post.media && post.media.length > 0) {
					for (const media of post.media) {
						try {
							const urlParts = media.media_url.split('/')
							const filename = urlParts[urlParts.length - 1]
							
							if (filename) {
								const mediaPath = path.join(process.cwd(), 'uploads', 'media_posts', filename)
								if (fs.existsSync(mediaPath)) {
									fs.unlinkSync(mediaPath)
								}
							}
						} catch (fileError: any) {
							logger.warn('Failed to delete media file', {
								mediaUrl: media.media_url,
								error: fileError.message,
							})
						}
					}
				}

				// Удаляем пост из БД (CASCADE удалит связанные записи)
				await client.query('DELETE FROM posts WHERE id = $1', [parseInt(postId, 10)])

				await client.query('COMMIT')
			} catch (error) {
				await client.query('ROLLBACK')
				throw error
			} finally {
				client.release()
			}

			successResponse(res, { message: 'Post deleted successfully' })
		} catch (error) {
			logger.error('Error deleting post', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to delete post',
			})
		}
	})
)

/**
 * POST /api/admin/users/points - Начисление points пользователям
 */
router.post(
	'/users/points',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		// КРИТИЧЕСКАЯ ЗАЩИТА: Строгая валидация входных данных
		const { userIds, amount, message } = req.body

		if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
			return res.status(400).json({
				success: false,
				error: 'User IDs array is required',
			})
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Ограничение количества пользователей за раз
		if (userIds.length > 100) {
			return res.status(400).json({
				success: false,
				error: 'Maximum 100 users per request',
			})
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация amount
		if (!amount || typeof amount !== 'number' || !Number.isFinite(amount) || isNaN(amount)) {
			return res.status(400).json({
				success: false,
				error: 'Valid amount is required',
			})
		}

		if (amount <= 0) {
			return res.status(400).json({
				success: false,
				error: 'Amount must be positive',
			})
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Максимальная сумма начисления за раз
		if (amount > 100000) {
			return res.status(400).json({
				success: false,
				error: 'Amount exceeds maximum limit of 100,000 points per user',
			})
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Валидация всех userIds
		for (const userId of userIds) {
			if (!userId || typeof userId !== 'string' || userId.trim().length === 0) {
				return res.status(400).json({
					success: false,
					error: 'All user IDs must be valid strings',
				})
			}
			if (!mongoose.Types.ObjectId.isValid(userId)) {
				return res.status(400).json({
					success: false,
					error: `Invalid user ID format: ${userId}`,
				})
			}
		}

		// КРИТИЧЕСКАЯ ЗАЩИТА: Логирование админской операции
		logger.info('🔐 Admin points award initiated', {
			userIdsCount: userIds.length,
			amount,
			message,
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});

		try {
			const results = []
			const errors = []

			for (const userId of userIds) {
				try {
					// КРИТИЧЕСКАЯ ЗАЩИТА: Нормализация userId
					const normalizedUserId = String(userId).trim();
					if (!mongoose.Types.ObjectId.isValid(normalizedUserId)) {
						errors.push({ userId, error: 'Invalid user ID format' })
						continue
					}

					const user = await User.findById(normalizedUserId).exec()
					if (!user) {
						errors.push({ userId: normalizedUserId, error: 'User not found' })
						continue
					}

					// КРИТИЧЕСКАЯ ЗАЩИТА: Используем атомарное начисление через pointsRepository
					const credited = await pointsRepository.creditPoints(normalizedUserId, amount);
					if (!credited) {
						errors.push({ userId: normalizedUserId, error: 'Failed to credit points' })
						continue
					}

					// Создаем транзакцию
					const transaction = new Transaction({
						fromUserId: new mongoose.Types.ObjectId(normalizedUserId),
						toUserId: new mongoose.Types.ObjectId(normalizedUserId),
						amount,
						type: 'reward',
						status: 'completed',
						metadata: {
							message: message || 'Admin bonus',
							system: true,
							adminAward: true,
						},
						completedAt: new Date(),
					})
					await transaction.save()

					// Логирование успешного начисления
					logger.info('✅ Admin points award completed', {
						userId: normalizedUserId,
						amount,
						transactionId: transaction._id?.toString(),
					});

					results.push({ userId: normalizedUserId, success: true })
				} catch (error: any) {
					errors.push({ userId, error: error.message })
				}
			}

			successResponse(res, {
				results,
				errors: errors.length > 0 ? errors : undefined,
			})
		} catch (error) {
			logger.error('Error adding points', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to add points',
			})
		}
	})
)

/**
 * POST /api/admin/users/ban - Блокировка пользователей
 */
router.post(
	'/users/ban',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const { userIds, banDays, isPermanent, reason } = req.body

		if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
			return res.status(400).json({
				success: false,
				error: 'User IDs array is required',
			})
		}

		if (!isPermanent && (!banDays || typeof banDays !== 'number' || banDays <= 0)) {
			return res.status(400).json({
				success: false,
				error: 'Valid ban days is required (or set isPermanent to true)',
			})
		}

		try {
			const results = []
			const errors = []

			// Вычисляем дату окончания бана
			let bannedUntil: Date | null = null
			if (isPermanent) {
				// Для постоянного бана используем дату в далеком будущем (2099-12-31)
				bannedUntil = new Date('2099-12-31T23:59:59.999Z')
			} else {
				const banDate = new Date()
				banDate.setDate(banDate.getDate() + banDays)
				bannedUntil = banDate
			}

			for (const userId of userIds) {
				try {
					const user = await User.findById(userId).exec()
					if (!user) {
						errors.push({ userId, error: 'User not found' })
						continue
					}

					// Обновляем пользователя
					await User.updateOne(
						{ _id: userId },
						{
							$set: {
								bannedUntil: bannedUntil,
								banReason: reason || 'No reason provided',
								bannedBy: 'admin', // Можно добавить ID админа если нужно
							},
						}
					).exec()

					results.push({ userId, success: true, bannedUntil, isPermanent })
				} catch (error: any) {
					errors.push({ userId, error: error.message })
				}
			}

			successResponse(res, {
				results,
				errors: errors.length > 0 ? errors : undefined,
			})
		} catch (error) {
			logger.error('Error banning users', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to ban users',
			})
		}
	})
)

/**
 * POST /api/admin/users/unban - Разблокировка пользователей
 */
router.post(
	'/users/unban',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const { userIds } = req.body

		if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
			return res.status(400).json({
				success: false,
				error: 'User IDs array is required',
			})
		}

		try {
			const results = []
			const errors = []

			for (const userId of userIds) {
				try {
					const user = await User.findById(userId).exec()
					if (!user) {
						errors.push({ userId, error: 'User not found' })
						continue
					}

					// Разбаниваем пользователя - удаляем поля бана (чтобы они стали undefined)
					await User.updateOne(
						{ _id: userId },
						{
							$unset: {
								bannedUntil: '',
								banReason: '',
								bannedBy: '',
							},
						}
					).exec()

					// Проверяем, что поле действительно удалено
					const unbanUser = await User.findById(userId).select('bannedUntil').lean()
					logger.info('User unban check', { 
						userId, 
						bannedUntil: (unbanUser as any)?.bannedUntil,
						bannedUntilType: typeof (unbanUser as any)?.bannedUntil,
						bannedUntilUndefined: (unbanUser as any)?.bannedUntil === undefined,
					})

					results.push({ userId, success: true })
				} catch (error: any) {
					errors.push({ userId, error: error.message })
				}
			}

			successResponse(res, {
				results,
				errors: errors.length > 0 ? errors : undefined,
			})
		} catch (error) {
			logger.error('Error unbanning users', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to unban users',
			})
		}
	})
)

/**
 * GET /api/admin/posts/:postId/comments - Получение комментариев к посту
 */
router.get(
	'/posts/:postId/comments',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const postId = validatePostId(req.params.postId)
		
		try {
			const comments = await getPostComments(postId)
			successResponse(res, {
				comments: comments.map(c => ({
					id: String(c.id),
					postId: String(c.postId),
					userId: c.userId,
					text: c.text,
					createdAt: c.createdAt.toISOString(),
					updatedAt: c.updatedAt.toISOString(),
					user: c.user,
				})),
			})
		} catch (error) {
			logger.error('Error fetching comments', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to fetch comments',
			})
		}
	})
)

/**
 * DELETE /api/admin/comments/:commentId - Удаление комментария админом
 */
router.delete(
	'/comments/:commentId',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const commentId = validatePostId(req.params.commentId)
		
		try {
			const deleted = await commentRepository.deleteById(commentId)
			if (!deleted) {
				throw new NotFoundError('Comment not found')
			}
			successResponse(res, { message: 'Comment deleted successfully' })
		} catch (error: any) {
			if (error instanceof NotFoundError) {
				return res.status(404).json({
					success: false,
					error: error.message,
				})
			}
			logger.error('Error deleting comment', error as Error)
			res.status(500).json({
				success: false,
				error: 'Failed to delete comment',
			})
		}
	})
)

// Глобальное состояние очереди генерации
interface GenerationQueueItem {
	id: string
	prompt: string
	sceneCount: number
	llmModel: string
	videoModel: string
	duration: number
	status: 'pending' | 'processing' | 'completed' | 'failed'
	createdAt: Date
	error?: string
	taskId?: string // ID задачи генерации для отслеживания
}

let generationQueue: GenerationQueueItem[] = []
let isGenerationPaused = false
let isGenerationProcessing = false

/**
 * GET /api/admin/generation/queue - Получение очереди генерации
 */
router.get(
	'/generation/queue',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		successResponse(res, {
			queue: generationQueue,
			isPaused: isGenerationPaused,
			isProcessing: isGenerationProcessing,
		})
	})
)

/**
 * POST /api/admin/generation/queue - Добавление промпта в очередь
 */
router.post(
	'/generation/queue',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const { prompt, sceneCount, llmModel, videoModel, duration } = req.body

		if (!prompt || !prompt.trim()) {
			return res.status(400).json({
				success: false,
				error: 'Prompt is required',
			})
		}

		const scenes = sceneCount || 4
		if (typeof scenes !== 'number' || scenes < 1 || scenes > 10) {
			return res.status(400).json({
				success: false,
				error: 'Scene count must be between 1 and 10',
			})
		}

		// Валидация моделей
		const validLlmModels = ['local', 'llm-base', 'llm-pro', 'llm-ultra']
		const llm = llmModel || 'llm-pro'
		if (!validLlmModels.includes(llm)) {
			return res.status(400).json({
				success: false,
				error: `Invalid LLM model. Supported: ${validLlmModels.join(', ')}`,
			})
		}

		const validVideoModels = ['text-to-video-base', 'text-to-video-pro', 'kling', 'sora']
		const video = videoModel || 'text-to-video-pro'
		if (!validVideoModels.includes(video)) {
			return res.status(400).json({
				success: false,
				error: `Invalid video model. Supported: ${validVideoModels.join(', ')}`,
			})
		}

		// Определяем длительность по умолчанию на основе модели
		let defaultDuration = 8 // По умолчанию для pro модели
		if (video === 'text-to-video-base' || video === 'kling') {
			defaultDuration = 10 // Для base модели
		}

		const sceneDuration = duration || defaultDuration

		// Валидация длительности в зависимости от модели
		if (video === 'text-to-video-base' || video === 'kling') {
			const validDurations = [5, 10]
			if (!validDurations.includes(sceneDuration)) {
				return res.status(400).json({
					success: false,
					error: `Duration must be 5 or 10 seconds for ${video} model`,
				})
			}
		} else if (video === 'text-to-video-pro' || video === 'sora') {
			const validDurations = [4, 8, 12]
			if (!validDurations.includes(sceneDuration)) {
				return res.status(400).json({
					success: false,
					error: `Duration must be 4, 8, or 12 seconds for ${video} model`,
				})
			}
		}

		const queueItem: GenerationQueueItem = {
			id: `queue_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
			prompt: prompt.trim(),
			sceneCount: scenes,
			llmModel: llm,
			videoModel: video,
			duration: sceneDuration,
			status: 'pending',
			createdAt: new Date(),
		}

		generationQueue.push(queueItem)

		// Запускаем обработку очереди если не на паузе
		if (!isGenerationPaused && !isGenerationProcessing) {
			processGenerationQueue().catch(error => {
				logger.error('Error processing generation queue', error as Error)
			})
		}

		successResponse(res, { queueItem })
	})
)

/**
 * POST /api/admin/generation/pause - Пауза генерации
 */
router.post(
	'/generation/pause',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		isGenerationPaused = true
		successResponse(res, { paused: true })
	})
)

/**
 * POST /api/admin/generation/resume - Возобновление генерации
 */
router.post(
	'/generation/resume',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		isGenerationPaused = false
		
		// Запускаем обработку очереди если есть элементы
		if (!isGenerationProcessing && generationQueue.some(item => item.status === 'pending')) {
			processGenerationQueue().catch(error => {
				logger.error('Error processing generation queue', error as Error)
			})
		}

		successResponse(res, { resumed: true })
	})
)

/**
 * DELETE /api/admin/generation/queue/:itemId - Отмена задачи генерации
 */
router.delete(
	'/generation/queue/:itemId',
	adminAuth,
	asyncHandler(async (req: AdminAuthRequest, res) => {
		const itemId = req.params.itemId

		const queueItem = generationQueue.find(item => item.id === itemId)
		if (!queueItem) {
			return res.status(404).json({
				success: false,
				error: 'Queue item not found',
			})
		}

		// Можно удалить только задачи в ожидании (pending)
		if (queueItem.status === 'pending') {
			// Удаляем задачу из очереди если она еще не начата
			generationQueue = generationQueue.filter(item => item.id !== itemId)
		} else if (queueItem.status === 'processing') {
			// Нельзя удалить задачу, которая уже генерируется
			return res.status(400).json({
				success: false,
				error: 'Cannot delete task that is currently being generated',
			})
		} else {
			// Нельзя удалить завершенные или проваленные задачи
			return res.status(400).json({
				success: false,
				error: 'Cannot delete completed or failed task',
			})
		}

		successResponse(res, { message: 'Task cancelled successfully' })
	})
)

/**
 * Обработка очереди генерации
 */
async function processGenerationQueue() {
	if (isGenerationProcessing || isGenerationPaused) {
		return
	}

	const pendingItem = generationQueue.find(item => item.status === 'pending')
	if (!pendingItem) {
		return
	}

	isGenerationProcessing = true
	pendingItem.status = 'processing'

	try {
		// Получаем админский аккаунт
		// Создаем или находим админский аккаунт
		let adminUser = await User.findOne({ email: 'admin@system' }).exec()
		if (!adminUser) {
			// Создаем системный админский аккаунт с суперсложным паролем
			const bcrypt = await import('bcryptjs')
			// Генерируем очень сложный случайный пароль: 64 символа с буквами, цифрами и спецсимволами
			const crypto = await import('crypto')
			const randomPassword = crypto.randomBytes(48).toString('base64') + crypto.randomBytes(16).toString('hex')
			const passwordHash = await bcrypt.default.hash(randomPassword, 12) // Увеличиваем rounds для большей безопасности
			adminUser = await User.create({
				username: 'robingood',
				email: 'admin@system',
				passwordHash,
				pointsBalance: 999999,
			})
			logger.warn('System admin user created with secure password. Password is stored in logs on first creation only.')
			// Логируем пароль только при первом создании (только для администратора системы)
			logger.info('System admin password (save this securely):', { password: randomPassword })
		}

		const adminUserId = String(adminUser._id)

		// Генерируем контент (сценарий -> продукты -> видео -> публикация)
		logger.info('Starting admin generation', { 
			prompt: pendingItem.prompt, 
			sceneCount: pendingItem.sceneCount,
			llmModel: pendingItem.llmModel,
			videoModel: pendingItem.videoModel,
			duration: pendingItem.duration,
		})

		// Маппинг моделей для обратной совместимости
		let llmModel = pendingItem.llmModel
		let videoModel = pendingItem.videoModel

		// Преобразуем legacy имена моделей
		if (videoModel === 'sora') {
			videoModel = 'text-to-video-pro'
		}
		if (videoModel === 'kling') {
			videoModel = 'text-to-video-base'
		}

		// 1. Генерируем сценарий и видео
		const generationResult = await createGenerationTask({
			userId: adminUserId,
			prompt: pendingItem.prompt,
			llm_model: llmModel,
			video_model: videoModel,
			parameters: {
				sceneCount: pendingItem.sceneCount,
				durationPerScene: pendingItem.duration,
			},
			preferLocal: false,
		})

		// Сохраняем taskId для отслеживания
		pendingItem.taskId = generationResult.taskId

		// Ожидаем завершения генерации через polling
		const { getTaskStatus } = await import('../services/contentGeneration')
		const maxPollingAttempts = 1200 // 20 минут (1200 * 1 секунда)
		let pollingAttempts = 0
		let taskCompleted = false

		while (!taskCompleted && pollingAttempts < maxPollingAttempts) {
			// Проверяем, не отменена ли задача
			const currentItem = generationQueue.find(item => item.id === pendingItem.id)
			if (!currentItem || currentItem.status === 'failed') {
				logger.info('Generation task cancelled')
				return
			}

			// Проверяем статус задачи
			const taskStatus = await getTaskStatus(generationResult.taskId)
			
			if (taskStatus.status === 'completed' && taskStatus.result) {
				taskCompleted = true
				
				// Автоматически публикуем пост после завершения генерации
				try {
					const { savePost } = await import('../services/postService')
					
					const result = taskStatus.result
					const savedMedia = result.savedMedia || []
					
					// Формируем описание из сценария если есть
					let description = null
					if (result.script && Array.isArray(result.script) && result.script.length > 0) {
						description = result.script
							.map((scene: any) => scene.description || '')
							.filter((desc: string) => desc)
							.join('\n\n')
					}

					// Сохраняем пост
					const post = await savePost({
						caption: pendingItem.prompt,
						description: description || pendingItem.prompt,
						postType: 'scenario',
						createdByUserId: adminUserId,
						originalPrompt: pendingItem.prompt,
						originalScenario: result.script || null,
						productAssociations: result.productAssociations || [],
						media: savedMedia.map((media: any, index: number) => ({
							mediaType: media.mediaType || 'video',
							mediaUrl: media.mediaUrl || media.url || '',
							thumbnailUrl: media.thumbnailUrl || media.mediaUrl || media.url || '',
							orderIndex: media.orderIndex ?? index,
							durationSeconds: media.durationSeconds,
							fileSizeBytes: media.fileSizeBytes,
							width: media.width,
							height: media.height,
							fps: media.fps,
						})),
					})

					logger.info('Admin post automatically published', {
						postId: post.id,
						prompt: pendingItem.prompt,
						mediaCount: savedMedia.length,
					})

					pendingItem.status = 'completed'
				} catch (publishError: any) {
					logger.error('Error publishing admin post', publishError as Error)
					pendingItem.status = 'failed'
					pendingItem.error = `Generation completed but failed to publish: ${publishError.message}`
				}
			} else if (taskStatus.status === 'failed') {
				pendingItem.status = 'failed'
				pendingItem.error = taskStatus.error || 'Generation failed'
				taskCompleted = true
			} else {
				// Ожидаем 1 секунду перед следующей проверкой
				await new Promise(resolve => setTimeout(resolve, 1000))
				pollingAttempts++
			}
		}

		// Если превышен лимит попыток
		if (!taskCompleted) {
			pendingItem.status = 'failed'
			pendingItem.error = 'Generation timeout'
		}
	} catch (error: any) {
		logger.error('Error processing generation queue item', error as Error)
		pendingItem.status = 'failed'
		pendingItem.error = error.message
	} finally {
		isGenerationProcessing = false

		// Если не на паузе, обрабатываем следующий элемент
		if (!isGenerationPaused) {
			processGenerationQueue().catch(error => {
				logger.error('Error processing generation queue', error as Error)
			})
		}
	}
}

export default router

