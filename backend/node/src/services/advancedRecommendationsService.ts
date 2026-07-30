/**
 * Продвинутая система рекомендаций
 * Учитывает: дату публикации, популярность, индивидуальные предпочтения,
 * подписки, просмотры, лайки и другие факторы
 * 
 * - Новые посты получают приоритет
 * - Популярные посты (лайки, просмотры) ранжируются выше
 * - Посты от подписок показываются первыми
 * - Просмотренные посты исключаются или понижаются
 * - Учитываются индивидуальные предпочтения пользователя
 */
import { PoolClient } from 'pg'
import pool from '../db/postgres'
import { PostWithMedia } from '../features/post/lib/repositories/post.repository'
import { subscriptionRepository } from '../features/subscription/lib/repositories/subscription.repository'

interface RecommendationScore {
	postId: number
	score: number
	reasons: string[]
}

interface UserPreferences {
	likedPostIds: Set<number>
	viewedPostIds: Set<number>
	followingUserIds: Set<string>
	recentLikedCategories: string[]
}

/**
 * Получение предпочтений пользователя
 */
async function getUserPreferences(
	userId: string | null,
	client: PoolClient
): Promise<UserPreferences> {
	if (!userId) {
		return {
			likedPostIds: new Set(),
			viewedPostIds: new Set(),
			followingUserIds: new Set(),
			recentLikedCategories: [],
		}
	}

	const [likedResult, viewedResult, followingResult] = await Promise.all([
		// Получаем ID постов, которые пользователь лайкнул
		client.query<{ post_id: number }>(
			`SELECT post_id FROM post_likes WHERE user_id = $1`,
			[userId]
		),
		// Получаем ID постов, которые пользователь просмотрел
		client.query<{ post_id: number }>(
			`SELECT DISTINCT post_id FROM post_views WHERE user_id = $1`,
			[userId]
		),
		// Получаем список пользователей, на которых подписан
		subscriptionRepository.getFollowing(userId, 1000, 0),
	])

	const likedPostIds = new Set(likedResult.rows.map(r => r.post_id))
	const viewedPostIds = new Set(viewedResult.rows.map(r => r.post_id))
	const followingUserIds = new Set(followingResult.userIds)

	return {
		likedPostIds,
		viewedPostIds,
		followingUserIds,
		recentLikedCategories: [], // TODO: можно добавить категории на основе лайков
	}
}

/**
 * Расчет релевантности поста для пользователя
 */
function calculatePostScore(
	post: PostWithMedia,
	prefs: UserPreferences,
	stats: {
		likesCount: number
		viewsCount: number
		commentsCount: number
		avgViewDuration: number
		daysSinceCreation: number
	}
): RecommendationScore {
	let score = 0
	const reasons: string[] = []

	// 1. Фактор новизны (0-100 баллов) - ПРИОРИТЕТ!
	// Новые посты получают максимальные баллы
	// Пост возрастом 0 дней = 100 баллов, 1 день = 85, 3 дня = 55, 7 дней = 30, 30 дней = 5
	const recencyScore = Math.max(0, 100 - stats.daysSinceCreation * 15)
	score += recencyScore * 0.5 // 50% веса - новизна в приоритете!
	if (recencyScore > 70) reasons.push('новый пост')

	// 2. Фактор популярности (0-100 баллов)
	// Комбинируем лайки, просмотры и комментарии
	// Но популярность менее важна чем новизна
	const popularityScore = Math.min(
		100,
		Math.log10(stats.likesCount + 1) * 20 +
			Math.log10(stats.viewsCount + 1) * 10 +
			Math.log10(stats.commentsCount + 1) * 15
	)
	score += popularityScore * 0.15 // 15% веса (уменьшено, чтобы новизна была важнее)
	if (popularityScore > 50) reasons.push('популярный пост')

	// 3. Фактор подписки (0-100 баллов)
	// Посты от подписок получают большой бонус
	if (prefs.followingUserIds.has(post.created_by_user_id)) {
		score += 100 * 0.3 // 30% веса
		reasons.push('от подписки')
	}

	// 4. Фактор вовлеченности (0-100 баллов)
	// Средняя длительность просмотра показывает качество контента
	const engagementScore = Math.min(100, stats.avgViewDuration / 10)
	score += engagementScore * 0.15 // 15% веса
	if (engagementScore > 60) reasons.push('высокая вовлеченность')

	// 5. Штраф за просмотренный контент (применяется только если показываем просмотренные)
	if (prefs.viewedPostIds.has(post.id)) {
		score *= 0.2 // Снижаем на 80%, но не исключаем полностью
		reasons.push('уже просмотрен')
	}

	// 6. Бонус за лайк (если пользователь лайкал похожие посты)
	// TODO: можно добавить семантический анализ

	return {
		postId: post.id,
		score,
		reasons,
	}
}

