/**
 * Репозиторий для работы с публикациями (постами) (PostgreSQL)
 */

import type { PoolClient } from 'pg'
import pool from '../../../../db/postgres'
import Product from '../../../../models/Product'
import { logger } from '../../../../shared/logger/logger'

export interface Post {
	id: number
	caption: string | null
	description: string | null
	post_type: 'media' | 'prompt' | 'scenario'
	created_by_user_id: string
	created_at: Date
	updated_at: Date
	original_prompt?: string | null
	original_scenario?: any | null
}

export interface PostMedia {
	id: number
	post_id: number
	media_type: 'video' | 'image'
	media_url: string
	thumbnail_url: string | null
	order_index: number
	duration_seconds: number | null
	file_size_bytes: number | null
	width: number | null
	height: number | null
	fps: number | null
	created_at: Date
}

export interface CreatePostData {
	caption?: string
	description?: string | null
	postType?: 'media' | 'prompt' | 'scenario'
	createdByUserId: string
	originalPrompt?: string | null // Оригинальный промпт пользователя для поиска
	originalScenario?: any | null // Полный сценарий в формате JSON для поиска
	productAssociations?: Array<{
		productId: string
		sceneNumber?: number
		isActive: boolean
		relevanceScore?: number
		matchedKeywords?: string[]
	}> // Product associations to save with the post
	media?: Array<{
		mediaType: 'video' | 'image'
		mediaUrl: string
		thumbnailUrl?: string
		orderIndex: number
		durationSeconds?: number
		fileSizeBytes?: number
		width?: number
		height?: number
		fps?: number
	}>
}

export interface PostWithMedia extends Post {
	media: PostMedia[]
}

export interface PostStats {
	postCount: number
	totalViews: number
	lastPostAt: string | null
}

export interface LikesMetadata {
	likesCountMap: Record<string, number>
	likedPostIds: Set<string>
}

export interface CommentsCountMap {
	commentsCountMap: Record<string, number>
}

export interface IPostRepository {
	findById(id: number): Promise<PostWithMedia | null>
	findByUserId(userId: string, limit: number, cursor?: number, postType?: 'media' | 'prompt' | 'scenario'): Promise<PostWithMedia[]>
	findRandomFeed(limit: number): Promise<PostWithMedia[]>
	save(data: CreatePostData): Promise<{ id: number; createdAt: Date }>
	recordView(opts: { postId: string; userId?: string | null; viewDurationSeconds: number; isRandomFeed?: boolean }): Promise<void>
	hasUserViewedPost(postId: string, userId: string): Promise<boolean>
	getUserPostStats(userId: string): Promise<PostStats>
	getLikesMetadata(opts: { postIds: string[]; userId?: string | null }): Promise<LikesMetadata>
	getCommentsCountMap(opts: { postIds: string[] }): Promise<CommentsCountMap>
	likePost(postId: string, userId: string): Promise<{ likesCount: number; liked: boolean }>
	unlikePost(postId: string, userId: string): Promise<{ likesCount: number; liked: boolean }>
	getFeedRecommendations(opts: { userId?: string | null; limit?: number; excludePostIds?: string[]; cursor?: number }): Promise<PostWithMedia[]>
	delete(postId: string, userId: string): Promise<{ success: boolean; mediaUrls?: string[] }>
	findLastPostByUser(userId: string, postType: 'media' | 'prompt' | 'scenario'): Promise<Post | null>
}

class PostRepository implements IPostRepository {
	async findById(id: number): Promise<PostWithMedia | null> {
		const client = await pool.connect()
		try {
			const postResult = await client.query<Post>(
				'SELECT * FROM posts WHERE id = $1',
				[id]
			)
			
			if (postResult.rows.length === 0) {
				return null
			}

			const post = postResult.rows[0]
			const mediaResult = await client.query<PostMedia>(
				'SELECT * FROM post_media WHERE post_id = $1 ORDER BY order_index ASC',
				[id]
			)

			return {
				...post,
				media: mediaResult.rows,
			}
		} finally {
			client.release()
		}
	}

