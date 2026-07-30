/**
 * API endpoints для поиска
 * Поддерживает поиск по видео, пользователям, промтам и сценариям
 */
import express from 'express'
import { AuthenticatedRequest, authenticateToken, optionalAuthenticateToken } from '../middleware/auth'
import { searchAll, searchVideosOnly } from '../services/searchService'
import { asyncHandler, successResponse } from '../shared/middleware/route.helpers'
import { transformPostsForFrontend } from '../utils/postTransform'
import { getPublicUsersMapByIds } from '../services/userLookupService'
import { getPostLikesMetadata, getPostCommentsCountMap } from '../services/postService'
import { logger } from '../shared/logger/logger'

const router = express.Router()

/**
 * GET /api/search?query=...&limit=20
 * Полнотекстовый поиск по всем типам контента
 * Возвращает результаты в разных вкладках: videos, users, prompts, scenarios
 * Доступен без авторизации
 */
router.get('/', optionalAuthenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const { query, limit } = req.query
	const searchQuery = typeof query === 'string' ? query.trim() : ''
	const searchLimit = typeof limit === 'string' && !Number.isNaN(Number(limit))
		? Math.min(Math.max(parseInt(limit, 10), 1), 50)
		: 20

	if (!searchQuery) {
		return successResponse(res, {
			videos: [],
			users: [],
			prompts: [],
			scenarios: [],
		})
	}

	logger.info('Search request', {
		query: searchQuery,
		limit: searchLimit,
		userId: req.user?.userId,
	})

	const results = await searchAll({
		query: searchQuery,
		limit: searchLimit,
	})

	// Трансформируем видео для фронтенда
	const protocol = req.protocol
	const host = req.get('host')
	const apiBaseUrl = `${protocol}://${host}`

	const videoPostIds = results.videos.map(post => String(post.id))
	const [userMap, likesMeta, commentsCountMeta] = await Promise.all([
		getPublicUsersMapByIds(results.videos.map(post => post.created_by_user_id)),
		getPostLikesMetadata({ postIds: videoPostIds, userId: req.user?.userId || null }),
		getPostCommentsCountMap({ postIds: videoPostIds }),
	])

	const transformedVideos = transformPostsForFrontend(results.videos, {
		baseUrl: apiBaseUrl,
		userMap,
		likesCountMap: likesMeta.likesCountMap,
		likedPostIds: likesMeta.likedPostIds,
		commentsCountMap: commentsCountMeta.commentsCountMap,
	})

	// Трансформируем промты и сценарии (без медиа, но с метаданными)
	const promptPostIds = results.prompts.map(post => String(post.id))
	const scenarioPostIds = results.scenarios.map(post => String(post.id))
	const allPostIds = [...promptPostIds, ...scenarioPostIds]

	const [promptUserMap, scenarioUserMap, allLikesMeta] = await Promise.all([
		getPublicUsersMapByIds(results.prompts.map(post => post.created_by_user_id)),
		getPublicUsersMapByIds(results.scenarios.map(post => post.created_by_user_id)),
		getPostLikesMetadata({ postIds: allPostIds, userId: req.user?.userId || null }),
	])

	const transformedPrompts = transformPostsForFrontend(results.prompts, {
		baseUrl: apiBaseUrl,
		userMap: promptUserMap,
		likesCountMap: allLikesMeta.likesCountMap,
		likedPostIds: allLikesMeta.likedPostIds,
	})

	const transformedScenarios = transformPostsForFrontend(results.scenarios, {
		baseUrl: apiBaseUrl,
		userMap: scenarioUserMap,
		likesCountMap: allLikesMeta.likesCountMap,
		likedPostIds: allLikesMeta.likedPostIds,
	})

	successResponse(res, {
		videos: transformedVideos,
		users: results.users,
		prompts: transformedPrompts,
		scenarios: transformedScenarios,
	})
}))

/**
 * GET /api/search/videos?query=...&limit=20
 * Поиск только видео
 * Доступен без авторизации
 */
router.get('/videos', optionalAuthenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const { query, limit } = req.query
	const searchQuery = typeof query === 'string' ? query.trim() : ''
	const searchLimit = typeof limit === 'string' && !Number.isNaN(Number(limit))
		? Math.min(Math.max(parseInt(limit, 10), 1), 50)
		: 20

	if (!searchQuery) {
		return successResponse(res, { posts: [] })
	}

	const videos = await searchVideosOnly({
		query: searchQuery,
		limit: searchLimit,
	})

	// Трансформируем для фронтенда
	const protocol = req.protocol
	const host = req.get('host')
	const apiBaseUrl = `${protocol}://${host}`

	const postIds = videos.map(post => String(post.id))
	const [userMap, likesMeta, commentsCountMeta] = await Promise.all([
		getPublicUsersMapByIds(videos.map(post => post.created_by_user_id)),
		getPostLikesMetadata({ postIds, userId: req.user?.userId || null }),
		getPostCommentsCountMap({ postIds }),
	])

	const transformedPosts = transformPostsForFrontend(videos, {
		baseUrl: apiBaseUrl,
		userMap,
		likesCountMap: likesMeta.likesCountMap,
		likedPostIds: likesMeta.likedPostIds,
		commentsCountMap: commentsCountMeta.commentsCountMap,
	})

	successResponse(res, { posts: transformedPosts })
}))

export default router

