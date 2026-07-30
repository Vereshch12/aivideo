/**
 * Event Bus для асинхронных событий
 */

import { logger } from '../logger/logger'
import { EVENT_TYPES } from '../constants'

type EventHandler<T = unknown> = (data: T) => Promise<void> | void

interface EventSubscription {
	id: string
	handler: EventHandler
}

class EventBus {
	private handlers = new Map<string, EventSubscription[]>()

	/**
	 * Подписаться на событие
	 */
	on<T = unknown>(event: string, handler: EventHandler<T>): string {
		if (!this.handlers.has(event)) {
			this.handlers.set(event, [])
		}

		const subscriptionId = `${event}_${Date.now()}_${Math.random()}`
		const subscriptions = this.handlers.get(event)!
		subscriptions.push({
			id: subscriptionId,
			handler: handler as EventHandler,
		})

		logger.debug(`Subscribed to event: ${event}`, { subscriptionId })

		return subscriptionId
	}

	/**
	 * Отписаться от события
	 */
	off(event: string, subscriptionId: string): void {
		const subscriptions = this.handlers.get(event)
		if (!subscriptions) return

		const index = subscriptions.findIndex(sub => sub.id === subscriptionId)
		if (index !== -1) {
			subscriptions.splice(index, 1)
			logger.debug(`Unsubscribed from event: ${event}`, { subscriptionId })
		}
	}

	/**
	 * Отправить событие (синхронно)
	 */
	async emit<T = unknown>(event: string, data: T): Promise<void> {
		const subscriptions = this.handlers.get(event) || []

		if (subscriptions.length === 0) {
			logger.debug(`No handlers for event: ${event}`)
			return
		}

		logger.debug(`Emitting event: ${event}`, { handlersCount: subscriptions.length })

		// Выполняем все handlers параллельно
		const promises = subscriptions.map(async ({ id, handler }) => {
			try {
				await handler(data)
			} catch (error) {
				logger.error(`Error in event handler for ${event}`, error, { subscriptionId: id })
			}
		})

		await Promise.allSettled(promises)
	}

	/**
	 * Отправить событие асинхронно (не блокирует)
	 */
	emitAsync<T = unknown>(event: string, data: T): void {
		this.emit(event, data).catch(error => {
			logger.error(`Error emitting async event: ${event}`, error)
		})
	}

	/**
	 * Очистить все подписки
	 */
	clear(): void {
		this.handlers.clear()
		logger.debug('Event bus cleared')
	}
}

/**
 * Singleton instance Event Bus
 */
export const eventBus = new EventBus()

/**
 * Экспортируем типы событий для удобства
 */
export { EVENT_TYPES }