	async findByUserId(userId: string, limit: number, cursor?: number, postType?: 'media' | 'prompt' | 'scenario'): Promise<PostWithMedia[]> {
		const client = await pool.connect()
		try {
			// Для media постов нужны только те, у которых есть медиа
			// Запрашиваем больше, чтобы после фильтрации осталось достаточно
			const requestLimit = postType === 'media' ? limit * 3 : limit * 2;
			
			let sql = 'SELECT * FROM posts WHERE created_by_user_id = $1'
			const params: unknown[] = [userId]
			let paramIndex = 2

			// Фильтрация по типу поста
			if (postType) {
				sql += ` AND post_type = $${paramIndex}`
				params.push(postType)
				paramIndex++
			}

			if (cursor) {
				sql += ` AND id < $${paramIndex}`
				params.push(cursor)
				paramIndex++
			}

			sql += ` ORDER BY created_at DESC LIMIT $${paramIndex}`
			params.push(requestLimit)

			const result = await client.query<Post>(sql, params)
			const posts = result.rows

			// Загружаем медиа для всех постов одним запросом
			if (posts.length > 0) {
				const postIds = posts.map(p => p.id)
				const mediaResult = await client.query<PostMedia>(
					'SELECT * FROM post_media WHERE post_id = ANY($1) ORDER BY post_id, order_index ASC',
					[postIds]
				)

				// Группируем медиа по post_id
				const mediaMap = new Map<number, PostMedia[]>()
				for (const media of mediaResult.rows) {
					if (!mediaMap.has(media.post_id)) {
						mediaMap.set(media.post_id, [])
					}
					mediaMap.get(media.post_id)!.push(media)
				}

				// Объединяем посты с медиа и фильтруем media посты без медиа
				const postsWithMedia = posts
					.map(post => ({
					...post,
					media: mediaMap.get(post.id) || [],
				}))
					.filter(post => {
						// Для media постов требуем наличие медиа с валидным URL, для остальных не требуется
						if (post.post_type === 'media') {
							return post.media && post.media.length > 0 && post.media.some(m => !!m.media_url && m.media_url.length > 0);
						}
						return true;
					})
					.slice(0, limit); // Берем только нужное количество после фильтрации

				return postsWithMedia;
			}

			return []
		} finally {
			client.release()
		}
	}

	async findRandomFeed(limit: number): Promise<PostWithMedia[]> {
		const client = await pool.connect()
		try {
			const result = await client.query<Post>(
				'SELECT * FROM posts ORDER BY RANDOM() LIMIT $1',
				[limit]
			)
			const posts = result.rows

			if (posts.length > 0) {
				const postIds = posts.map(p => p.id)
				const mediaResult = await client.query<PostMedia>(
					'SELECT * FROM post_media WHERE post_id = ANY($1) ORDER BY post_id, order_index ASC',
					[postIds]
				)

				const mediaMap = new Map<number, PostMedia[]>()
				for (const media of mediaResult.rows) {
					if (!mediaMap.has(media.post_id)) {
						mediaMap.set(media.post_id, [])
					}
					mediaMap.get(media.post_id)!.push(media)
				}

				return posts.map(post => ({
					...post,
					media: mediaMap.get(post.id) || [],
				}))
			}

			return []
		} finally {
			client.release()
		}
	}