/**
 * Получение статистики постов
 */
async function getPostsStats(
	postIds: number[],
	client: PoolClient
): Promise<Map<number, {
	likesCount: number
	viewsCount: number
	commentsCount: number
	avgViewDuration: number
	daysSinceCreation: number
}>> {
	if (postIds.length === 0) {
		return new Map()
	}

	const [likesResult, viewsResult, commentsResult, postsResult] = await Promise.all([
		// Количество лайков
		client.query<{ post_id: number; count: number }>(
			`SELECT post_id, COUNT(*)::int as count
			FROM post_likes
			WHERE post_id = ANY($1)
			GROUP BY post_id`,
			[postIds]
		),
		// Количество просмотров и средняя длительность
		client.query<{ post_id: number; count: number; avg_duration: number }>(
			`SELECT 
				post_id,
				COUNT(*)::int as count,
				COALESCE(AVG(view_duration_seconds), 0)::int as avg_duration
			FROM post_views
			WHERE post_id = ANY($1)
			GROUP BY post_id`,
			[postIds]
		),
		// Количество комментариев
		client.query<{ post_id: number; count: number }>(
			`SELECT post_id, COUNT(*)::int as count
			FROM post_comments
			WHERE post_id = ANY($1)
			GROUP BY post_id`,
			[postIds]
		),
		// Дата создания
		client.query<{ id: number; created_at: Date }>(
			`SELECT id, created_at
			FROM posts
			WHERE id = ANY($1)`,
			[postIds]
		),
	])

	const statsMap = new Map<number, {
		likesCount: number
		viewsCount: number
		commentsCount: number
		avgViewDuration: number
		daysSinceCreation: number
	}>()

	// Инициализируем все посты
	for (const postId of postIds) {
		statsMap.set(postId, {
			likesCount: 0,
			viewsCount: 0,
			commentsCount: 0,
			avgViewDuration: 0,
			daysSinceCreation: 0,
		})
	}

	// Заполняем лайки
	for (const row of likesResult.rows) {
		const stats = statsMap.get(row.post_id)
		if (stats) stats.likesCount = row.count
	}

	// Заполняем просмотры
	for (const row of viewsResult.rows) {
		const stats = statsMap.get(row.post_id)
		if (stats) {
			stats.viewsCount = row.count
			stats.avgViewDuration = row.avg_duration
		}
	}

	// Заполняем комментарии
	for (const row of commentsResult.rows) {
		const stats = statsMap.get(row.post_id)
		if (stats) stats.commentsCount = row.count
	}

	// Заполняем дату создания
	const now = Date.now()
	for (const row of postsResult.rows) {
		const stats = statsMap.get(row.id)
		if (stats) {
			const created = new Date(row.created_at).getTime()
			stats.daysSinceCreation = Math.floor((now - created) / (1000 * 60 * 60 * 24))
		}
	}

	return statsMap
}

/**
 * Получение рекомендаций с продвинутым алгоритмом
 */
