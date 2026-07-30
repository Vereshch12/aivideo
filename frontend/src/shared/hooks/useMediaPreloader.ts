import { useEffect, useRef } from 'react';
import { PostMedia } from '@/entities/post';
import { mediaCache } from '@/shared/utils/mediaCache';

/**
 * Хук для умной предзагрузки медиа в посте
 * Предзагружает первые 2 медиа сразу, остальные по мере необходимости
 */
export function useMediaPreloader(
	media: PostMedia[],
	currentIndex: number,
	enabled: boolean = true
) {
	const preloadedRef = useRef<Set<number>>(new Set());
	const preloadElementsRef = useRef<Map<number, HTMLVideoElement | HTMLImageElement>>(new Map());

	useEffect(() => {
		if (!enabled || media.length === 0) {
			return;
		}

		// Предзагружаем первые 2 медиа сразу
		const initialPreloadCount = Math.min(2, media.length);
		for (let i = 0; i < initialPreloadCount; i++) {
			if (!preloadedRef.current.has(i) && media[i]?.url) {
				preloadMedia(media[i], i);
			}
		}

		// Предзагружаем текущее медиа и соседние
		const preloadRange = 1; // Предзагружаем по 1 медиа в каждую сторону
		for (let i = Math.max(0, currentIndex - preloadRange); 
			 i <= Math.min(media.length - 1, currentIndex + preloadRange); 
			 i++) {
			if (!preloadedRef.current.has(i) && media[i]?.url) {
				preloadMedia(media[i], i);
			}
		}

		// Предзагружаем следующее медиа заранее
		const nextIndex = currentIndex + 1;
		if (nextIndex < media.length && !preloadedRef.current.has(nextIndex) && media[nextIndex]?.url) {
			preloadMedia(media[nextIndex], nextIndex);
		}
	}, [media, currentIndex, enabled]);

	const preloadMedia = (mediaItem: PostMedia, index: number) => {
		if (!mediaItem.url || preloadedRef.current.has(index)) {
			return;
		}

		// Проверяем кеш
		if (mediaCache.isLoaded(mediaItem.url)) {
			preloadedRef.current.add(index);
			return;
		}

		// Создаем скрытый элемент для предзагрузки
		if (mediaItem.type === 'video') {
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
			
			const source = document.createElement('source');
			source.src = mediaItem.url;
			source.type = 'video/mp4';
			video.appendChild(source);

			video.addEventListener('loadeddata', () => {
				mediaCache.markAsLoaded(mediaItem.url!);
				preloadedRef.current.add(index);
			}, { once: true });

			video.addEventListener('canplay', () => {
				mediaCache.markAsLoaded(mediaItem.url!);
				preloadedRef.current.add(index);
			}, { once: true });

			video.addEventListener('error', () => {
				// Игнорируем ошибки предзагрузки
				preloadElementsRef.current.delete(index);
			}, { once: true });

			document.body.appendChild(video);
			preloadElementsRef.current.set(index, video);

			// Начинаем загрузку
			video.load();
		} else {
			// Для изображений используем Image объект
			const img = new Image();
			img.src = mediaItem.url;

			img.addEventListener('load', () => {
				mediaCache.markAsLoaded(mediaItem.url!);
				preloadedRef.current.add(index);
				preloadElementsRef.current.delete(index);
			}, { once: true });

			img.addEventListener('error', () => {
				preloadElementsRef.current.delete(index);
			}, { once: true });

			preloadElementsRef.current.set(index, img);
		}
	};

	// Очистка при размонтировании
	useEffect(() => {
		return () => {
			// Удаляем все элементы предзагрузки
			preloadElementsRef.current.forEach((element, index) => {
				if (element instanceof HTMLVideoElement) {
					element.pause();
					element.src = '';
					element.load();
					if (element.parentNode) {
						element.parentNode.removeChild(element);
					}
				}
				preloadElementsRef.current.delete(index);
			});
		};
	}, []);

	return {
		isPreloaded: (index: number) => preloadedRef.current.has(index) || mediaCache.isLoaded(media[index]?.url || ''),
	};
}