	async save(data: CreatePostData): Promise<{ id: number; createdAt: Date }> {
		const client = await pool.connect()

		try {
			await client.query('BEGIN')

			// Создаем пост
			const postType = data.postType || 'media'
			const postResult = await client.query<{ id: number; created_at: Date }>(
				`INSERT INTO posts (caption, description, post_type, created_by_user_id, original_prompt, original_scenario)
				VALUES ($1, $2, $3, $4, $5, $6)
				RETURNING id, created_at`,
				[
					data.caption || null,
					data.description || null,
					postType,
					data.createdByUserId,
					data.originalPrompt || null,
					data.originalScenario ? JSON.stringify(data.originalScenario) : null,
				]
			)

			const postId = postResult.rows[0].id

			// Сохраняем медиа (только для media постов)
			if (data.media && data.media.length > 0 && postType === 'media') {
				// Валидация: максимум 10 медиа
				if (data.media.length > 10) {
					throw new Error('Maximum 10 media items per post')
				}

				const mediaValues = data.media
					.map((media, index) => {
						const baseIndex = index * 10
						return `($${baseIndex + 1}, $${baseIndex + 2}, $${baseIndex + 3}, $${baseIndex + 4}, $${baseIndex + 5}, $${baseIndex + 6}, $${baseIndex + 7}, $${baseIndex + 8}, $${baseIndex + 9}, $${baseIndex + 10})`
					})
					.join(', ')

				const mediaParams = data.media.flatMap(media => [
					postId,
					media.mediaType,
					media.mediaUrl,
					media.thumbnailUrl || null,
					media.orderIndex,
					media.durationSeconds || null,
					media.fileSizeBytes || null,
					media.width || null,
					media.height || null,
					media.fps || null,
				])

				await client.query(
					`INSERT INTO post_media (
						post_id, media_type, media_url, thumbnail_url, order_index,
						duration_seconds, file_size_bytes, width, height, fps
					) VALUES ${mediaValues}`,
					mediaParams
				)
			}

			// Сохраняем связи продуктов (если есть) и обновляем счетчики использования
			if (data.productAssociations && data.productAssociations.length > 0) {
				logger.info('💾 Saving product associations to post_products table', {
					postId,
					associationsCount: data.productAssociations.length,
					associations: data.productAssociations.map(a => ({
						productId: a.productId,
						sceneNumber: a.sceneNumber,
						relevanceScore: a.relevanceScore,
					})),
				});
				
				const { savePostProducts } = await import('../../../../services/postProductService');
				await savePostProducts(
					data.productAssociations.map(assoc => ({
						postId,
						productId: assoc.productId,
						sceneNumber: assoc.sceneNumber,
						isActive: assoc.isActive,
						relevanceScore: assoc.relevanceScore,
						matchedKeywords: assoc.matchedKeywords,
					}))
				);
				
				logger.info('✅ Product associations saved successfully', { postId });
				
				// Обновляем счетчики использования продуктов (только для опубликованных постов в фиде)
				// Собираем уникальные ID продуктов
				const uniqueProductIds = [...new Set(data.productAssociations.map(assoc => assoc.productId))];
				if (uniqueProductIds.length > 0) {
					try {
						await Product.updateMany(
							{ _id: { $in: uniqueProductIds } },
							{
								$inc: { usageCount: 1 },
								$set: { lastUsedAt: new Date() },
							}
						);
						logger.debug('Updated product usage for published post', { 
							postId, 
							productIds: uniqueProductIds, 
							count: uniqueProductIds.length 
						});
					} catch (error: any) {
						// Логируем ошибку, но не прерываем сохранение поста
						logger.error('Error updating product usage:', error);
					}
				}
			}

			await client.query('COMMIT')

			return {
				id: postId,
				createdAt: postResult.rows[0].created_at,
			}
		} catch (error) {
			await client.query('ROLLBACK')
			throw error
		} finally {
			client.release()
		}
	}

	async recordView(opts: { postId: string; userId?: string | null; viewDurationSeconds: number; isRandomFeed?: boolean }): Promise<void> {
		const client = await pool.connect()

		try {
			await client.query(
				`INSERT INTO post_views (
					post_id, user_id, view_duration_seconds, is_random_feed
				) VALUES ($1, $2, $3, $4)`,
				[opts.postId, opts.userId, opts.viewDurationSeconds, opts.isRandomFeed]
			)
		} finally {
			client.release()
		}
	}

	async hasUserViewedPost(postId: string, userId: string): Promise<boolean> {
		const client = await pool.connect()

		try {
			const result = await client.query<{ count: string }>(
				`SELECT COUNT(*) as count 
				FROM post_views 
				WHERE post_id = $1 AND user_id = $2`,
				[postId, userId]
			)

			return parseInt(result.rows[0]?.count || '0', 10) > 0
		} finally {
			client.release()
		}
	}

	async getUserPostStats(userId: string): Promise<PostStats> {
		const client = await pool.connect()

		try {
			const [postsResult, viewsResult] = await Promise.all([
				client.query<{ post_count: number; last_post_at: Date | null }>(
					`SELECT 
						COUNT(*)::int AS post_count,
						MAX(created_at) AS last_post_at
					FROM posts
					WHERE created_by_user_id = $1`,
					[userId]
				),
				client.query<{ view_count: number }>(
					`SELECT 
						COUNT(*)::int AS view_count
					FROM post_views pv
					INNER JOIN posts p ON p.id = pv.post_id
					WHERE p.created_by_user_id = $1`,
					[userId]
				),
			])

			const postCount = postsResult.rows[0]?.post_count || 0
			const lastPostAtRaw = postsResult.rows[0]?.last_post_at || null
			const totalViews = viewsResult.rows[0]?.view_count || 0

			return {
				postCount,
				totalViews,
				lastPostAt: lastPostAtRaw ? new Date(lastPostAtRaw).toISOString() : null,
			}
		} finally {
			client.release()
		}
	}

