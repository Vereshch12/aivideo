/**
 * Фабрика для создания очереди
 * Автоматически выбирает Redis/Bull или Memory в зависимости от конфига
 */

import { appConfig } from '../config/app.config'
import { IQueue } from './queue.interface'
import { MemoryQueue } from './memory.queue'

// Bull queue будет добавлен позже

/**
 * Создание экземпляра очереди
 */
export const createQueue = (): IQueue => {
	if (appConfig.redis.enabled) {
		// TODO: Вернуть BullQueue когда добавим bull
		// return new BullQueue(appConfig.redis)
		return new MemoryQueue()
	}

	return new MemoryQueue()
}

/**
 * Singleton instance очереди
 */
export const queue = createQueue()

