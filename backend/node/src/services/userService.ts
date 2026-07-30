import { PublicUserSummary } from '../types/common'
import { getUserPosts, getUserPostStats, getPostLikesMetadata, getPostCommentsCountMap } from './postService'
import { transformPostsForFrontend } from '../utils/postTransform'
import { userRepository } from '../features/user/lib/repositories/user.repository'
import { subscriptionRepository } from '../features/subscription/lib/repositories/subscription.repository'
import { getRelationshipSummary, RelationshipSummary } from './subscriptionService'

export interface UserProfileStats {
	postCount: number
	totalViews: number
	lastPostAt: string | null
}

export interface PublicUserProfile extends PublicUserSummary {
	joinedAt?: string
	isActive?: boolean
}

export interface UserProfilePayload {
	user: PublicUserProfile
	stats: UserProfileStats
	posts: any[]
	relationships: RelationshipSummary
}

export interface UserSearchResult extends PublicUserSummary {}

/**
 * Поиск пользователей по префиксу имени (для автодополнения)
 */
export const searchUsersByUsername = async (
	query: string,
	limit = 10
): Promise<UserSearchResult[]> => {
	const users = await userRepository.searchByUsername(query, limit)
	return users.map(u => userRepository.toPublicUserSummary(u))
}

type GetProfileOpts = {
	postLimit?: number
	baseUrl?: string
	viewerId?: string
}

export const getUserProfileByUsername = async (
	username: string,
	opts: GetProfileOpts = {}
): Promise<UserProfilePayload | null> => {
	if (!username) {
		return null
	}

	const trimmedUsername = username.trim()
	const rawUser = await userRepository.findByUsername(trimmedUsername)

	if (!rawUser) {
		return null
	}

	const userId = String(rawUser._id)
	const [postsFromDb, stats, relationships] = await Promise.all([
		getUserPosts(userId, opts.postLimit ?? 12, undefined, undefined),
		getUserPostStats(userId),
		getRelationshipSummary(userId, typeof opts.viewerId === 'string' ? opts.viewerId : undefined),
	])

	const userDoc = {
		_id: rawUser._id,
		username: rawUser.username,
		pointsBalance: rawUser.pointsBalance,
		reputation: rawUser.reputation,
		createdAt: rawUser.createdAt,
		isActive: rawUser.isActive,
		avatarUrl: (rawUser as any).avatarUrl,
	}
	const userSummary = userRepository.toPublicUserSummary(userDoc)

	const protocol = opts.baseUrl?.split('://')[0] || 'http'
	const host = opts.baseUrl?.split('://')[1]?.split('/')[0] || 'localhost:3000'
	const apiBaseUrl = `${protocol}://${host}`

	const postIds = postsFromDb.map(post => String(post.id))
	const [likesMeta, commentsCountMeta] = await Promise.all([
		getPostLikesMetadata({ postIds, userId: opts.viewerId || null }),
		getPostCommentsCountMap({ postIds }),
	])

	const posts = transformPostsForFrontend(postsFromDb, {
		baseUrl: apiBaseUrl,
		userMap: { [userId]: userSummary },
		likesCountMap: likesMeta.likesCountMap,
		likedPostIds: likesMeta.likedPostIds,
		commentsCountMap: commentsCountMeta.commentsCountMap,
	})

	// transformPostsForFrontend уже фильтрует посты без медиа, но для надежности оставляем дополнительную проверку
	const filteredPosts = posts.filter(post => {
			// Для media постов требуем наличие медиа с валидным URL
		if (!post.postType || post.postType === 'media') {
			const hasValidMedia = post.media && post.media.length > 0 && 
				post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
			return hasValidMedia;
		}
		// Для prompt и scenario постов медиа не требуется
		return true;
	});

	return {
		user: {
			...userSummary,
			joinedAt: userSummary.createdAt,
			isActive: userDoc.isActive,
		},
		stats,
		posts: filteredPosts,
		relationships,
	}
}

