import express from 'express'
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth'
import { getUserProfileByUsername, searchUsersByUsername } from '../services/userService'
import {
	followUserByUsername,
	getFollowersList,
	getFollowingList,
	unfollowUserByUsername,
} from '../services/subscriptionService'
import { parseLimit, parseOffset, parseCursor } from '../shared/utils/parsers'
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers'
import { ValidationError, NotFoundError } from '../shared/errors/app.error'
import { postsReadRateLimiter } from '../middleware/rateLimiter'
import { appConfig } from '../shared/config/app.config'
import { handleSubscriptionError } from '../shared/middleware/subscription-error.middleware'
import { getUserPosts, getPostLikesMetadata, getPostCommentsCountMap } from '../services/postService'
import { getPublicUsersMapByIds } from '../services/userLookupService'
import { transformPostsForFrontend } from '../utils/postTransform'
import { userRepository } from '../features/user/lib/repositories/user.repository'
import { logger } from '../shared/logger/logger'

const router = express.Router()

// GET /api/users/search?query=...&limit=10
router.get('/search', authenticateToken, asyncHandler(async (req, res) => {
	const { query, limit } = req.query
	const q = typeof query === 'string' && query.trim() ? query.trim() : ''
	const lim = typeof limit === 'string' && !Number.isNaN(Number(limit))
		? Math.min(Math.max(parseInt(limit, 10), 1), 20)
		: 10

	if (!q) return successResponse(res, { users: [] })

	const users = await searchUsersByUsername(q, lim)
	successResponse(res, { users })
}))

// POST /api/users/:username/follow - подписка на пользователя
router.post('/:username/follow', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res, next) => {
	try {
		const viewerId = requireAuth(req)
		const result = await followUserByUsername(viewerId, String(req.params.username))
		successResponse(res, {
			status: result.created ? 'followed' : 'already-following',
			targetUserId: result.targetUserId,
			followersCount: result.followersCount,
		})
	} catch (error) {
		return handleSubscriptionError(error, res, next)
	}
}))

// DELETE /api/users/:username/follow - отписка от пользователя
router.delete('/:username/follow', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res, next) => {
	try {
		const viewerId = requireAuth(req)
		const result = await unfollowUserByUsername(viewerId, String(req.params.username))
		successResponse(res, {
			status: result.removed ? 'unfollowed' : 'not-following',
			targetUserId: result.targetUserId,
			followersCount: result.followersCount,
		})
	} catch (error) {
		return handleSubscriptionError(error, res, next)
	}
}))

// GET /api/users/:username/followers - список подписчиков
router.get('/:username/followers', authenticateToken, asyncHandler(async (req, res, next) => {
	try {
		const list = await getFollowersList(String(req.params.username), {
			limit: parseLimit(req.query.limit),
			offset: parseOffset(req.query.offset),
		})
		successResponse(res, { total: list.total, items: list.items })
	} catch (error) {
		return handleSubscriptionError(error, res, next)
	}
}))

// GET /api/users/:username/following - список подписок
router.get('/:username/following', authenticateToken, asyncHandler(async (req, res, next) => {
	try {
		const list = await getFollowingList(String(req.params.username), {
			limit: parseLimit(req.query.limit),
			offset: parseOffset(req.query.offset),
		})
		successResponse(res, { total: list.total, items: list.items })
	} catch (error) {
		return handleSubscriptionError(error, res, next)
	}
}))

// GET /api/users/:username - публичный профиль пользователя
// Применяем мягкий rate limiter для чтения профилей (обычное поведение пользователя)
router.get('/:username', 
	postsReadRateLimiter(appConfig.rateLimit.postsReadMaxRequests, appConfig.rateLimit.postsReadWindowMs),
	authenticateToken, 
	asyncHandler(async (req: AuthenticatedRequest, res) => {
	const username = String(req.params.username)
	if (!username) throw new ValidationError('Username is required')

	const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 8
	const cursor = parseCursor(req.query.cursor)
	const postType = req.query.postType as 'media' | 'prompt' | 'scenario' | undefined
	
	// Если есть cursor или postType, возвращаем только посты с пагинацией
	if (cursor !== undefined || postType) {
		const rawUser = await userRepository.findByUsername(username.trim())
		if (!rawUser) throw new NotFoundError('User profile not found')
		
		const userId = String(rawUser._id)
		const dbPosts = await getUserPosts(userId, limit, cursor, postType)
		
		const postIds = dbPosts.map(post => String(post.id))
		const [likesMeta, commentsCountMeta, userMap] = await Promise.all([
			getPostLikesMetadata({ postIds, userId: req.user?.userId }),
			getPostCommentsCountMap({ postIds }),
			getPublicUsersMapByIds([userId]),
		])
		
		const protocol = req.protocol
		const host = req.get('host')
		const apiBaseUrl = `${protocol}://${host}`
		
		const posts = transformPostsForFrontend(dbPosts, {
			baseUrl: apiBaseUrl,
			userMap,
			likesCountMap: likesMeta.likesCountMap,
			likedPostIds: likesMeta.likedPostIds,
			commentsCountMap: commentsCountMeta.commentsCountMap,
		})
		
		// transformPostsForFrontend уже фильтрует посты без медиа, но для надежности оставляем дополнительную проверку
		const filteredPosts = postType === 'media' 
			? posts.filter(post => {
				const hasValidMedia = post.media && post.media.length > 0 && 
					post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
				if (!hasValidMedia) {
					logger.warn('Media post without valid media detected in /api/users/:username (should be filtered already)', { postId: post.id });
				}
				return hasValidMedia;
			})
			: posts;
		
		const nextCursor = filteredPosts.length > 0 
			? Math.min(...filteredPosts.map(p => typeof p.id === 'string' ? parseInt(p.id, 10) : p.id).filter(id => !isNaN(id)))
			: undefined
		
		return successResponse(res, {
			posts: filteredPosts,
			nextCursor,
			hasMore: filteredPosts.length === limit,
		})
	}

	const protocol = req.protocol
	const host = req.get('host')
	const apiBaseUrl = `${protocol}://${host}`

	const profile = await getUserProfileByUsername(String(username), {
		postLimit: Number.isFinite(limit) && limit > 0 ? limit : 8,
		baseUrl: apiBaseUrl,
		viewerId: req.user?.userId,
	})

	if (!profile) throw new NotFoundError('User profile not found')
	successResponse(res, profile)
}))

export default router

