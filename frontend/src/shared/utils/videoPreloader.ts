/**
 * Утилита для предзагрузки видео с обходом ограничений Safari на iOS
 */

import { isIOS } from './mobile-utils';
import { mediaCache } from './mediaCache';

interface PreloadOptions {
	url: string;
	onLoaded?: () => void;
	onError?: () => void;
}

// Хранилище активных предзагрузок для предотвращения дублирования
const activePreloads = new Map<string, HTMLVideoElement>();

/**
 * Предзагружает видео через fetch (без Range запросов чтобы избежать ошибок кэша)
 * Оставлено для совместимости, но не используется из-за ERR_CACHE_OPERATION_NOT_SUPPORTED
 */
export function preloadVideoViaFetch({ url, onLoaded, onError }: PreloadOptions): () => void {
	let cancelled = false;
	
	const cleanup = () => {
		cancelled = true;
	};

	// Убрали Range запросы так как они вызывают ERR_CACHE_OPERATION_NOT_SUPPORTED
	// Используем только video элементы для предзагрузки
	// Этот метод оставлен для совместимости, но не вызывает fetch

	return cleanup;
}

/**
 * Создает скрытый video элемент для предзагрузки
 * Это помогает обойти ограничения Safari на iOS
 * Проверяет кэш перед созданием нового элемента
 */
export function createPreloadVideoElement(url: string): HTMLVideoElement | null {
	if (typeof document === 'undefined') return null;

	// Проверяем кэш - если видео уже загружено, не создаем новый элемент
	if (mediaCache.isLoaded(url)) {
		return null;
	}

	// Проверяем, нет ли уже активной предзагрузки для этого URL
	if (activePreloads.has(url)) {
		const existingVideo = activePreloads.get(url);
		if (existingVideo && existingVideo.parentNode) {
			return existingVideo;
		}
		// Если элемент был удален, убираем из карты
		activePreloads.delete(url);
	}

	const video = document.createElement('video');
	video.preload = 'auto';
	video.muted = true;
	video.playsInline = true;
	video.style.position = 'absolute';
	video.style.visibility = 'hidden';
	video.style.width = '1px';
	video.style.height = '1px';
	video.style.opacity = '0';
	video.style.pointerEvents = 'none';
	video.style.top = '-9999px';
	
	// Для Safari используем хак с #t=0.001 для загрузки первого кадра
	const videoUrl = isIOS() && !url.includes('#t=') ? `${url}#t=0.001` : url;
	
	const source = document.createElement('source');
	source.src = videoUrl;
	source.type = 'video/mp4';
	video.appendChild(source);

	// Добавляем в карту активных предзагрузок
	activePreloads.set(url, video);

	// Отслеживаем загрузку для обновления кэша
	const handleLoaded = () => {
		mediaCache.markAsLoaded(url);
		
	};

	const handleError = () => {
		// При ошибке удаляем из карты активных предзагрузок
		if (activePreloads.get(url) === video) {
			activePreloads.delete(url);
		}
	};

	video.addEventListener('loadeddata', handleLoaded, { once: true });
	video.addEventListener('canplay', handleLoaded, { once: true });
	video.addEventListener('error', handleError, { once: true });

	document.body.appendChild(video);

	// Начинаем загрузку
	video.load();

	return video;
}

/**
 * Предзагружает видео для следующего поста
 * Комбинирует несколько методов для максимальной совместимости
 * Проверяет кэш перед загрузкой
 */
export function preloadNextPostVideo(url: string): () => void {
	// Проверяем кэш - если видео уже загружено, не делаем ничего
	if (mediaCache.isLoaded(url)) {
		return () => {}; // Пустая функция очистки
	}

	// Проверяем, нет ли уже активной предзагрузки
	if (activePreloads.has(url)) {
		// Уже загружается - возвращаем пустую функцию очистки
		return () => {};
	}

	const cleanups: (() => void)[] = [];

	// Используем только video элементы для предзагрузки (fetch с Range вызывает ошибки кэша)
	const videoElement = createPreloadVideoElement(url);
	if (videoElement) {
		cleanups.push(() => {
			// Удаляем из карты активных предзагрузок
			if (activePreloads.get(url) === videoElement) {
				activePreloads.delete(url);
			}
			if (videoElement.parentNode) {
				videoElement.parentNode.removeChild(videoElement);
			}
		});
	}

	// Возвращаем функцию очистки
	return () => {
		cleanups.forEach(cleanup => cleanup());
	};
}
