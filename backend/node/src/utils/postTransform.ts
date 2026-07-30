import { PublicUserSummary } from '../types/common'
import type { PostWithMedia, PostMedia } from '../features/post/lib/repositories/post.repository'
import { logger } from '../shared/logger/logger'

/**
 * Утилиты для преобразования данных публикаций из БД в формат для фронтенда
 */

type TransformOptions = {
	baseUrl?: string
	userMap?: Record<string, PublicUserSummary>
	likesCountMap?: Record<string, number>
	likedPostIds?: Set<string>
	commentsCountMap?: Record<string, number>
}

/**
 * Преобразует медиа из БД в формат для фронтенда
 */
const transformMediaForFrontend = (
	dbMedia: PostMedia,
	options: TransformOptions = {}
) => {
	const apiBaseUrl =
		options.baseUrl || process.env.API_BASE_URL || 'http://localhost:3000'

	// Убеждаемся, что media_url не пустой
	if (!dbMedia.media_url || dbMedia.media_url.trim() === '') {
		logger.warn('Empty media_url detected', { 
			mediaId: dbMedia.id, 
			postId: dbMedia.post_id,
			mediaType: dbMedia.media_type 
		})
	}

	const originalUrl = dbMedia.media_url?.trim() || ''
	const mediaUrl = originalUrl
		? originalUrl.startsWith('http')
			? originalUrl
			: `${apiBaseUrl}${originalUrl}`
		: ''

	const thumbnailUrl = dbMedia.thumbnail_url && dbMedia.thumbnail_url.trim()
		? dbMedia.thumbnail_url.startsWith('http')
			? dbMedia.thumbnail_url
			: `${apiBaseUrl}${dbMedia.thumbnail_url}`
		: null

	return {
		id: String(dbMedia.id),
		type: dbMedia.media_type,
		url: mediaUrl, // Возвращаем пустую строку вместо null для фронтенда
		thumbnailUrl: thumbnailUrl || null,
		orderIndex: dbMedia.order_index,
		duration: dbMedia.duration_seconds || null,
		width: dbMedia.width || null,
		height: dbMedia.height || null,
		fps: dbMedia.fps || null,
	}
}

/**
 * Преобразует объект публикации из БД (snake_case) в формат для фронтенда (camelCase)
 */
export const transformPostForFrontend = (
	dbPost: PostWithMedia,
	options: TransformOptions = {}
) => {
	const apiBaseUrl =
		options.baseUrl || process.env.API_BASE_URL || 'http://localhost:3000'

	const creatorId = dbPost.created_by_user_id
		? String(dbPost.created_by_user_id)
		: null
	const user = creatorId
		? options.userMap?.[creatorId] || {
			id: creatorId,
			username: `user_${creatorId.substring(0, 8)}`,
		}
		: undefined

	return {
		id: String(dbPost.id),
		caption: dbPost.caption || '',
		description: dbPost.description || null,
		postType: dbPost.post_type || 'media',
		createdAt: dbPost.created_at
			? new Date(dbPost.created_at).toISOString()
			: new Date().toISOString(),
		user,
		likesCount: options.likesCountMap?.[String(dbPost.id)] || 0,
		isLiked: options.likedPostIds?.has(String(dbPost.id)) || false,
		commentsCount: options.commentsCountMap?.[String(dbPost.id)] || 0,
		media: dbPost.media.map(media => transformMediaForFrontend(media, options)),
	}
}

/**
 * Преобразует массив публикаций из БД
 * Автоматически фильтрует media посты без медиа - такие посты не должны попадать на фронт
 */
export const transformPostsForFrontend = (
	dbPosts: PostWithMedia[],
	options: TransformOptions = {}
) => {
	const transformed = dbPosts
		.map(post => {
		const transformedPost = transformPostForFrontend(post, options)
			
			// СТРОГАЯ ФИЛЬТРАЦИЯ: Для media постов проверяем наличие валидного медиа
			// Если у media поста нет медиа с валидным URL - не возвращаем его вообще
			if ((!post.post_type || post.post_type === 'media')) {
				const hasValidMedia = transformedPost.media && transformedPost.media.length > 0 && 
					transformedPost.media.some(m => !!m.url && m.url.trim().length > 0);
				
				if (!hasValidMedia) {
					// Не возвращаем пост без медиа для media типа
					return null;
				}
			}
			
			// Для prompt и scenario постов медиа не требуется
			return transformedPost;
	})
		.filter((post): post is NonNullable<typeof post> => post !== null); // Убираем null значения

	return transformed
}

