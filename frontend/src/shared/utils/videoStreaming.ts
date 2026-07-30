/**
 * Утилита для безопасной загрузки видео через прокси
 * Использует прокси URL для защиты от прямого доступа к оригинальным файлам
 * Поддерживает Range requests для эффективной загрузки через бэкенд
 */
import React from 'react';

/**
 * Получает базовый URL API (тот же, что используется в apiClient)
 */
function getApiBaseUrl(): string {
	if (typeof window === 'undefined') {
		return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
	}
	
	return (
		process.env.NEXT_PUBLIC_API_URL ||
		(window.location.hostname !== 'localhost' ? '' : 'http://localhost:3000')
	);
}

interface VideoStreamOptions {
	onProgress?: (loaded: number, total: number) => void;
	onError?: (error: Error) => void;
}

class VideoStreamCache {
	private proxyCache: Map<string, string> = new Map(); // original URL -> proxy URL
	private loadingPromises: Map<string, Promise<string>> = new Map();

	/**
	 * Получает прокси URL для видео
	 * Возвращает безопасный URL через прокси вместо прямого доступа
	 * Кеширует результат для повторного использования
	 */
	async getProxyUrl(originalUrl: string, options: VideoStreamOptions = {}): Promise<string> {
		// Если уже есть в кеше - возвращаем сразу
		if (this.proxyCache.has(originalUrl)) {
			return this.proxyCache.get(originalUrl)!;
		}

		// Преобразуем оригинальный URL в прокси URL
		try {
			const proxyUrl = this.convertToProxyUrl(originalUrl);
			
			// Логируем для отладки (только в dev режиме)
			if (process.env.NODE_ENV === 'development') {
				console.log('[VideoStream] Converting URL:', {
					original: originalUrl,
					proxy: proxyUrl,
				});
			}
			
			// Кешируем прокси URL
			this.proxyCache.set(originalUrl, proxyUrl);
			
			return proxyUrl;
		} catch (error) {
			console.error('[VideoStream] Failed to convert URL:', originalUrl, error);
			throw error;
		}
	}

	/**
	 * Получает blob URL для видео через прокси (deprecated - используйте getProxyUrl)
	 * Оставлено для обратной совместимости
	 */
	async getBlobUrl(originalUrl: string, options: VideoStreamOptions = {}): Promise<string> {
		// Используем прокси URL напрямую для эффективной загрузки через Range requests
		return this.getProxyUrl(originalUrl, options);
	}


	/**
	 * Преобразует оригинальный URL в прокси URL
	 * Пример: /api/media-posts/video.mp4 -> /api/media/stream/video.mp4
	 * Пример: http://localhost:3000/api/media-posts/video.mp4 -> /api/media/stream/video.mp4
	 */
	private convertToProxyUrl(originalUrl: string): string {
		if (!originalUrl || originalUrl.trim() === '') {
			throw new Error('Invalid video URL: empty URL');
		}

		// Если это уже полный URL, извлекаем путь
		let path = originalUrl.trim();
		try {
			const url = new URL(originalUrl);
			path = url.pathname;
		} catch {
			// Если не валидный URL, используем как есть (относительный путь)
		}

		// Убираем начальный слэш если есть
		path = path.startsWith('/') ? path : `/${path}`;

		// Извлекаем имя файла из пути
		// Убираем /api/media-posts/ префикс если есть
		const mediaPostsPrefix = '/api/media-posts/';
		let filename = '';
		
		if (path.startsWith(mediaPostsPrefix)) {
			// Извлекаем имя файла напрямую после префикса
			filename = path.substring(mediaPostsPrefix.length);
			// Убираем любые дополнительные слэши
			filename = filename.split('/').filter(p => p).join('/');
			// Берем только последнюю часть (имя файла)
			filename = filename.split('/').pop() || filename;
		} else {
			// Если префикс не найден, извлекаем имя файла из пути
			const parts = path.split('/').filter(p => p);
			filename = parts[parts.length - 1] || '';
		}

		// Проверяем валидность имени файла
		if (!filename || filename === '' || filename.includes('/') || filename.includes('\\')) {
			console.error('Failed to extract filename from URL:', {
				original: originalUrl,
				path,
				extracted: filename,
			});
			throw new Error(`Invalid video URL: cannot extract filename from ${originalUrl}`);
		}

		// Используем абсолютный URL с базовым URL API для правильной работы с разными портами
		const apiBaseUrl = getApiBaseUrl();
		const proxyPath = `/api/media/stream/${filename}`;
		
		// Если базовый URL пустой (production), используем относительный путь
		// Иначе используем абсолютный URL
		return apiBaseUrl ? `${apiBaseUrl}${proxyPath}` : proxyPath;
	}

	/**
	 * Очищает прокси URL из кеша
	 */
	revokeBlobUrl(originalUrl: string): void {
		this.proxyCache.delete(originalUrl);
	}

	/**
	 * Очищает весь кеш прокси URL (для освобождения памяти)
	 */
	clear(): void {
		this.proxyCache.clear();
		this.loadingPromises.clear();
	}
}

export const videoStreamCache = new VideoStreamCache();

/**
 * Хук для использования видео стриминга в компонентах
 * Возвращает прокси URL для безопасной загрузки видео
 * Оптимизирован для загрузки только видимых видео
 */
export function useVideoStream(
	originalUrl: string | null | undefined,
	enabled: boolean = true
): string | null {
	const [proxyUrl, setProxyUrl] = React.useState<string | null>(null);

	React.useEffect(() => {
		if (!originalUrl || !enabled) {
			setProxyUrl(null);
			return;
		}

		let isMounted = true;
		let cancelled = false;

		videoStreamCache
			.getProxyUrl(originalUrl)
			.then((url) => {
				if (isMounted && !cancelled) {
					setProxyUrl(url);
				}
			})
			.catch((error) => {
				if (isMounted && !cancelled) {
					console.error('Failed to get video proxy URL:', error);
					setProxyUrl(null);
				}
			});

		return () => {
			isMounted = false;
			cancelled = true;
		};
	}, [originalUrl, enabled]);

	return proxyUrl;
}
