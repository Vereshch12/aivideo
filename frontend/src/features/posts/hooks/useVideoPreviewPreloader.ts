import { useEffect, useRef } from 'react';
import { Post } from '@/entities/post';

/**
 * Хук для предзагрузки превью (первого кадра) видео для соседних постов
 * Предзагружает превью для 3 постов вперед и 3 назад от текущего
 * Очищает превью для постов вне этого диапазона
 */
export function useVideoPreviewPreloader(
	posts: Post[],
	currentPostIndex: number,
	enabled: boolean = true
) {
	const preloadedPreviewsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
	const PRELOAD_RANGE = 3; // Количество постов для предзагрузки в каждую сторону

	useEffect(() => {
		if (!enabled || posts.length === 0) {
			// Очищаем все превью если отключено или нет постов
			preloadedPreviewsRef.current.forEach((video) => {
				if (video.parentNode) {
					video.parentNode.removeChild(video);
				}
			});
			preloadedPreviewsRef.current.clear();
			return;
		}

		// Определяем диапазон постов для предзагрузки
		const startIndex = Math.max(0, currentPostIndex - PRELOAD_RANGE);
		const endIndex = Math.min(posts.length - 1, currentPostIndex + PRELOAD_RANGE);

		// Собираем посты, которые нужно предзагрузить
		const postsToPreload: Post[] = [];
		for (let i = startIndex; i <= endIndex; i++) {
			if (posts[i]?.media?.[0]?.url && posts[i].media[0].type === 'video') {
				postsToPreload.push(posts[i]);
			}
		}

		// Создаем новые превью для постов, которых еще нет
		postsToPreload.forEach((post) => {
			const postId = post.id;
			const videoUrl = post.media?.[0]?.url;

			if (!videoUrl || !postId) return;

			// Если превью уже загружено, пропускаем
			if (preloadedPreviewsRef.current.has(postId)) {
				return;
			}

			// Создаем скрытый video элемент для превью
			const video = document.createElement('video');
			video.setAttribute('data-post-id', postId);
			video.setAttribute('data-media-index', '0');
			video.setAttribute('data-preview', 'true'); // Маркер для превью
			video.preload = 'metadata'; // Загружаем только метаданные для превью
			video.muted = true;
			video.playsInline = true;
			video.style.position = 'absolute';
			video.style.visibility = 'hidden';
			video.style.width = '1px';
			video.style.height = '1px';
			video.style.opacity = '0';
			video.style.pointerEvents = 'none';
			video.style.top = '-9999px';
			video.style.left = '-9999px';

			// Для Safari используем хак с #t=0.001
			const isIOS = typeof window !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
			const videoUrlWithHack = isIOS && !videoUrl.includes('#t=') ? `${videoUrl}#t=0.001` : videoUrl;

			const source = document.createElement('source');
			source.src = videoUrlWithHack;
			source.type = 'video/mp4';
			video.appendChild(source);

			// Устанавливаем currentTime=0.1 после загрузки метаданных для показа первого кадра
			const handleLoadedMetadata = () => {
				try {
					if (video.readyState >= 1 && video.paused) {
						video.currentTime = 0.1;
					}
				} catch (e) {
					// Игнорируем ошибки
				}
			};

			video.addEventListener('loadedmetadata', handleLoadedMetadata);
			
			document.body.appendChild(video);
			video.load();

			// Сохраняем в карту
			preloadedPreviewsRef.current.set(postId, video);
		});

		// Очищаем превью для постов вне диапазона
		const postsInRange = new Set(postsToPreload.map((p) => p.id));
		preloadedPreviewsRef.current.forEach((video, postId) => {
			if (!postsInRange.has(postId)) {
				// Удаляем video элемент
				if (video.parentNode) {
					video.parentNode.removeChild(video);
				}
				preloadedPreviewsRef.current.delete(postId);
			}
		});

		// Очистка при размонтировании
		return () => {
			preloadedPreviewsRef.current.forEach((video) => {
				if (video.parentNode) {
					video.parentNode.removeChild(video);
				}
			});
			preloadedPreviewsRef.current.clear();
		};
	}, [posts, currentPostIndex, enabled]);

	// Очищаем превью при изменении списка постов или отключении
	useEffect(() => {
		if (!enabled) {
			preloadedPreviewsRef.current.forEach((video) => {
				if (video.parentNode) {
					video.parentNode.removeChild(video);
				}
			});
			preloadedPreviewsRef.current.clear();
		}
	}, [enabled]);
}
