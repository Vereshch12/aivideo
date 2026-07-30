/**
 * Сервис для отправки аналитических событий на бэкенд
 */
import { apiClient } from '../api'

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

class AnalyticsService {
	private sessionId: string
	private queue: AnalyticsEvent[] = []
	private flushInterval: NodeJS.Timeout | null = null
	private flushTimeout: NodeJS.Timeout | null = null
	private readonly FLUSH_INTERVAL_MS = 30000 // 30 секунд (РАДИКАЛЬНО УВЕЛИЧЕНО)
	private readonly BATCH_SIZE = 50 // Увеличено для батчинга
	private readonly DEBOUNCE_MS = 5000 // Дебаунс 5 секунд (РАДИКАЛЬНО УВЕЛИЧЕНО)
	private pageViewStartTime: number = 0
	private currentPagePath: string = ''
	private pageViewTimer: NodeJS.Timeout | null = null

	constructor() {
		// Генерируем session ID при инициализации
		this.sessionId = this.generateSessionId()
		
		// Восстанавливаем session ID из localStorage если есть
		if (typeof window !== 'undefined') {
			const savedSessionId = localStorage.getItem('analytics_session_id')
			if (savedSessionId) {
				this.sessionId = savedSessionId
			} else {
				localStorage.setItem('analytics_session_id', this.sessionId)
			}

			// Запускаем периодическую отправку батчей
			this.startFlushInterval()
		}
	}

