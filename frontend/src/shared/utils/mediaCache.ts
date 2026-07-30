/**
 * Кеш для медиа-файлов
 * Предотвращает повторную загрузку уже загруженных медиа
 */

interface CachedMedia {
  url: string;
  loaded: boolean;
  timestamp: number;
}

class MediaCache {
  private cache: Map<string, CachedMedia> = new Map();
  private maxSize = 100; // Максимальное количество кешированных элементов
  private maxAge = 30 * 60 * 1000; // 30 минут

  /**
   * Проверяет, загружено ли медиа
   */
  isLoaded(url: string): boolean {
    const cached = this.cache.get(url);
    if (!cached) return false;

    // Проверяем возраст кеша
    const age = Date.now() - cached.timestamp;
    if (age > this.maxAge) {
      this.cache.delete(url);
      return false;
    }

    return cached.loaded;
  }

  /**
   * Помечает медиа как загруженное
   */
  markAsLoaded(url: string): void {
    // Очищаем старые записи если кеш переполнен
    if (this.cache.size >= this.maxSize) {
      this.cleanup();
    }

    this.cache.set(url, {
      url,
      loaded: true,
      timestamp: Date.now(),
    });
  }

  /**
   * Очищает старые записи из кеша
   */
  private cleanup(): void {
    const now = Date.now();
    const entriesToDelete: string[] = [];

    this.cache.forEach((cached, url) => {
      const age = now - cached.timestamp;
      if (age > this.maxAge) {
        entriesToDelete.push(url);
      }
    });

    entriesToDelete.forEach((url) => this.cache.delete(url));

    // Если все еще переполнен, удаляем самые старые
    if (this.cache.size >= this.maxSize) {
      const sortedEntries = Array.from(this.cache.entries()).sort(
        (a, b) => a[1].timestamp - b[1].timestamp
      );
      const toRemove = sortedEntries.slice(0, this.maxSize / 2);
      toRemove.forEach(([url]) => this.cache.delete(url));
    }
  }

  /**
   * Очищает весь кеш
   */
  clear(): void {
    this.cache.clear();
  }
}

export const mediaCache = new MediaCache();

