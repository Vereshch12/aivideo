/**
 * Продвинутая система поиска
 * Поддерживает поиск по видео, пользователям, промтам и сценариям
 * Использует полнотекстовый поиск PostgreSQL с поддержкой русского языка
 */
import { PoolClient } from 'pg'
import pool from '../db/postgres'
import { PostWithMedia } from '../features/post/lib/repositories/post.repository'
import { userRepository } from '../features/user/lib/repositories/user.repository'

export interface SearchResult {
	videos: PostWithMedia[]
	users: Array<{
		id: string
		username: string
		avatarUrl?: string
		pointsBalance?: number
		reputation?: number
	}>
	prompts: PostWithMedia[]
	scenarios: PostWithMedia[]
}

/**
 * Поиск видео (media посты)
 */
async function searchVideos(
	query: string,
	limit: number,
	client: PoolClient
): Promise<PostWithMedia[]> {
	const searchQuery = query.trim()
	if (!searchQuery) {
		return []
	}

	// Сначала ищем пользователей по username для поиска их постов
	const matchingUserIds: string[] = []
	try {
		const users = await userRepository.searchByUsername(searchQuery, 10)
		matchingUserIds.push(...users.map(u => u._id.toString()))
	} catch (error) {
		// Игнорируем ошибки поиска пользователей
		console.error('Error searching users for video search:', error)
	}

	// Используем полнотекстовый поиск PostgreSQL
	// Ищем в caption, description, original_prompt И по userId автора
	const userIdCondition = matchingUserIds.length > 0 
		? `OR p.created_by_user_id = ANY($4::text[])`
		: ''
	
	const sql = `
		SELECT p.*,
			ts_rank_cd(
				to_tsvector('russian', coalesce(p.caption, '') || ' ' || 
					coalesce(p.description, '') || ' ' || 
					coalesce(p.original_prompt, '')),
				plainto_tsquery('russian', $1)
			) as rank
		FROM posts p
		WHERE p.post_type = 'media'
			AND (
				to_tsvector('russian', coalesce(p.caption, '') || ' ' || 
					coalesce(p.description, '') || ' ' || 
					coalesce(p.original_prompt, '')) @@ plainto_tsquery('russian', $1)
				OR p.caption ILIKE $2
				OR p.description ILIKE $2
				OR p.original_prompt ILIKE $2
				${userIdCondition}
			)
		ORDER BY rank DESC, p.created_at DESC
		LIMIT $3
	`

	const likePattern = `%${searchQuery}%`
	const queryParams = matchingUserIds.length > 0
		? [searchQuery, likePattern, limit, matchingUserIds]
		: [searchQuery, likePattern, limit]
	
	const result = await client.query<PostWithMedia>(sql, queryParams)
	const posts = result.rows

	if (posts.length === 0) {
		return []
	}

	// Загружаем медиа
	const postIds = posts.map(p => p.id)
	const mediaResult = await client.query<{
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
	}>(
		'SELECT * FROM post_media WHERE post_id = ANY($1) ORDER BY post_id, order_index ASC',
		[postIds]
	)

	const mediaMap = new Map<number, typeof mediaResult.rows>()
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

/**
 * Поиск пользователей
 */
async function searchUsers(
	query: string,
	limit: number
): Promise<Array<{
	id: string
	username: string
	avatarUrl?: string
	pointsBalance?: number
	reputation?: number
}>> {
	const users = await userRepository.searchByUsername(query, limit)
	return users.map(u => ({
		id: u._id.toString(),
		username: u.username,
		avatarUrl: u.avatarUrl,
		pointsBalance: u.pointsBalance,
		reputation: u.reputation,
	}))
}

/**
 * Поиск промтов (prompt посты)
 */
async function searchPrompts(
	query: string,
	limit: number,
	client: PoolClient
): Promise<PostWithMedia[]> {
	const searchQuery = query.trim()
	if (!searchQuery) {
		return []
	}

	const sql = `
		SELECT p.*,
			ts_rank_cd(
				to_tsvector('russian', coalesce(p.caption, '') || ' ' || 
					coalesce(p.original_prompt, '')),
				plainto_tsquery('russian', $1)
			) as rank
		FROM posts p
		WHERE p.post_type = 'prompt'
			AND (
				to_tsvector('russian', coalesce(p.caption, '') || ' ' || 
					coalesce(p.original_prompt, '')) @@ plainto_tsquery('russian', $1)
				OR p.caption ILIKE $2
				OR p.original_prompt ILIKE $2
			)
		ORDER BY rank DESC, p.created_at DESC
		LIMIT $3
	`

	const likePattern = `%${searchQuery}%`
	const result = await client.query<PostWithMedia>(sql, [searchQuery, likePattern, limit])
	return result.rows.map(post => ({ ...post, media: [] }))
}

/**
 * Поиск сценариев (scenario посты)
 */
async function searchScenarios(
	query: string,
	limit: number,
	client: PoolClient
): Promise<PostWithMedia[]> {
	const searchQuery = query.trim()
	if (!searchQuery) {
		return []
	}

	// Ищем в caption, description, original_prompt и original_scenario (JSONB)
	const sql = `
		SELECT p.*,
			ts_rank_cd(
				to_tsvector('russian', coalesce(p.caption, '') || ' ' || 
					coalesce(p.description, '') || ' ' || 
					coalesce(p.original_prompt, '')),
				plainto_tsquery('russian', $1)
			) as rank
		FROM posts p
		WHERE p.post_type = 'scenario'
			AND (
				to_tsvector('russian', coalesce(p.caption, '') || ' ' || 
					coalesce(p.description, '') || ' ' || 
					coalesce(p.original_prompt, '')) @@ plainto_tsquery('russian', $1)
				OR p.caption ILIKE $2
				OR p.description ILIKE $2
				OR p.original_prompt ILIKE $2
				OR p.original_scenario::text ILIKE $2
			)
		ORDER BY rank DESC, p.created_at DESC
		LIMIT $3
	`

	const likePattern = `%${searchQuery}%`
	const result = await client.query<PostWithMedia>(sql, [searchQuery, likePattern, limit])
	return result.rows.map(post => ({ ...post, media: [] }))
}

/**
 * Полнотекстовый поиск по всем типам контента
 */
export async function searchAll(opts: {
	query: string
	limit?: number
}): Promise<SearchResult> {
	const { query, limit = 20 } = opts

	if (!query || !query.trim()) {
		return {
			videos: [],
			users: [],
			prompts: [],
			scenarios: [],
		}
	}

	const client = await pool.connect()

	try {
		const [videos, users, prompts, scenarios] = await Promise.all([
			searchVideos(query, limit, client),
			searchUsers(query, limit),
			searchPrompts(query, limit, client),
			searchScenarios(query, limit, client),
		])

		return {
			videos,
			users,
			prompts,
			scenarios,
		}
	} finally {
		client.release()
	}
}

/**
 * Поиск только видео
 */
export async function searchVideosOnly(opts: {
	query: string
	limit?: number
}): Promise<PostWithMedia[]> {
	const { query, limit = 20 } = opts

	if (!query || !query.trim()) {
		return []
	}

	const client = await pool.connect()

	try {
		return await searchVideos(query, limit, client)
	} finally {
		client.release()
	}
}

