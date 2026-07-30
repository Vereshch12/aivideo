/**
 * Кеш для отслеживания загруженных медиа в постах
 * Хранит какие медиа уже загружены для каждого поста
 * Оптимизирован для предотвращения переполнения памяти
 */

interface PostMediaCacheEntry {
	indices: Set<number>;
	lastAccessTime: number;
}

class PostMediaCache {
	private loadedMedia: Map<string, PostMediaCacheEntry> = new Map();
	private readonly MAX_MEDIA_PER_POST = 10; // Максимум медиа в одном посте (текущее + по 4-5 в каждую сторону)
	private readonly MAX_POSTS = 8; // Максимум постов в кеше (было 10)
	private readonly CLEANUP_INTERVAL = 30000; // Очистка каждые 30 секунд
	private cleanupTimer: NodeJS.Timeout | null = null;

	constructor() {
		// Запускаем периодическую очистку
		this.startCleanupTimer();
	}

	/**
	 * Получает загруженные индексы медиа для поста
	 */
	getLoadedIndices(postId: string): Set<number> {
		const entry = this.loadedMedia.get(postId);
		if (entry) {
			entry.lastAccessTime = Date.now();
			return entry.indices;
		}
		return new Set();
	}

	/**
	 * Добавляет индекс медиа в загруженные для поста
	 * Загружаем только текущее медиа для активного поста
	 * Для остальных постов загружаем только индекс 0
	 */
	addLoadedIndex(postId: string, index: number, currentIndex: number, mediaCount: number): void {
		if (!this.loadedMedia.has(postId)) {
			this.loadedMedia.set(postId, {
				indices: new Set(),
				lastAccessTime: Date.now(),
			});
		}

		const entry = this.loadedMedia.get(postId)!;
		entry.lastAccessTime = Date.now();

		// Очищаем все медиа кроме нужного
		// Для текущего поста - оставляем только текущее медиа
		// Для остальных - только индекс 0
		const indicesToKeep = new Set<number>();
		
		// Определяем, какие индексы нужно оставить
		if (index === currentIndex) {
			// Это текущее медиа - оставляем только его
			indicesToKeep.add(currentIndex);
		} else {
			// Это не текущее медиа - оставляем только индекс 0
			indicesToKeep.add(0);
		}

		// Очищаем все остальные индексы
		const indicesToRemove: number[] = [];
		entry.indices.forEach((idx) => {
			if (!indicesToKeep.has(idx)) {
				indicesToRemove.push(idx);
			}
		});
		indicesToRemove.forEach((idx) => entry.indices.delete(idx));

		// Добавляем нужный индекс
		if (indicesToKeep.has(index)) {
			entry.indices.add(index);
		}
	}

	/**
	 * Проверяет, загружено ли медиа с данным индексом для поста
	 */
	isIndexLoaded(postId: string, index: number): boolean {
		const entry = this.loadedMedia.get(postId);
		return entry ? entry.indices.has(index) : false;
	}

	/**
	 * Инициализирует пост - загружаем только первое медиа (индекс 0)
	 */
	initializePost(postId: string, mediaCount: number, initialCount: number = 1): void {
		if (this.loadedMedia.has(postId)) {
			const entry = this.loadedMedia.get(postId)!;
			entry.lastAccessTime = Date.now();
			// Очищаем все кроме индекса 0
			const indicesToRemove: number[] = [];
			entry.indices.forEach((idx) => {
				if (idx !== 0) {
					indicesToRemove.push(idx);
				}
			});
			indicesToRemove.forEach((idx) => entry.indices.delete(idx));
			// Добавляем индекс 0 если его нет
			if (mediaCount > 0) {
				entry.indices.add(0);
			}
			return;
		}

		// Проверяем лимит постов
		if (this.loadedMedia.size >= this.MAX_POSTS) {
			this.cleanupOldPosts();
		}

		// Загружаем только первое медиа (индекс 0)
		const indices = new Set<number>();
		if (mediaCount > 0) {
			indices.add(0);
		}
		this.loadedMedia.set(postId, {
			indices,
			lastAccessTime: Date.now(),
		});
	}

