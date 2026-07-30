import { create } from 'zustand';
import { FeedResponse, postService, MyPostsState, Post } from '@/entities/post';
import { cleanupOldPosts } from '@/shared/utils/postsCleanup';

/**
 * Store для постов текущего пользователя (профиль)
 */
export const useMyPostsStore = create<MyPostsState>((set, get) => ({
	posts: [],
	currentPostIndex: 0,
	isLoading: false,
	isLoadingMore: false,
	error: null,
	nextCursor: undefined,
	hasMore: true,

	loadMyPosts: async (reset = true, postType?: 'media' | 'prompt' | 'scenario') => {
		if (reset) {
			set({
				isLoading: true,
				error: null,
				posts: [],
				currentPostIndex: 0,
				nextCursor: undefined,
				hasMore: true,
			});
		} else {
			set({ isLoading: true, error: null });
		}
		try {
			const response: FeedResponse = await postService.getMyPosts(8, undefined, postType); // Загружаем по 8 публикаций
			if (response.success && response.posts) {
				// Дополнительная фильтрация постов без медиа для media типа
				const filteredPosts = postType === 'media' 
					? response.posts.filter(post => {
						return post.media && post.media.length > 0 && post.media.some(m => !!m.url && m.url.length > 0);
					})
					: response.posts;
				
				// Очищаем старые посты если превышен лимит (при reset это не нужно, но для консистентности)
				const { posts: cleanedPosts } = cleanupOldPosts(filteredPosts, 0);
				
				set({
					posts: cleanedPosts,
					currentPostIndex: 0,
					isLoading: false,
					error: null,
					nextCursor: response.nextCursor,
					hasMore: response.hasMore ?? true,
				});
			} else {
				set({
					error: response.error || 'Failed to load my posts',
					isLoading: false,
					hasMore: false,
				});
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';
			set({
				error: errorMessage,
				isLoading: false,
				hasMore: false,
			});
		}
	},

	loadMoreMyPosts: async (postType?: 'media' | 'prompt' | 'scenario') => {
		const { nextCursor, hasMore, posts } = get();
		if (!hasMore || !nextCursor || get().isLoadingMore) {
			return; // Нет больше публикаций или уже загружаем
		}

		set({ isLoadingMore: true, error: null });
		try {
			const response: FeedResponse = await postService.getMyPosts(
				8, // Загружаем по 8 публикаций
				nextCursor,
				postType
			);

			if (response.success && response.posts && response.posts.length > 0) {
				// Дополнительная фильтрация постов без медиа для media типа
				const filteredNewPosts = postType === 'media' 
					? response.posts.filter(post => {
						return post.media && post.media.length > 0 && post.media.some(m => !!m.url && m.url.length > 0);
					})
					: response.posts;
				
				if (filteredNewPosts.length === 0) {
					set({
						isLoadingMore: false,
						hasMore: false,
					});
					return;
				}
				
				const newPosts = [...posts, ...filteredNewPosts];
				
				// Очищаем старые посты если превышен лимит
				const { currentPostIndex } = get();
				const { posts: cleanedPosts, newIndex } = cleanupOldPosts(newPosts, currentPostIndex);
				
				set({
					posts: cleanedPosts,
					currentPostIndex: newIndex,
					isLoadingMore: false,
					error: null,
					nextCursor: response.nextCursor,
					hasMore: response.hasMore ?? false,
				});
			} else {
				set({
					isLoadingMore: false,
					hasMore: false,
				});
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';
			set({
				error: errorMessage,
				isLoadingMore: false,
				hasMore: false,
			});
		}
	},

	nextPost: () => {
		const { currentPostIndex, posts } = get();
		if (posts.length === 0) return;

		if (currentPostIndex < posts.length - 1) {
			const newIndex = currentPostIndex + 1;
			
			// Очищаем старые посты после переключения (если нужно)
			const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(posts, newIndex);
			
			set({ 
				posts: cleanedPosts,
				currentPostIndex: adjustedIndex
			});
		}
	},

	prevPost: () => {
		const { currentPostIndex, posts } = get();
		if (posts.length === 0) return;

		if (currentPostIndex > 0) {
			const newIndex = currentPostIndex - 1;
			
			// Очищаем старые посты после переключения (если нужно)
			const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(posts, newIndex);
			
			set({ 
				posts: cleanedPosts,
				currentPostIndex: adjustedIndex
			});
		}
	},

	setCurrentPost: (index: number) => {
		const { posts } = get();
		if (index >= 0 && index < posts.length) {
			// Очищаем старые посты после переключения (если нужно)
			const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(posts, index);
			
			set({ 
				posts: cleanedPosts,
				currentPostIndex: adjustedIndex
			});
		}
	},
}));
