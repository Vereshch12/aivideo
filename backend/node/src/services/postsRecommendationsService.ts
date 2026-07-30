/**
 * Сервис рекомендаций для фида публикаций
 */
import { postRepository } from '../features/post/lib/repositories/post.repository'
import { recommendationRepository } from '../features/recommendations/lib/repositories/recommendation.repository'
import { getAdvancedRecommendations } from './advancedRecommendationsService'

/**
 * Получение публикаций для фида с продвинутым алгоритмом рекомендаций
 * Использует алгоритм, учитывающий дату, популярность, предпочтения, подписки и просмотры
 */
type FeedOpts = {
	userId?: string | null
	limit?: number
	excludePostIds?: string[]
	cursor?: number // ID последней загруженной публикации для cursor-based pagination
	postType?: 'media' | 'prompt' | 'scenario'
	useAdvanced?: boolean // Использовать продвинутый алгоритм (по умолчанию true)
}

export const getFeedRecommendations = async (opts: FeedOpts = {}) => {
	const { useAdvanced = true, ...restOpts } = opts

	// Используем продвинутый алгоритм по умолчанию
	if (useAdvanced) {
		return await getAdvancedRecommendations(restOpts)
	}

	// Fallback на базовый алгоритм
	return await postRepository.getFeedRecommendations({
		userId: restOpts.userId,
		limit: restOpts.limit,
		excludePostIds: restOpts.excludePostIds,
		cursor: restOpts.cursor,
		postType: restOpts.postType,
	})
}

/**
 * Сохранение рекомендации для анализа ML
 */
type SaveRecommendationOpts = {
	userId?: string | null
	postId: string
	score: number
	shownAt: Date
}

export const saveRecommendation = async (opts: SaveRecommendationOpts) => {
	await recommendationRepository.savePostRecommendation({
		userId: opts.userId,
		postId: opts.postId,
		score: opts.score,
		shownAt: opts.shownAt,
	})
}

