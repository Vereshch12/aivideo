import { Post } from '@/entities/post';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

interface UsePostFeedOptions {
	currentPostIndex: number;
	posts: Post[];
	hasMore: boolean;
	isLoadingMore: boolean;
	isLoading: boolean;
	loadMoreFeed: () => Promise<void>;
	authLoading: boolean;
	isAuthenticated: boolean;
	loadFeed: (reset?: boolean) => Promise<void>;
}

export function usePostFeed({
	currentPostIndex,
	posts,
	hasMore,
	isLoadingMore,
	isLoading,
	loadMoreFeed,
	authLoading,
	isAuthenticated,
	loadFeed,
}: UsePostFeedOptions) {
	const router = useRouter();
	const loadMoreFeedTimeoutRef = useRef<NodeJS.Timeout | null>(null);
	const loadFeedTimeoutRef = useRef<NodeJS.Timeout | null>(null);
	const lastLoadMoreFeedTimeRef = useRef<number>(0);
	const lastLoadFeedTimeRef = useRef<number>(0);
	const DEBOUNCE_DELAY = 1000; // 1 секунда

	// Ленивая загрузка: загружаем следующую порцию когда приближаемся к концу
	useEffect(() => {
		// Загружаем следующую порцию за 3 публикации до конца
		// Но только если у нас есть публикации и мы не на граничных индексах
		if (
			posts.length === 0 ||
			currentPostIndex < 0 ||
			currentPostIndex >= posts.length
		) {
			return;
		}

		const remainingPosts = posts.length - currentPostIndex - 1; // -1 потому что индекс начинается с 0
		// УМЕНЬШЕНО: загружаем следующую порцию только когда осталось 1-2 поста (вместо 3)
		// Это уменьшает количество загружаемых постов и медиа
		if (remainingPosts <= 1 && hasMore && !isLoadingMore && !isLoading) {
			// Очищаем предыдущий таймаут
			if (loadMoreFeedTimeoutRef.current) {
				clearTimeout(loadMoreFeedTimeoutRef.current);
			}

			// Проверяем, прошла ли уже 1 секунда с последнего вызова
			const now = Date.now();
			const timeSinceLastCall = now - lastLoadMoreFeedTimeRef.current;

			if (timeSinceLastCall >= DEBOUNCE_DELAY) {
				// Если прошло достаточно времени, вызываем сразу
				lastLoadMoreFeedTimeRef.current = now;
				loadMoreFeed();
			} else {
				// Иначе устанавливаем таймаут
				loadMoreFeedTimeoutRef.current = setTimeout(() => {
					lastLoadMoreFeedTimeRef.current = Date.now();
					loadMoreFeed();
				}, DEBOUNCE_DELAY - timeSinceLastCall);
			}
		}

		// Очистка таймаута при размонтировании
		return () => {
			if (loadMoreFeedTimeoutRef.current) {
				clearTimeout(loadMoreFeedTimeoutRef.current);
			}
		};
	}, [
		currentPostIndex,
		posts.length,
		hasMore,
		isLoadingMore,
		isLoading,
		loadMoreFeed,
	]);

	useEffect(() => {
		// Ждем, пока загрузится аутентификация
		if (authLoading) {
			return;
		}

		// Фиды теперь доступны без авторизации
		// Загружаем фид при монтировании, если публикации еще нет
		if (posts.length === 0 && !isLoading) {
			// Очищаем предыдущий таймаут
			if (loadFeedTimeoutRef.current) {
				clearTimeout(loadFeedTimeoutRef.current);
			}

			// Проверяем, прошла ли уже 1 секунда с последнего вызова
			const now = Date.now();
			const timeSinceLastCall = now - lastLoadFeedTimeRef.current;

			if (timeSinceLastCall >= DEBOUNCE_DELAY) {
				// Если прошло достаточно времени, вызываем сразу
				lastLoadFeedTimeRef.current = now;
				loadFeed();
			} else {
				// Иначе устанавливаем таймаут
				loadFeedTimeoutRef.current = setTimeout(() => {
					lastLoadFeedTimeRef.current = Date.now();
					loadFeed();
				}, DEBOUNCE_DELAY - timeSinceLastCall);
			}
		}

		// Очистка таймаута при размонтировании
		return () => {
			if (loadFeedTimeoutRef.current) {
				clearTimeout(loadFeedTimeoutRef.current);
			}
		};
	}, [isAuthenticated, authLoading, router, posts.length, isLoading, loadFeed]);
}
