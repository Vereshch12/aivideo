/**
 * Сервис для записи аналитических событий в ClickHouse
 */
import { getClickHouseClient, isClickHouseEnabled } from '../db/clickhouse'
import { logger } from '../shared/logger/logger'

export interface AnalyticsEvent {
	event_type: string
	event_category: 'click' | 'view' | 'action' | 'search' | 'generation' | 'publish' | 'engagement'
	element_id?: string
	element_text?: string
	element_type?: string
	page_path?: string
	page_title?: string
	user_id?: string | null
	session_id?: string
	post_id?: string | null
	profile_id?: string | null
	search_query?: string | null
	generation_id?: string | null
	properties?: Record<string, any>
	device_type?: string
	browser?: string
	browser_version?: string
	os?: string
	os_version?: string
	screen_width?: number
	screen_height?: number
	referrer?: string
	utm_source?: string | null
	utm_medium?: string | null
	utm_campaign?: string | null
	ip?: string
}

/**
 * Записать событие в ClickHouse
 */
export const recordEvent = async (event: AnalyticsEvent): Promise<void> => {
	if (!isClickHouseEnabled()) {
		// В dev режиме можно логировать, но не падать
		if (process.env.NODE_ENV === 'development') {
			logger.debug('Analytics event (ClickHouse disabled):', {
				event_type: event.event_type,
				event_category: event.event_category,
				element_id: event.element_id,
			})
		}
		return
	}

	const client = getClickHouseClient()
	if (!client) {
		return
	}

	try {
		// Получаем данные из браузера если есть
		const timestamp = new Date()
		
		await client.insert({
			table: 'events',
			values: [{
				timestamp: timestamp.toISOString().replace('T', ' ').substring(0, 19),
				event_type: event.event_type,
				event_category: event.event_category,
				element_id: event.element_id || '',
				element_text: event.element_text || '',
				element_type: event.element_type || '',
				page_path: event.page_path || '',
				page_title: event.page_title || '',
				user_id: event.user_id || null,
				session_id: event.session_id || '',
				post_id: event.post_id || null,
				profile_id: event.profile_id || null,
				search_query: event.search_query || null,
				generation_id: event.generation_id || null,
				properties: event.properties ? JSON.stringify(event.properties) : '{}',
				device_type: event.device_type || 'unknown',
				browser: event.browser || 'unknown',
				browser_version: event.browser_version || '',
				os: event.os || 'unknown',
				os_version: event.os_version || '',
				screen_width: event.screen_width || null,
				screen_height: event.screen_height || null,
				referrer: event.referrer || '',
				utm_source: event.utm_source || null,
				utm_medium: event.utm_medium || null,
				utm_campaign: event.utm_campaign || null,
				ip: event.ip || '',
			}],
			format: 'JSONEachRow',
		})
	} catch (error) {
		// Логируем ошибку, но не прерываем выполнение
		logger.error('Failed to record analytics event', error as Error, { event_type: event.event_type })
	}
}

/**
 * Записать несколько событий батчем (для производительности)
 */
export const recordEventsBatch = async (events: AnalyticsEvent[]): Promise<void> => {
	if (!isClickHouseEnabled() || events.length === 0) {
		return
	}

	const client = getClickHouseClient()
	if (!client) {
		return
	}

	try {
		const timestamp = new Date()
		const values = events.map(event => ({
			timestamp: timestamp.toISOString().replace('T', ' ').substring(0, 19),
			event_type: event.event_type,
			event_category: event.event_category,
			element_id: event.element_id || '',
			element_text: event.element_text || '',
			element_type: event.element_type || '',
			page_path: event.page_path || '',
			page_title: event.page_title || '',
			user_id: event.user_id || null,
			session_id: event.session_id || '',
			post_id: event.post_id || null,
			profile_id: event.profile_id || null,
			search_query: event.search_query || null,
			generation_id: event.generation_id || null,
			properties: event.properties ? JSON.stringify(event.properties) : '{}',
			device_type: event.device_type || 'unknown',
			browser: event.browser || 'unknown',
			browser_version: event.browser_version || '',
			os: event.os || 'unknown',
			os_version: event.os_version || '',
			screen_width: event.screen_width || null,
			screen_height: event.screen_height || null,
			referrer: event.referrer || '',
			utm_source: event.utm_source || null,
			utm_medium: event.utm_medium || null,
			utm_campaign: event.utm_campaign || null,
			ip: event.ip || '',
		}))

		await client.insert({
			table: 'events',
			values,
			format: 'JSONEachRow',
		})
	} catch (error) {
		logger.error('Failed to record analytics events batch', error as Error, { count: events.length })
	}
}

/**
 * Вспомогательные функции для создания событий
 */
export const createClickEvent = (
	elementId: string,
	elementText: string,
	elementType: string,
	pagePath: string,
	options?: Partial<AnalyticsEvent>
): AnalyticsEvent => ({
	event_type: 'click',
	event_category: 'click',
	element_id: elementId,
	element_text: elementText,
	element_type: elementType,
	page_path: pagePath,
	...options,
})

export const createViewEvent = (
	pagePath: string,
	pageTitle: string,
	options?: Partial<AnalyticsEvent>
): AnalyticsEvent => ({
	event_type: 'page_view',
	event_category: 'view',
	page_path: pagePath,
	page_title: pageTitle,
	...options,
})

export const createSearchEvent = (
	query: string,
	pagePath: string,
	options?: Partial<AnalyticsEvent>
): AnalyticsEvent => ({
	event_type: 'search',
	event_category: 'search',
	search_query: query,
	page_path: pagePath,
	...options,
})

export const createGenerationEvent = (
	generationId: string,
	action: 'start' | 'complete' | 'fail',
	pagePath: string,
	options?: Partial<AnalyticsEvent>
): AnalyticsEvent => ({
	event_type: `generation_${action}`,
	event_category: 'generation',
	generation_id: generationId,
	page_path: pagePath,
	...options,
})

export const createPublishEvent = (
	postId: string,
	pagePath: string,
	options?: Partial<AnalyticsEvent>
): AnalyticsEvent => ({
	event_type: 'post_publish',
	event_category: 'publish',
	post_id: postId,
	page_path: pagePath,
	...options,
})