	async getLikesMetadata(opts: { postIds: string[]; userId?: string | null }): Promise<LikesMetadata> {
		const { postIds, userId = null } = opts

		const normalizedIds = postIds
			.map(id => parseInt(id, 10))
			.filter(id => Number.isFinite(id))

		if (normalizedIds.length === 0) {
			return {
				likesCountMap: {},
				likedPostIds: new Set<string>(),
			}
		}

		const client = await pool.connect()

		try {
			const [countsResult, likedResult] = await Promise.all([
				client.query<{ post_id: number; likes_count: number }>(
					`SELECT post_id, COUNT(*)::int AS likes_count
					FROM post_likes
					WHERE post_id = ANY($1)
					GROUP BY post_id`,
					[normalizedIds]
				),
				userId
					? client.query<{ post_id: number }>(
							`SELECT post_id 
							FROM post_likes 
							WHERE post_id = ANY($1) AND user_id = $2`,
							[normalizedIds, userId]
						)
					: Promise.resolve({ rows: [] }),
			])

			const likesCountMap: Record<string, number> = {}
			for (const row of countsResult.rows) {
				likesCountMap[String(row.post_id)] = row.likes_count || 0
			}

			const likedPostIds = userId
				? new Set(likedResult.rows.map(row => String(row.post_id)))
				: new Set<string>()

			return { likesCountMap, likedPostIds }
		} finally {
			client.release()
		}
	}

	async getCommentsCountMap(opts: { postIds: string[] }): Promise<CommentsCountMap> {
		const { postIds } = opts

		const normalizedIds = postIds
			.map(id => parseInt(id, 10))
			.filter(id => Number.isFinite(id))

		if (normalizedIds.length === 0) {
			return {
				commentsCountMap: {},
			}
		}

		const client = await pool.connect()

		try {
			const countsResult = await client.query<{ post_id: number; comments_count: number }>(
				`SELECT post_id, COUNT(*)::int AS comments_count
				FROM post_comments
				WHERE post_id = ANY($1)
				GROUP BY post_id`,
				[normalizedIds]
			)

			const commentsCountMap: Record<string, number> = {}
			for (const row of countsResult.rows) {
				commentsCountMap[String(row.post_id)] = row.comments_count || 0
			}

			return { commentsCountMap }
		} finally {
			client.release()
		}
	}

	async likePost(postId: string, userId: string): Promise<{ likesCount: number; liked: boolean }> {
		const parsedPostId = parseInt(postId, 10)
		if (!Number.isFinite(parsedPostId)) {
			throw new Error('Invalid postId')
		}

		const client = await pool.connect()

		try {
			await client.query(
				`INSERT INTO post_likes (post_id, user_id)
				VALUES ($1, $2)
				ON CONFLICT (post_id, user_id) DO NOTHING`,
				[parsedPostId, userId]
			)

			const countResult = await client.query<{ count: number }>(
				`SELECT COUNT(*)::int AS count 
				FROM post_likes 
				WHERE post_id = $1`,
				[parsedPostId]
			)

			return {
				likesCount: countResult.rows[0]?.count || 0,
				liked: true,
			}
		} finally {
			client.release()
		}
	}

	async unlikePost(postId: string, userId: string): Promise<{ likesCount: number; liked: boolean }> {
		const parsedPostId = parseInt(postId, 10)
		if (!Number.isFinite(parsedPostId)) {
			throw new Error('Invalid postId')
		}

		const client = await pool.connect()

		try {
			await client.query(
				`DELETE FROM post_likes 
				WHERE post_id = $1 AND user_id = $2`,
				[parsedPostId, userId]
			)

			const countResult = await client.query<{ count: number }>(
				`SELECT COUNT(*)::int AS count 
				FROM post_likes 
				WHERE post_id = $1`,
				[parsedPostId]
			)

			return {
				likesCount: countResult.rows[0]?.count || 0,
				liked: false,
			}
		} finally {
			client.release()
		}
	}