	/**
	 * Очищает медиа для постов, которые далеко от текущего
	 * keepRange - сколько постов оставлять в каждую сторону от текущего
	 */
	cleanupPostsFarFromCurrent(currentPostIds: string[], currentIndex: number, keepRange: number = 2): void {
		if (currentPostIds.length === 0) return;
		
		// Оставляем только посты в диапазоне текущего ± keepRange
		const postsToKeep = new Set<string>();
		
		// Добавляем посты в диапазоне текущего ± keepRange
		const startIndex = Math.max(0, currentIndex - keepRange);
		const endIndex = Math.min(currentPostIds.length - 1, currentIndex + keepRange);
		
		for (let i = startIndex; i <= endIndex; i++) {
			postsToKeep.add(currentPostIds[i]);
		}

		// Удаляем посты вне диапазона
		const postsToRemove: string[] = [];
		this.loadedMedia.forEach((_, postId) => {
			if (!postsToKeep.has(postId)) {
				postsToRemove.push(postId);
			}
		});

		postsToRemove.forEach((postId) => {
			this.loadedMedia.delete(postId);
		});
	}

	/**
	 * Получает список постов для предзагрузки
	 * Возвращает массив ID постов, которые нужно предзагрузить
	 */
	getPostsToPreload(currentPostIds: string[], currentIndex: number, preloadRange: number = 2): string[] {
		if (currentPostIds.length === 0 || currentIndex < 0) return [];
		
		const postsToPreload: string[] = [];
		
		// Предзагружаем посты в диапазоне текущего ± preloadRange
		const startIndex = Math.max(0, currentIndex - preloadRange);
		const endIndex = Math.min(currentPostIds.length - 1, currentIndex + preloadRange);
		
		for (let i = startIndex; i <= endIndex; i++) {
			if (i !== currentIndex) {
				// Предзагружаем только соседние посты, не текущий
				postsToPreload.push(currentPostIds[i]);
			}
		}
		
		return postsToPreload;
	}

	/**
	 * Очищает старые посты (по времени последнего доступа)
	 */
	private cleanupOldPosts(): void {
		if (this.loadedMedia.size <= this.MAX_POSTS) {
			return;
		}

		// Сортируем по времени последнего доступа
		const entries = Array.from(this.loadedMedia.entries())
			.map(([postId, entry]) => ({ postId, lastAccessTime: entry.lastAccessTime }))
			.sort((a, b) => a.lastAccessTime - b.lastAccessTime);

		// Удаляем самые старые
		const toRemove = entries.slice(0, entries.length - this.MAX_POSTS);
		toRemove.forEach(({ postId }) => {
			this.loadedMedia.delete(postId);
		});
	}

	/**
	 * Запускает таймер периодической очистки
	 */
	private startCleanupTimer(): void {
		if (this.cleanupTimer) {
			clearInterval(this.cleanupTimer);
		}
		this.cleanupTimer = setInterval(() => {
			this.cleanupOldPosts();
		}, this.CLEANUP_INTERVAL);
	}

	/**
	 * Очищает все медиа кроме указанного индекса для поста
	 */
	keepOnlyIndex(postId: string, keepIndex: number): void {
		const entry = this.loadedMedia.get(postId);
		if (!entry) return;

		// Очищаем все кроме нужного индекса
		const indicesToRemove: number[] = [];
		entry.indices.forEach((idx) => {
			if (idx !== keepIndex) {
				indicesToRemove.push(idx);
			}
		});
		indicesToRemove.forEach((idx) => entry.indices.delete(idx));
		
		// Добавляем нужный индекс если его нет
		entry.indices.add(keepIndex);
		entry.lastAccessTime = Date.now();
	}

	/**
	 * Очищает кеш для поста
	 */
	clearPost(postId: string): void {
		this.loadedMedia.delete(postId);
	}

	/**
	 * Очищает весь кеш
	 */
	clear(): void {
		this.loadedMedia.clear();
		if (this.cleanupTimer) {
			clearInterval(this.cleanupTimer);
			this.cleanupTimer = null;
		}
	}
}

export const postMediaCache = new PostMediaCache();

