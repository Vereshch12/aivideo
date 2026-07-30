import { useEffect, useRef, startTransition } from 'react';
import { Post } from '@/entities/post';

/**
 * Хук для синхронизации URL с текущим постом в профиле
 * Обновляет URL на /profile/[username]/[postId] при переключении постов
 * Использует только нативный History API для предотвращения перерисовки
 */
export function useProfileUrlSync(
	posts: Post[],
	currentPostIndex: number,
	username: string,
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
		const currentPathname = typeof window !== 'undefined' ? window.location.pathname : '';

		// Обновляем URL только если он отличается от текущего
		if (currentPathname !== newPath) {
			if (rafRef.current !== null) {
				cancelAnimationFrame(rafRef.current);
			}

			rafRef.current = requestAnimationFrame(() => {
				isUpdatingRef.current = true;
				lastPostIdRef.current = currentPost.id;

				startTransition(() => {
					if (typeof window !== 'undefined' && window.history) {
						window.history.replaceState(
							{ ...window.history.state, as: newPath, url: newPath },
							'',
							newPath
						);
					}
				});

				setTimeout(() => {
					isUpdatingRef.current = false;
				}, 100);

				rafRef.current = null;
			});
		}

		return () => {
			if (rafRef.current !== null) {
				cancelAnimationFrame(rafRef.current);
				rafRef.current = null;
			}
		};
	}, [posts, currentPostIndex, username, enabled]);
}

