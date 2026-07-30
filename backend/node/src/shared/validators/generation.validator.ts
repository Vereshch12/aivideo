/**
 * Валидаторы для генерации контента
 */

import { validateString, validateNumber, validateId } from './common.validator'

export interface CreateGenerationRequest {
	prompt: string
	llm_model?: string  // Модель для генерации сценария
	video_model?: string  // Модель для генерации видео
	model?: string  // Старый формат для обратной совместимости
	parameters?: Record<string, unknown>
	preferLocal?: boolean
}

/**
 * Валидация запроса на создание задачи генерации
 */
export const validateCreateGenerationRequest = (body: unknown): CreateGenerationRequest => {
	if (!body || typeof body !== 'object') {
		throw new Error('Request body must be an object')
	}

	const obj = body as Record<string, unknown>

	// Валидация моделей - если не указаны, используем значения по умолчанию
	const llmModelValue = obj.llm_model || obj.model
	const videoModelValue = obj.video_model
	
	return {
		prompt: validateString(obj.prompt, 'prompt', 1, 1000),
		llm_model: llmModelValue && typeof llmModelValue === 'string' 
			? validateString(llmModelValue, 'llm_model', 1, 50) 
			: 'local',
		// video_model опционален - может быть не указан при первой генерации сценария
		video_model: videoModelValue && typeof videoModelValue === 'string'
			? validateString(videoModelValue, 'video_model', 1, 50)
			: (videoModelValue === undefined ? undefined : 'text-to-video-base'), // undefined если не передан, иначе 'text-to-video-base' по умолчанию
		model: obj.model && typeof obj.model === 'string'
			? validateString(obj.model, 'model', 1, 50)
			: 'local',  // Для обратной совместимости
		parameters: obj.parameters && typeof obj.parameters === 'object' ? (obj.parameters as Record<string, unknown>) : {},
		preferLocal: obj.preferLocal === true || obj.preferLocal === 'true',
	}
}