	private generateSessionId(): string {
		return `session_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
	}

	private startFlushInterval(): void {
		if (this.flushInterval) {
			clearInterval(this.flushInterval)
		}

		this.flushInterval = setInterval(() => {
			this.flush()
		}, this.FLUSH_INTERVAL_MS)
	}

	private async flush(): Promise<void> {
		if (this.queue.length === 0) {
			return
		}

		// Очищаем таймер дебаунса
		if (this.flushTimeout) {
			clearTimeout(this.flushTimeout)
			this.flushTimeout = null
		}

		// Берем все события из очереди (или батч)
		const eventsToSend = this.queue.splice(0, this.BATCH_SIZE)

		// Отправляем все события одним батч-запросом (если бэкенд поддерживает)
		// Или отправляем последовательно, но с ограничением
		try {
			// Отправляем события батчем (если бэкенд поддерживает batch endpoint)
			// Иначе отправляем по одному, но с задержкой между запросами
			// ФИЛЬТРУЕМ post_view события - они отключены
			const filteredEvents = eventsToSend.filter(event => event.event_type !== 'post_view');
			
			for (let i = 0; i < filteredEvents.length; i++) {
				const event = filteredEvents[i]
				try {
					await apiClient.post('/api/analytics/event', event)
					// РАДИКАЛЬНО УВЕЛИЧЕНА задержка между запросами
					if (i < filteredEvents.length - 1) {
						await new Promise(resolve => setTimeout(resolve, 200))
					}
				} catch (error) {
					// В случае ошибки логируем, но не возвращаем в очередь для избежания зацикливания
					console.error('Failed to send analytics event:', error)
				}
			}
		} catch (error) {
			console.error('Failed to flush analytics events:', error)
		}
	}

	private getBrowserInfo(): { browser: string; browser_version: string; os: string; os_version: string } {
		if (typeof window === 'undefined') {
			return { browser: 'unknown', browser_version: '', os: 'unknown', os_version: '' }
		}

		const ua = navigator.userAgent
		let browser = 'unknown'
		let browser_version = ''
		let os = 'unknown'
		let os_version = ''

		// Определяем браузер
		if (ua.includes('Chrome') && !ua.includes('Edg')) {
			browser = 'Chrome'
			const match = ua.match(/Chrome\/(\d+)/)
			browser_version = match ? match[1] : ''
		} else if (ua.includes('Firefox')) {
			browser = 'Firefox'
			const match = ua.match(/Firefox\/(\d+)/)
			browser_version = match ? match[1] : ''
		} else if (ua.includes('Safari') && !ua.includes('Chrome')) {
			browser = 'Safari'
			const match = ua.match(/Version\/(\d+)/)
			browser_version = match ? match[1] : ''
		} else if (ua.includes('Edg')) {
			browser = 'Edge'
			const match = ua.match(/Edg\/(\d+)/)
			browser_version = match ? match[1] : ''
		}

		// Определяем ОС
		if (ua.includes('Windows')) {
			os = 'Windows'
			const match = ua.match(/Windows NT (\d+\.\d+)/)
			os_version = match ? match[1] : ''
		} else if (ua.includes('Mac OS X')) {
			os = 'macOS'
			const match = ua.match(/Mac OS X (\d+[._]\d+)/)
			os_version = match ? match[1].replace('_', '.') : ''
		} else if (ua.includes('Linux')) {
			os = 'Linux'
		} else if (ua.includes('Android')) {
			os = 'Android'
			const match = ua.match(/Android (\d+\.\d+)/)
			os_version = match ? match[1] : ''
		} else if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) {
			os = 'iOS'
			const match = ua.match(/OS (\d+[._]\d+)/)
			os_version = match ? match[1].replace('_', '.') : ''
		}

		return { browser, browser_version, os, os_version }
	}

	private getDeviceType(): string {
		if (typeof window === 'undefined') {
			return 'unknown'
		}

		const width = window.innerWidth
		if (width < 768) {
			return 'mobile'
		} else if (width < 1024) {
			return 'tablet'
		}
		return 'desktop'
	}

	private getUtmParams(): { utm_source: string | null; utm_medium: string | null; utm_campaign: string | null } {
		if (typeof window === 'undefined') {
			return { utm_source: null, utm_medium: null, utm_campaign: null }
		}

		const params = new URLSearchParams(window.location.search)
		return {
			utm_source: params.get('utm_source'),
			utm_medium: params.get('utm_medium'),
			utm_campaign: params.get('utm_campaign'),
		}
	}

	private enrichEvent(event: Partial<AnalyticsEvent>): AnalyticsEvent {
		const browserInfo = this.getBrowserInfo()
		const utmParams = this.getUtmParams()
		const userId = this.getUserId()

		return {
			event_type: event.event_type || 'unknown',
			event_category: event.event_category || 'action',
			session_id: this.sessionId,
			user_id: userId || event.user_id || null,
			page_path: typeof window !== 'undefined' ? window.location.pathname : '',
			page_title: typeof window !== 'undefined' ? document.title : '',
			referrer: typeof window !== 'undefined' ? document.referrer : '',
			device_type: this.getDeviceType(),
			screen_width: typeof window !== 'undefined' ? window.innerWidth : undefined,
			screen_height: typeof window !== 'undefined' ? window.innerHeight : undefined,
			...browserInfo,
			...utmParams,
			...event,
		}
	}

	/**
	 * Отправить событие (добавляется в очередь и отправляется батчем)
	 */
	track(event: Partial<AnalyticsEvent>): void {
		const enrichedEvent = this.enrichEvent(event)
		this.queue.push(enrichedEvent)

		// Очищаем предыдущий таймер дебаунса
		if (this.flushTimeout) {
			clearTimeout(this.flushTimeout)
		}

		// Если очередь достигла размера батча, отправляем сразу
		if (this.queue.length >= this.BATCH_SIZE) {
			this.flush()
		} else {
			// Иначе устанавливаем дебаунс для отправки
			this.flushTimeout = setTimeout(() => {
				this.flush()
			}, this.DEBOUNCE_MS)
		}
	}

	/**
	 * Отправить событие немедленно (для критичных событий)
	 */
	async trackImmediate(event: Partial<AnalyticsEvent>): Promise<void> {
		const enrichedEvent = this.enrichEvent(event)
		try {
			await apiClient.post('/api/analytics/event', enrichedEvent)
		} catch (error) {
			console.error('Failed to send analytics event immediately:', error)
		}
	}

	/**
	 * Отследить клик
	 */
	trackClick(elementId: string, elementText: string, elementType: string, properties?: Record<string, any>): void {
		this.track({
			event_type: 'click',
			event_category: 'click',
			element_id: elementId,
			element_text: elementText,
			element_type: elementType,
			properties,
		})
	}

	/**
	 * Отследить просмотр страницы с временем на странице
	 */
	trackPageView(pagePath?: string, pageTitle?: string): void {
		// Отправляем время на предыдущей странице если есть
		if (this.currentPagePath && this.pageViewStartTime > 0) {
			const duration = Date.now() - this.pageViewStartTime
			this.track({
				event_type: 'page_view_end',
				event_category: 'view',
				page_path: this.currentPagePath,
				properties: { duration_ms: duration, duration_seconds: Math.round(duration / 1000) },
			})
		}

		// Очищаем предыдущий таймер
		if (this.pageViewTimer) {
			clearInterval(this.pageViewTimer)
		}

		// Запоминаем новую страницу и время начала
		this.currentPagePath = pagePath || ''
		this.pageViewStartTime = Date.now()

		// Отслеживаем начало просмотра
		this.track({
			event_type: 'page_view',
			event_category: 'view',
			page_path: pagePath,
			page_title: pageTitle,
		})

		// Отправляем периодические обновления времени на странице (каждые 30 секунд)
		this.pageViewTimer = setInterval(() => {
			if (this.currentPagePath && this.pageViewStartTime > 0) {
				const duration = Date.now() - this.pageViewStartTime
				this.track({
					event_type: 'page_view_heartbeat',
					event_category: 'view',
					page_path: this.currentPagePath,
					properties: { duration_ms: duration, duration_seconds: Math.round(duration / 1000) },
				})
			}
		}, 30000) // 30 секунд

		// Отправляем время при уходе со страницы (beforeunload)
		if (typeof window !== 'undefined') {
			window.addEventListener('beforeunload', () => {
				if (this.currentPagePath && this.pageViewStartTime > 0) {
					const duration = Date.now() - this.pageViewStartTime
					// Используем sendBeacon для надежной отправки при закрытии страницы
					const event = this.enrichEvent({
						event_type: 'page_view_end',
						event_category: 'view',
						page_path: this.currentPagePath,
						properties: { duration_ms: duration, duration_seconds: Math.round(duration / 1000) },
					})
					
					const blob = new Blob([JSON.stringify(event)], { type: 'application/json' })
					navigator.sendBeacon('/api/analytics/event', blob)
				}
			})
		}
	}

	/**
	 * Отследить поиск
	 */
	trackSearch(query: string, properties?: Record<string, any>): void {
		this.track({
			event_type: 'search',
			event_category: 'search',
			search_query: query,
			properties,
		})
	}

	/**
	 * Отследить генерацию
	 */
	trackGeneration(generationId: string, action: 'start' | 'complete' | 'fail', properties?: Record<string, any>): void {
		this.track({
			event_type: `generation_${action}`,
			event_category: 'generation',
			generation_id: generationId,
			properties,
		})
	}

	/**
	 * Отследить публикацию
	 */
	trackPublish(postId: string, properties?: Record<string, any>): void {
		this.track({
			event_type: 'post_publish',
			event_category: 'publish',
			post_id: postId,
			properties,
		})
	}

	/**
	 * Установить user_id для всех последующих событий
	 */
	setUserId(userId: string | null): void {
		// User ID будет добавляться автоматически в enrichEvent если нужно
		// Здесь можно сохранить в localStorage для использования
		if (typeof window !== 'undefined') {
			if (userId) {
				localStorage.setItem('analytics_user_id', userId)
			} else {
				localStorage.removeItem('analytics_user_id')
			}
		}
	}

	/**
	 * Получить user_id из localStorage
	 */
	getUserId(): string | null {
		if (typeof window !== 'undefined') {
			return localStorage.getItem('analytics_user_id')
		}
		return null
	}
}

export const analyticsService = new AnalyticsService()
