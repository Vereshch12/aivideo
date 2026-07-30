import { BALANCE_CACHE_DURATION, BALANCE_DEBOUNCE_DELAY } from '../constants';

class BalanceCache {
  private lastLoadTime: number = 0;
  private loadPromise: Promise<void> | null = null;
  private loadTimeout: NodeJS.Timeout | null = null;

  isFresh(): boolean {
    return Date.now() - this.lastLoadTime < BALANCE_CACHE_DURATION;
  }

  getActivePromise(): Promise<void> | null {
    // Если идет активный запрос (не дебаунс), возвращаем его
    if (this.loadPromise && !this.loadTimeout) {
      return this.loadPromise;
    }
    return null;
  }

  scheduleLoad(loadFn: () => Promise<void>): Promise<void> {
    // Отменяем предыдущий отложенный запрос
    if (this.loadTimeout) {
      clearTimeout(this.loadTimeout);
      this.loadTimeout = null;
    }

    // Создаем новое промис для отслеживания активного запроса
    this.loadPromise = new Promise<void>(async (resolve) => {
      this.loadTimeout = setTimeout(async () => {
        try {
          // Проверяем кеш еще раз перед реальным запросом
          if (this.isFresh()) {
            resolve();
            this.cleanup();
            return;
          }

          await loadFn();
          this.lastLoadTime = Date.now();
        } catch (error) {
          // Ошибка обрабатывается в loadFn
        } finally {
          resolve();
          this.cleanup();
        }
      }, BALANCE_DEBOUNCE_DELAY);
    });

    return this.loadPromise;
  }

  updateCacheTime(): void {
    this.lastLoadTime = Date.now();
  }

  private cleanup(): void {
    this.loadPromise = null;
    this.loadTimeout = null;
  }
}

export const balanceCache = new BalanceCache();