export async function getAdvancedRecommendations(opts: {
	userId?: string | null
	limit?: number
	excludePostIds?: string[]
	cursor?: number // timestamp курсор (created_at в миллисекундах) или id для обратной совместимости
	postType?: 'media' | 'prompt' | 'scenario'
}): Promise<PostWithMedia[]> {
	const {
		userId = null,
		limit = 20,
		excludePostIds = [],
		cursor,
		postType,
	} = opts

	const client = await pool.connect()

	try {
		// Получаем предпочтения пользователя
		const prefs = await getUserPreferences(userId, client)

		// Строим базовый запрос для получения постов
		let sql = `
			SELECT p.*
			FROM posts p
		`

		const params: unknown[] = []
		let paramIndex = 1
		const conditions: string[] = []

		// Фильтр по типу поста
		if (postType) {
			conditions.push(`p.post_type = $${paramIndex}`)
			params.push(postType)
			paramIndex++
		}

		// НЕ исключаем просмотренные посты сразу - покажем их только если непросмотренных не хватит
		// Это делается позже в логике ранжирования

		// Исключаем указанные посты (уже показанные в текущей сессии)
		if (excludePostIds.length > 0) {
			const excludeIds = excludePostIds
				.map(id => parseInt(id, 10))
				.filter(id => Number.isFinite(id))
			if (excludeIds.length > 0) {
				conditions.push(`p.id != ALL($${paramIndex})`)
				params.push(excludeIds)
				paramIndex++
			}
		}

		// НЕ исключаем просмотренные посты - они будут показаны в конце после непросмотренных

		// Курсор для пагинации - используем created_at для правильной пагинации по дате
		// Курсор может быть timestamp (больше 1e12) или id (меньше 1e12) для обратной совместимости
		if (cursor) {
			// Если курсор больше 1e12, это timestamp в миллисекундах
			if (cursor > 1e12) {
				conditions.push(`p.created_at < to_timestamp($${paramIndex} / 1000.0)`)
				params.push(cursor)
			} else {
				// Обратная совместимость: используем id, но с сортировкой по created_at это может пропускать посты
				// Лучше использовать минимальный created_at из последнего поста
				conditions.push(`(p.created_at < (SELECT created_at FROM posts WHERE id = $${paramIndex}) OR (p.created_at = (SELECT created_at FROM posts WHERE id = $${paramIndex}) AND p.id > $${paramIndex}))`)
				params.push(cursor)
			}
			paramIndex++
		}

		if (conditions.length > 0) {
			sql += ` WHERE ${conditions.join(' AND ')}`
		}

		// Оптимизируем количество кандидатов в зависимости от типа поста
		// Для media постов нужно больше кандидатов из-за фильтрации по медиа
		// Для prompt/scenario постов можно меньше
		const candidateLimit = postType === 'media' 
			? Math.max(limit * 5, 60) // Для media больше кандидатов
			: Math.max(limit * 4, 40) // Для prompt/scenario меньше
		sql += ` ORDER BY p.created_at DESC LIMIT $${paramIndex}`
		params.push(candidateLimit)

		const queryResult = await client.query<PostWithMedia>(sql, params)
		const candidatePosts = queryResult.rows

		if (candidatePosts.length === 0) {
			return []
		}

		// Получаем статистику для всех кандидатов
		const postIds = candidatePosts.map((p: PostWithMedia) => p.id)
		const statsMap = await getPostsStats(postIds, client)

		// Загружаем медиа для всех постов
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

		// Группируем медиа по post_id
		const mediaMap = new Map<number, typeof mediaResult.rows>()
		for (const media of mediaResult.rows) {
			if (!mediaMap.has(media.post_id)) {
				mediaMap.set(media.post_id, [])
			}
			mediaMap.get(media.post_id)!.push(media)
		}

		// Добавляем медиа к постам
		const postsWithMedia = candidatePosts.map((post: PostWithMedia) => ({
			...post,
			media: mediaMap.get(post.id) || [],
		}))

		// Рассчитываем скоры для всех постов
		const scoredPosts = postsWithMedia.map((post: PostWithMedia) => {
			const stats = statsMap.get(post.id) || {
				likesCount: 0,
				viewsCount: 0,
				commentsCount: 0,
				avgViewDuration: 0,
				daysSinceCreation: Math.floor((Date.now() - new Date(post.created_at).getTime()) / (1000 * 60 * 60 * 24)),
			}

			return {
				post,
				score: calculatePostScore(post, prefs, stats),
			}
		})

		// Разделяем на просмотренные и непросмотренные
		const unviewedPosts = scoredPosts.filter((sp: { post: PostWithMedia; score: RecommendationScore }) => 
			!prefs.viewedPostIds.has(sp.post.id)
		)
		const viewedPosts = scoredPosts.filter((sp: { post: PostWithMedia; score: RecommendationScore }) => 
			prefs.viewedPostIds.has(sp.post.id)
		)

		// Функция сортировки по дате (от новых к старым)
		const sortByDate = (a: { post: PostWithMedia; score: RecommendationScore }, b: { post: PostWithMedia; score: RecommendationScore }) => {
			const dateA = new Date(a.post.created_at).getTime()
			const dateB = new Date(b.post.created_at).getTime()
			return dateB - dateA // Новые первыми (большая дата - меньший индекс)
		}

		// Улучшенная функция сортировки по дате и популярности
		// Приоритет: новизна > популярность > скор
		const sortByDateAndPopularity = (a: { post: PostWithMedia; score: RecommendationScore }, b: { post: PostWithMedia; score: RecommendationScore }) => {
			const dateA = new Date(a.post.created_at).getTime()
			const dateB = new Date(b.post.created_at).getTime()
			const now = Date.now()
			const daysA = (now - dateA) / (1000 * 60 * 60 * 24)
			const daysB = (now - dateB) / (1000 * 60 * 60 * 24)
			
			// Сначала сортируем по дате (новые первыми)
			// Если разница в днях больше 1, приоритет новизне
			if (Math.abs(daysB - daysA) > 1) {
				return dateB - dateA // Новые первыми
			}
			
			// Если посты примерно одного возраста (разница менее 1 дня), используем скор
			// Но все равно учитываем новизну как дополнительный фактор
			const scoreDiff = b.score.score - a.score.score
			
			// Если скоры очень близки (разница менее 5%), приоритет новизне
			const avgScore = (a.score.score + b.score.score) / 2
			if (avgScore > 0 && Math.abs(scoreDiff) / avgScore < 0.05) {
				return dateB - dateA // Новые первыми при близких скорах
			}
			
			// Иначе используем скор, но с небольшим бонусом за новизну
			const newnessBonusA = daysA < 1 ? 5 : daysA < 7 ? 2 : 0
			const newnessBonusB = daysB < 1 ? 5 : daysB < 7 ? 2 : 0
			return (b.score.score + newnessBonusB) - (a.score.score + newnessBonusA)
		}

		// Сортируем все посты по дате и популярности
		unviewedPosts.sort(sortByDateAndPopularity)
		viewedPosts.sort(sortByDateAndPopularity)

		// Если непросмотренных постов достаточно - возвращаем их
		if (unviewedPosts.length >= limit) {
			// Добавляем разнообразие: стараемся не показывать много постов от одного автора подряд
			// НО не ограничиваем жестко, чтобы все опубликованные посты показывались
			const addDiversity = (posts: Array<{ post: PostWithMedia; score: RecommendationScore }>, maxCount: number): PostWithMedia[] => {
				const result: PostWithMedia[] = []
				const authorCounts = new Map<string, number>()
				// Ослабляем ограничение: если в системе мало постов (меньше 20), не ограничиваем по авторам
				// Для больших фидов используем мягкое ограничение (не более 30% от лимита, минимум 3)
				const totalPostsInSystem = candidatePosts.length
				const maxPerAuthor = totalPostsInSystem < 20 
					? maxCount // Если постов мало, не ограничиваем
					: Math.max(3, Math.floor(maxCount * 0.3)) // Для больших фидов: максимум 30% или минимум 3

				// Первый проход: пытаемся добавить посты с учетом разнообразия
				for (const item of posts) {
					if (result.length >= maxCount) break
					
					const authorId = item.post.created_by_user_id
					const authorCount = authorCounts.get(authorId) || 0
					
					// Пропускаем только если уже слишком много постов от этого автора И есть другие авторы
					// Если все посты от одного автора - не ограничиваем
					if (authorCount >= maxPerAuthor) {
						// Проверяем, есть ли другие авторы в оставшихся постах
						const hasOtherAuthors = posts.slice(posts.indexOf(item)).some(p => p.post.created_by_user_id !== authorId)
						if (hasOtherAuthors) {
							continue // Пропускаем, если есть другие авторы
						}
						// Если других авторов нет, добавляем все равно
					}
					
					result.push(item.post)
					authorCounts.set(authorId, authorCount + 1)
				}

				// Второй проход: если не набрали достаточно, добавляем остальные без ограничений
				// Это гарантирует, что все опубликованные посты показываются
				if (result.length < maxCount) {
					for (const item of posts) {
						if (result.length >= maxCount) break
						if (!result.find(p => p.id === item.post.id)) {
							result.push(item.post)
						}
					}
				}

				return result
			}

			// Возвращаем непросмотренные с учетом разнообразия
			return addDiversity(unviewedPosts, limit)
		}

		// Если непросмотренных постов меньше лимита:
		// 1. Сначала непросмотренные (отсортированные по дате и популярности)
		// 2. Потом просмотренные (отсортированные по дате и популярности)
		const result: PostWithMedia[] = []
		
		// Добавляем все непросмотренные посты
		result.push(...unviewedPosts.map((sp: { post: PostWithMedia; score: RecommendationScore }) => sp.post))
		
		// Если непросмотренных не хватило, добавляем просмотренные
		if (result.length < limit && viewedPosts.length > 0) {
			const remaining = limit - result.length
			result.push(...viewedPosts.slice(0, remaining).map((sp: { post: PostWithMedia; score: RecommendationScore }) => sp.post))
		}

		return result
	} finally {
		client.release()
	}
}

