/**
 * Интерфейс для системы кеширования на будущее
 * Абстракция для легкого переключения между in-memory и Redis
 */

export interface ICache {
	/**
	 * Получить значение по ключу
	 */
	get<T>(key: string): Promise<T | null>

	/**
	 * Установить значение с TTL (в секундах)
	 */
	set(key: string, value: unknown, ttlSeconds?: number): Promise<void>

	/**
	 * Удалить значение
	 */
	delete(key: string): Promise<void>

	/**
	 * Проверить существование ключа
	 */
	exists(key: string): Promise<boolean>

	/**
	 * Увеличить значение (для счетчиков)
	 */
	increment(key: string, by?: number): Promise<number>

	/**
	 * Уменьшить значение
	 */
	decrement(key: string, by?: number): Promise<number>

	/**
	 * Очистить весь кеш (осторожно!)
	 */
	clear(): Promise<void>
}

