/**
 * Фабрика для создания кеша
 * Автоматически выбирает Redis или Memory в зависимости от конфига
 */

import { appConfig } from '../config/app.config'
import { ICache } from './cache.interface'
import { MemoryCache } from './memory.cache'

// Redis cache будет добавлен позже

/**
 * Создание экземпляра кеша
 */
export const createCache = (): ICache => {
	if (appConfig.redis.enabled) {
		// TODO: Вернуть RedisCache когда добавим ioredis
		// return new RedisCache(appConfig.redis)
		return new MemoryCache()
	}

	return new MemoryCache()
}

/**
 * Singleton instance кеша
 */
export const cache = createCache()

