/**
 * API endpoints для фида публикаций
 */
import express from 'express'
import { AuthenticatedRequest, authenticateToken, optionalAuthenticateToken } from '../middleware/auth'
import {
	getFeedRecommendations,
	saveRecommendation,
} from '../services/postsRecommendationsService'
import {
	recordView,
	hasUserViewedPost,
	getPostLikesMetadata,
	getPostCommentsCountMap,
} from '../services/postService'
import { rewardForView } from '../services/rewardsService'
import { transformPostsForFrontend } from '../utils/postTransform'
import { getPublicUsersMapByIds } from '../services/userLookupService'
import { parseLimit, parseCursor } from '../shared/utils/parsers'
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers'
import { logger } from '../shared/logger/logger'
import { postsReadRateLimiter } from '../middleware/rateLimiter'
import { appConfig } from '../shared/config/app.config'

const router = express.Router()

// Применяем мягкий rate limiter для чтения фида (обычное поведение пользователя)
router.use(postsReadRateLimiter(appConfig.rateLimit.postsReadMaxRequests, appConfig.rateLimit.postsReadWindowMs))

// GET /api/feed - получение фида с рекомендациями публикаций (доступен без авторизации)
router.get('/', optionalAuthenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = req.user?.userId || null
	const limit = parseLimit(req.query.limit, 10)
	const cursor = parseCursor(req.query.cursor)
	const postType = req.query.postType as 'media' | 'prompt' | 'scenario' | undefined

	const excludePostIdsRaw = req.query.excludePostIds
	const excludePostIds = Array.isArray(excludePostIdsRaw)
		? excludePostIdsRaw.map(id => String(id))
		: excludePostIdsRaw ? [String(excludePostIdsRaw)] : []

	// Запрашиваем больше постов, чтобы после фильтрации по медиа оставалось достаточно
	// Для media постов нужно больше, так как некоторые могут не иметь медиа
	const requestLimit = postType === 'media' ? limit * 3 : limit * 2
	
	const dbPosts = await getFeedRecommendations({ userId, limit: requestLimit, cursor, excludePostIds, postType })

	const protocol = req.protocol
	const host = req.get('host')
	const apiBaseUrl = `${protocol}://${host}`

	const postIds = dbPosts.map(post => String(post.id))
	const [userMap, likesMeta, commentsCountMeta] = await Promise.all([
		getPublicUsersMapByIds(dbPosts.map(post => post.created_by_user_id)),
		getPostLikesMetadata({ postIds, userId }),
		getPostCommentsCountMap({ postIds }),
	])

	const posts = transformPostsForFrontend(dbPosts, {
		baseUrl: apiBaseUrl,
		userMap,
		likesCountMap: likesMeta.likesCountMap,
		likedPostIds: likesMeta.likedPostIds,
		commentsCountMap: commentsCountMeta.commentsCountMap,
	})

	// Для media постов оставляем только те, у которых есть хотя бы одно медиа с валидным URL
	// Для prompt и scenario постов медиа не требуется
	const postsWithMedia = postType === 'media' 
		? posts.filter(post => {
			const hasMedia = post.media?.some(media => !!media.url && media.url.length > 0)
			if (!hasMedia) {
				logger.warn('Skipping media post without media', { postId: post.id })
			}
			return hasMedia
		})
		: posts // Для prompt и scenario постов не фильтруем по медиа

	// Берем только нужное количество постов
	const finalPosts = postsWithMedia.slice(0, limit)

	// Краткая сводка только если есть проблемы
	if (posts.length !== postsWithMedia.length) {
		logger.warn('Some posts filtered out', {
			total: posts.length,
			withMedia: postsWithMedia.length,
			filtered: posts.length - postsWithMedia.length
		})
	}

	// Сохраняем рекомендации для ML анализа только для авторизованных пользователей (не блокируем ответ)
	if (userId) {
		Promise.all(finalPosts.map(post => saveRecommendation({
			userId,
			postId: post.id,
			score: Math.random(), // TODO: ML score
			shownAt: new Date(),
		}))).catch(err => console.error('Error saving recommendations:', err))
	}

	// Используем timestamp (created_at) как курсор для правильной пагинации по дате
	// Это гарантирует, что мы не пропустим посты при пагинации
	// Берем минимальный timestamp из последнего поста (самый старый из возвращенных)
	const nextCursor = finalPosts.length > 0
		? new Date(finalPosts[finalPosts.length - 1].createdAt).getTime() // timestamp последнего поста
		: (dbPosts.length > 0 ? new Date(dbPosts[dbPosts.length - 1].created_at).getTime() : undefined)

	// Улучшенная логика hasMore - более оптимистичная, чтобы лента не заканчивалась рано:
	// 1. Если получили больше постов из БД, чем запросили - точно есть еще
	// 2. Если после фильтрации осталось больше постов, чем нужно - есть еще
	// 3. Если получили посты из БД (даже если они все отфильтровались) - возможно есть еще
	// 4. Если получили хотя бы один финальный пост - возможно есть еще
	// Важно: не ставим hasMore = false слишком рано, чтобы лента не заканчивалась
	// Это позволяет системе продолжать загрузку даже если текущая порция отфильтровалась
	const hasMore = dbPosts.length >= requestLimit 
		|| postsWithMedia.length > limit 
		|| (dbPosts.length > 0) // Если есть посты в БД (даже если отфильтровались), возможно есть еще

	successResponse(res, {
		posts: finalPosts,
		nextCursor,
		hasMore,
	})
}))

// POST /api/feed/view - регистрация просмотра публикации (начисление поинтов)
router.post('/view', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const { postId, viewDurationSeconds, isRandomFeed = true } = req.body
	const userId = requireAuth(req)

	if (!postId) {
		return res.status(400).json({ success: false, error: 'postId is required' })
	}

	const alreadyViewed = await hasUserViewedPost(postId, userId)

	// Регистрируем просмотр (игнорируем дубликаты)
	try {
		await recordView({
			postId,
			userId,
			viewDurationSeconds: viewDurationSeconds || 0,
			isRandomFeed,
		})
	} catch (error: any) {
		if (!error.message?.includes('duplicate') && !error.code?.includes('23505')) {
			throw error
		}
	}

	// Начисляем поинты только за первый просмотр случайных публикаций из фида
	const reward = (isRandomFeed && !alreadyViewed)
		? await rewardForView({
			userId,
			postId: String(postId),
			viewDuration: viewDurationSeconds || 0,
			isRandomFeed,
		})
		: null

	successResponse(res, {
		viewRecorded: true,
		pointsEarned: reward?.amount || 0,
		reward: reward ? { amount: reward.amount } : null,
	})
}))

export default router
