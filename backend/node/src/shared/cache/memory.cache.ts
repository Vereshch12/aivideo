/**
 * In-memory кеш (для development или fallback)
 * TODO сделать через Redis
 */

import { ICache } from './cache.interface'

interface CacheEntry {
	value: unknown
	expiresAt?: number
}

export class MemoryCache implements ICache {
	private cache = new Map<string, CacheEntry>()

	async get<T>(key: string): Promise<T | null> {
		const entry = this.cache.get(key)

		if (!entry) {
			return null
		}

		// Проверяем TTL
		if (entry.expiresAt && entry.expiresAt < Date.now()) {
			this.cache.delete(key)
			return null
		}

		return entry.value as T
	}

	async set(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
		const entry: CacheEntry = {
			value,
		}

		if (ttlSeconds) {
			entry.expiresAt = Date.now() + ttlSeconds * 1000
		}

		this.cache.set(key, entry)
	}

	async delete(key: string): Promise<void> {
		this.cache.delete(key)
	}

	async exists(key: string): Promise<boolean> {
		const entry = this.cache.get(key)
		if (!entry) return false

		// Проверяем TTL
		if (entry.expiresAt && entry.expiresAt < Date.now()) {
			this.cache.delete(key)
			return false
		}

		return true
	}

	async increment(key: string, by = 1): Promise<number> {
		const current = await this.get<number>(key)
		const newValue = (current || 0) + by
		await this.set(key, newValue)
		return newValue
	}

	async decrement(key: string, by = 1): Promise<number> {
		return this.increment(key, -by)
	}

	async clear(): Promise<void> {
		this.cache.clear()
	}
}

