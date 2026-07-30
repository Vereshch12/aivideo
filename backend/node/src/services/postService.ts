/**
 * Сервис для работы с публикациями (постами)
 */
import { postRepository } from '../features/post/lib/repositories/post.repository'
import { logger } from '../shared/logger/logger'

/**
 * Сохранение публикации с медиа
 */
type SavePostOpts = {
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

export const savePost = async (opts: SavePostOpts) => {
	return await postRepository.save({
		caption: opts.caption,
		description: opts.description,
		postType: opts.postType || 'media',
		createdByUserId: opts.createdByUserId,
		originalPrompt: opts.originalPrompt,
		originalScenario: opts.originalScenario,
		productAssociations: opts.productAssociations,
		media: opts.media,
	})
}

/**
 * Регистрация просмотра публикации
 */
type RecordViewOpts = {
	postId: string
	userId?: string | null
	viewDurationSeconds: number
	isRandomFeed?: boolean
}

export const recordView = async (opts: RecordViewOpts) => {
	await postRepository.recordView({
		postId: opts.postId,
		userId: opts.userId,
		viewDurationSeconds: opts.viewDurationSeconds,
		isRandomFeed: opts.isRandomFeed,
	})
	return { success: true }
}

/**
 * Проверка, был ли уже просмотр публикации пользователем
 */
export const hasUserViewedPost = async (
	postId: string,
	userId: string
): Promise<boolean> => {
	return await postRepository.hasUserViewedPost(postId, userId)
}

/**
 * Получение публикаций пользователя
 */
export const getUserPosts = async (
	userId: string, 
	limit = 50,
	cursor?: number,
	postType?: 'media' | 'prompt' | 'scenario'
) => {
	return await postRepository.findByUserId(userId, limit, cursor, postType)
}

export const getUserPostStats = async (userId: string) => {
	return await postRepository.getUserPostStats(userId)
}

type LikesMetadataOpts = {
	postIds: string[]
	userId?: string | null
}

export const getPostLikesMetadata = async ({
	postIds,
	userId = null,
}: LikesMetadataOpts) => {
	return await postRepository.getLikesMetadata({ postIds, userId })
}

export const getPostCommentsCountMap = async ({
	postIds,
}: { postIds: string[] }) => {
	return await postRepository.getCommentsCountMap({ postIds })
}

type LikeMutationResult = {
	likesCount: number
	liked: boolean
}

export const likePost = async (
	postId: string,
	userId: string
): Promise<LikeMutationResult> => {
	return await postRepository.likePost(postId, userId)
}

export const unlikePost = async (
	postId: string,
	userId: string
): Promise<LikeMutationResult> => {
	return await postRepository.unlikePost(postId, userId)
}

/**
 * Получение публикации по ID
 */
export const getPostById = async (postId: string) => {
	const id = parseInt(postId, 10)
	if (isNaN(id)) {
		return null
	}
	return await postRepository.findById(id)
}

/**
 * Удаление публикации
 */
export const deletePost = async (postId: string, userId: string) => {
	return await postRepository.delete(postId, userId)
}

/**
 * Проверка на дубликаты постов
 */
export const checkDuplicatePost = async (
	userId: string,
	postType: 'media' | 'prompt' | 'scenario',
	data: {
		originalPrompt?: string | null
		originalScenario?: any | null
		prompt?: string | null
		scenario?: any[] | null
	}
): Promise<{ isDuplicate: boolean; error?: string }> => {
	try {
		const lastPost = await postRepository.findLastPostByUser(userId, postType)
		
		if (!lastPost) {
			return { isDuplicate: false }
		}

		// Проверка для prompt постов - сравниваем текст промпта
		if (postType === 'prompt') {
			const newPrompt = (data.prompt || data.originalPrompt || '').trim().toLowerCase()
			const lastPrompt = (lastPost.original_prompt || lastPost.caption || '').trim().toLowerCase()
			
			if (newPrompt === lastPrompt && newPrompt.length > 0) {
				return { 
					isDuplicate: true, 
					error: 'You have already published this prompt. Please wait before publishing the same content again.' 
				}
			}
		}

		// Проверка для scenario постов - проверяем совпадение хотя бы одной сцены
		if (postType === 'scenario') {
			const newScenario = data.scenario || (data.originalScenario && Array.isArray(data.originalScenario) ? data.originalScenario : null)
			
			if (!newScenario || !Array.isArray(newScenario) || newScenario.length === 0) {
				return { isDuplicate: false }
			}

			// Парсим lastScenario из original_scenario
			let lastScenario: any[] = []
			try {
				if (lastPost.original_scenario) {
					const parsed = typeof lastPost.original_scenario === 'string' 
						? JSON.parse(lastPost.original_scenario) 
						: lastPost.original_scenario
					if (Array.isArray(parsed)) {
						lastScenario = parsed
					}
				}
			} catch (e) {
				// Игнорируем ошибки парсинга
			}

			if (lastScenario.length > 0) {
				// Нормализуем сцены для сравнения (убираем пробелы, приводим к нижнему регистру)
				const normalizeScene = (scene: any): string => {
					const description = (scene?.description || scene?.scene || '').trim().toLowerCase()
					return description
				}

				const newScenesNormalized = newScenario.map(normalizeScene).filter(s => s.length > 0)
				const lastScenesNormalized = lastScenario.map(normalizeScene).filter(s => s.length > 0)

				// Проверяем есть ли хотя бы одно совпадение
				const hasMatch = newScenesNormalized.some(newScene => 
					lastScenesNormalized.some(lastScene => lastScene === newScene)
				)

				if (hasMatch) {
					return { 
						isDuplicate: true, 
						error: 'You have already published a scenario with similar scenes. Please wait before publishing similar content again.' 
					}
				}
			}
		}

		// Проверка для media постов - сравниваем originalPrompt и originalScenario
		if (postType === 'media') {
			const newPrompt = (data.originalPrompt || '').trim().toLowerCase()
			const lastPrompt = (lastPost.original_prompt || '').trim().toLowerCase()
			
			if (newPrompt === lastPrompt && newPrompt.length > 0) {
				return { 
					isDuplicate: true, 
					error: 'You have already published a media post with this prompt. Please wait before publishing the same content again.' 
				}
			}

			// Если есть originalScenario, проверяем его тоже
			if (data.originalScenario) {
				let lastScenario: any = null
				try {
					if (lastPost.original_scenario) {
						lastScenario = typeof lastPost.original_scenario === 'string' 
							? JSON.parse(lastPost.original_scenario) 
							: lastPost.original_scenario
					}
				} catch (e) {
					// Игнорируем ошибки парсинга
				}

				if (lastScenario) {
					// Сравниваем структуру сценариев (хотя бы одно совпадение сцен)
					const newScenario = Array.isArray(data.originalScenario) ? data.originalScenario : []
					const lastScenarioArray = Array.isArray(lastScenario) ? lastScenario : []

					if (newScenario.length > 0 && lastScenarioArray.length > 0) {
						const normalizeScene = (scene: any): string => {
							const description = (scene?.description || scene?.scene || '').trim().toLowerCase()
							return description
						}

						const newScenesNormalized = newScenario.map(normalizeScene).filter(s => s.length > 0)
						const lastScenesNormalized = lastScenarioArray.map(normalizeScene).filter(s => s.length > 0)

						const hasMatch = newScenesNormalized.some(newScene => 
							lastScenesNormalized.some(lastScene => lastScene === newScene)
						)

						if (hasMatch) {
							return { 
								isDuplicate: true, 
								error: 'You have already published a media post with similar scenario. Please wait before publishing similar content again.' 
							}
						}
					}
				}
			}
		}

		return { isDuplicate: false }
	} catch (error: any) {
		// В случае ошибки позволяем публикацию (fail open)
		return { isDuplicate: false }
	}
}

