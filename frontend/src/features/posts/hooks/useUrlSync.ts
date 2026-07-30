import { useEffect, useRef } from 'react';
import { Post } from '@/entities/post';

/**
 * Хук для синхронизации URL с текущим постом при скролле
 * Обновляет URL ТОЛЬКО через нативный History API без участия Next.js router
 * Это полностью исключает перерисовку и моргание
 */
export function useUrlSync(
	posts: Post[],
	currentPostIndex: number,
	enabled: boolean = true
) {
	const lastPostIdRef = useRef<string | null>(null);
	const rafRef = useRef<number | null>(null);
	const isUpdatingRef = useRef(false);

	useEffect(() => {
		if (!enabled || posts.length === 0 || currentPostIndex < 0 || currentPostIndex >= posts.length) {
			return;
		}

		const currentPost = posts[currentPostIndex];
		if (!currentPost || !currentPost.id) {
			return;
		}

		// Предотвращаем обновление URL если это тот же пост или уже обновляем
		if (lastPostIdRef.current === currentPost.id || isUpdatingRef.current) {
			return;
		}

		const newPath = `/feed/${currentPost.id}`;
		const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
		
		// Обновляем URL только если он отличается от текущего
		if (currentPath !== newPath) {
			// Отменяем предыдущий запрос на обновление если есть
			if (rafRef.current !== null) {
				cancelAnimationFrame(rafRef.current);
			}

			// Используем requestAnimationFrame для обновления URL в следующем кадре
			// Это гарантирует, что обновление произойдет синхронно с рендерингом
			rafRef.current = requestAnimationFrame(() => {
				if (typeof window === 'undefined' || !window.history) {
					return;
				}

				isUpdatingRef.current = true;
				lastPostIdRef.current = currentPost.id;

				// ИСПОЛЬЗУЕМ ТОЛЬКО нативный History API - никакого Next.js router!
				// Это полностью исключает перерисовку компонента
				try {
					window.history.replaceState(
						{
							...window.history.state,
							as: newPath,
							url: newPath,
							// Добавляем метаданные для Next.js если нужно
							__NEXT_DATA__: window.history.state?.__NEXT_DATA__,
						},
						'',
						newPath
					);

					// Обновляем заголовок страницы для SEO (опционально)
					// Можно добавить document.title = post.caption если нужно
				} catch (error) {
					// Игнорируем ошибки обновления истории
				}

				// Сбрасываем флаг после небольшой задержки
				setTimeout(() => {
					isUpdatingRef.current = false;
				}, 50);

				rafRef.current = null;
			});
		}

		return () => {
			if (rafRef.current !== null) {
				cancelAnimationFrame(rafRef.current);
				rafRef.current = null;
			}
		};
	}, [posts, currentPostIndex, enabled]);
}