	async getFeedRecommendations(opts: { userId?: string | null; limit?: number; excludePostIds?: string[]; cursor?: number; postType?: 'media' | 'prompt' | 'scenario' }): Promise<PostWithMedia[]> {
		const { userId = null, limit = 10, excludePostIds = [], cursor, postType } = opts
		const client = await pool.connect()

		try {
			let sql = `
				SELECT p.*, 
						COUNT(DISTINCT pv.id) as view_count
				FROM posts p
				LEFT JOIN post_views pv ON p.id = pv.post_id
			`

			const params: unknown[] = []
			let paramIndex = 1

			const conditions: string[] = []

			// Filter by post_type if specified
			if (postType) {
				conditions.push(`p.post_type = $${paramIndex}`)
				params.push(postType)
				paramIndex++
			}

			if (excludePostIds.length > 0) {
				conditions.push(`p.id != ALL($${paramIndex})`)
				params.push(excludePostIds.map(id => parseInt(id, 10)).filter(id => Number.isFinite(id)))
				paramIndex++
			}

			if (cursor) {
				conditions.push(`p.id > $${paramIndex}`)
				params.push(cursor)
				paramIndex++
			}

			if (conditions.length > 0) {
				sql += ` WHERE ${conditions.join(' AND ')}`
			}

			sql += ` GROUP BY p.id 
					ORDER BY p.id ASC, view_count DESC
					LIMIT $${paramIndex}`
			params.push(limit)

			const result = await client.query<Post>(sql, params)
			const posts = result.rows

			if (posts.length > 0) {
				const postIds = posts.map(p => p.id)
				const mediaResult = await client.query<PostMedia>(
					'SELECT * FROM post_media WHERE post_id = ANY($1) ORDER BY post_id, order_index ASC',
					[postIds]
				)


				const mediaMap = new Map<number, PostMedia[]>()
				for (const media of mediaResult.rows) {
					if (!mediaMap.has(media.post_id)) {
						mediaMap.set(media.post_id, [])
					}
					mediaMap.get(media.post_id)!.push(media)
				}

				const resultWithMedia = posts.map(post => ({
					...post,
					media: mediaMap.get(post.id) || [],
				}))

				return resultWithMedia
			}

			return []
		} finally {
			client.release()
		}
	}

	async delete(postId: string, userId: string): Promise<{ success: boolean; mediaUrls?: string[] }> {
		const parsedPostId = parseInt(postId, 10)
		if (!Number.isFinite(parsedPostId)) {
			throw new Error('Invalid postId')
		}

		const client = await pool.connect()

		try {
			await client.query('BEGIN')

			// Сначала проверяем, что пост существует и принадлежит пользователю
			const postResult = await client.query<Post>(
				'SELECT * FROM posts WHERE id = $1 AND created_by_user_id = $2',
				[parsedPostId, userId]
			)

			if (postResult.rows.length === 0) {
				await client.query('ROLLBACK')
				return { success: false }
			}

			// Получаем все медиа файлы для удаления
			const mediaResult = await client.query<PostMedia>(
				'SELECT * FROM post_media WHERE post_id = $1',
				[parsedPostId]
			)

			const mediaUrls: string[] = []
			for (const media of mediaResult.rows) {
				if (media.media_url) {
					mediaUrls.push(media.media_url)
				}
				if (media.thumbnail_url) {
					mediaUrls.push(media.thumbnail_url)
				}
			}

			// Удаляем пост (каскадно удалятся все связанные записи: post_media, post_likes, post_comments, post_views)
			// Благодаря ON DELETE CASCADE в схеме БД
			await client.query('DELETE FROM posts WHERE id = $1', [parsedPostId])

			await client.query('COMMIT')

			return { success: true, mediaUrls }
		} catch (error) {
			await client.query('ROLLBACK')
			throw error
		} finally {
			client.release()
		}
	}

	async findLastPostByUser(userId: string, postType: 'media' | 'prompt' | 'scenario'): Promise<Post | null> {
		const client = await pool.connect()
		try {
			const result = await client.query<Post>(
				'SELECT id, caption, description, post_type, created_by_user_id, created_at, updated_at, original_prompt, original_scenario FROM posts WHERE created_by_user_id = $1 AND post_type = $2 ORDER BY created_at DESC LIMIT 1',
				[userId, postType]
			)
			return result.rows.length > 0 ? result.rows[0] : null
		} finally {
			client.release()
		}
	}
}

export const postRepository = new PostRepository()

