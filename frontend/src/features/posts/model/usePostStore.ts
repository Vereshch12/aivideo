import { create } from 'zustand';
import { FeedResponse, postService, PostState, Post } from '@/entities/post';
import { FeedType } from '../types';
import { cleanupOldPosts, MAX_POSTS_IN_MEMORY, POSTS_KEEP_RANGE } from '@/shared/utils/postsCleanup';
import { postMediaCache } from '@/shared/utils/postMediaCache';

/**
 * Store для общей ленты (feed всех пользователей)
 */
interface ExtendedPostState extends PostState {
	feedType: FeedType;
	setFeedType: (type: FeedType) => void;
	loadPostById: (postId: string, fromProfile?: boolean, userId?: string) => Promise<void>;
	loadNextPost: () => Promise<void>;
	updatePost: (postId: string, updates: Partial<Post>) => void;
	removePost: (postId: string) => void;
	setPosts: (posts: Post[]) => void; // Метод для установки постов (например, из поиска)
	isSinglePost: boolean; // Флаг, что показываем только один пост (прямая ссылка)
	fromProfileUsername?: string; // Username пользователя, если открыто через профиль
	isNavigatedViaLink: boolean; // Флаг, что переход был по ссылке (не обновление) - нужно предотвратить листание вверх
	setIsNavigatedViaLink: (value: boolean) => void;
	isSearchResults: boolean; // Флаг, что показываем результаты поиска - отключает автоматическую подгрузку из фида
	setIsSearchResults: (value: boolean) => void;
}

export const usePostStore = create<ExtendedPostState>((set, get) => ({
	posts: [],
	currentPostIndex: 0,
	isLoading: false,
	isLoadingMore: false,
	error: null,
	nextCursor: undefined,
	hasMore: true,
	feedType: 'media',
	isSinglePost: false,
	fromProfileUsername: undefined,
	isNavigatedViaLink: false,
	isSearchResults: false,
	setIsNavigatedViaLink: (value: boolean) => {
		set({ isNavigatedViaLink: value });
	},
	setIsSearchResults: (value: boolean) => {
		set({ isSearchResults: value });
	},
	setFeedType: (type: FeedType) => {
		const { isSinglePost, fromProfileUsername } = get();
		// Не перезагружаем feed если показываем один пост
		if (isSinglePost) {
			set({ feedType: type });
			return;
		}
		set({ feedType: type });
		
		// Если открыты посты конкретного автора, загружаем посты только этого автора
		if (fromProfileUsername) {
			(async () => {
				const { usersService } = await import('@/entities/user');
				const postType = type === 'media' ? 'media' : type === 'prompts' ? 'prompt' : 'scenario';
				const profileResponse = await usersService.getProfilePosts(fromProfileUsername, 8, undefined, postType);
				if (profileResponse.success && profileResponse.posts) {
					set({
						posts: profileResponse.posts,
						currentPostIndex: 0,
						isLoading: false,
						error: null,
						nextCursor: profileResponse.nextCursor,
						hasMore: profileResponse.hasMore ?? false,
						feedType: type,
						isSinglePost: false,
						fromProfileUsername: fromProfileUsername, // Сохраняем username
					});
				} else {
					// Если не удалось загрузить посты автора, загружаем обычный фид
					get().loadFeed(true);
				}
			})();
		} else {
			// Обычная загрузка фида
			get().loadFeed(true);
		}
	},

	loadFeed: async (reset = true) => {
		const { feedType, posts } = get();
		const postType = feedType === 'media' ? 'media' : feedType === 'prompts' ? 'prompt' : 'scenario';
		
		if (reset) {
			set({
				isLoading: true,
				error: null,
				posts: [],
				currentPostIndex: 0,
				nextCursor: undefined,
				hasMore: true,
				isSinglePost: false, // Сбрасываем флаг при загрузке фида
				fromProfileUsername: undefined, // Сбрасываем флаг при загрузке фида
				isNavigatedViaLink: false, // Сбрасываем флаг при загрузке фида
				isSearchResults: false, // Сбрасываем флаг при загрузке фида
			});
		} else {
			set({ isLoading: true, error: null });
		}
		try {
			// При загрузке фида НЕ исключаем посты - всегда получаем новые рекомендации
			// Просмотренные посты будут показаны в конце автоматически алгоритмом рекомендаций
			// При начальной загрузке загружаем только 3-4 поста, остальные подгрузятся при листании
			// Это уменьшает количество запросов и загружаемых медиа при открытии фида
			const limit = reset ? (postType === 'media' ? 4 : 3) : (postType === 'media' ? 10 : 8);
			const response: FeedResponse = await postService.getFeed(limit, undefined, undefined, postType);
			if (response.success && response.posts) {
				// Бэкенд уже возвращает посты от новых к старым, не нужно переворачивать
				set({
					posts: response.posts,
					currentPostIndex: 0,
					isLoading: false,
					error: null,
					nextCursor: response.nextCursor,
					hasMore: response.hasMore ?? true,
				});
			} else {
				console.error('❌ [FEED STORE] Failed to load:', response.error);
				set({
					error: response.error || 'Failed to load posts',
					isLoading: false,
					hasMore: false,
				});
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';
			console.error('❌ [FEED STORE] Exception:', errorMessage);
			set({
				error: errorMessage,
				isLoading: false,
				hasMore: false,
			});
		}
	},

	loadMoreFeed: async () => {
		const { nextCursor, hasMore, posts, feedType, isSinglePost, currentPostIndex, fromProfileUsername, isSearchResults } = get();
		// Не загружаем больше постов если показываем только один пост или результаты поиска
		if (isSinglePost || !hasMore || get().isLoadingMore || isSearchResults) {
			return; // Нет больше публикаций или уже загружаем
		}

		const postType = feedType === 'media' ? 'media' : feedType === 'prompts' ? 'prompt' : 'scenario';

		set({ isLoadingMore: true, error: null });
		try {
			// Если открыто через профиль, загружаем посты пользователя
			if (fromProfileUsername) {
				const { usersService } = await import('@/entities/user');
				const lastPost = posts[posts.length - 1];
				const cursor = lastPost ? parseInt(String(lastPost.id)) : nextCursor;
				const response = await usersService.getProfilePosts(fromProfileUsername, 8, cursor, postType);
				
				if (response.success && response.posts && response.posts.length > 0) {
					const newPosts = [...posts, ...response.posts];
					const savedIndex = currentPostIndex;
					set({
						posts: newPosts,
						currentPostIndex: savedIndex,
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
				return;
			}

			// Обычная загрузка фида
			if (!nextCursor) {
				set({ isLoadingMore: false });
				return;
			}

			// Исключаем уже загруженные публикации
			const excludePostIds = posts.map(p => p.id);
			// УМЕНЬШЕНО: загружаем только 2-3 поста за раз для уменьшения нагрузки
			// Для медиа загружаем только 2 поста (текущий + следующий), для промтов/сценариев - 3
			const limit = postType === 'media' ? 2 : 3;
			const response: FeedResponse = await postService.getFeed(
				limit,
				nextCursor,
				excludePostIds,
				postType
			);

			if (response.success) {
				if (response.posts && response.posts.length > 0) {
					// Бэкенд уже возвращает посты от новых к старым с учетом рекомендаций
					// (новые и непросмотренные в приоритете)
					// Просто добавляем новые посты в конец, НЕ удаляем старые - это предотвращает откат
					const newPosts = [...posts, ...response.posts];
					
					// Сохраняем текущий индекс ДО обновления состояния
					const savedIndex = currentPostIndex;
					
					// НЕ очищаем старые посты при подгрузке - это вызывает откат!
					// Просто добавляем новые посты в конец
					set({
						posts: newPosts,
						// Явно сохраняем текущий индекс - не прокручиваем наверх
						currentPostIndex: savedIndex,
						isLoadingMore: false,
						error: null,
						nextCursor: response.nextCursor,
						hasMore: response.hasMore ?? true, // Оптимистично: если не указано, считаем что есть еще
					});
				} else {
					// Постов не пришло, но возможно они есть в БД (например, не прошли фильтрацию)
					// Используем hasMore из ответа, если указано, иначе оставляем текущее значение
					set({
						isLoadingMore: false,
						hasMore: response.hasMore ?? hasMore, // Сохраняем текущее значение, если не указано
					});
				}
			} else {
				// Ошибка при загрузке - не ставим hasMore = false сразу, возможно временная проблема
				set({
					isLoadingMore: false,
					error: response.error || 'Failed to load posts',
					// Не меняем hasMore при ошибке - возможно, это временная проблема
				});
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';
			console.error('❌ [FEED STORE] Error loading more:', errorMessage);
			set({
				error: errorMessage,
				isLoadingMore: false,
				// Не ставим hasMore = false при ошибке - возможно, это временная проблема
			});
		}
	},

	recordView: async (postId: string) => {
		try {
			const response = await postService.recordView(postId);
			return response;
		} catch (error: any) {
			// Не логируем 401 ошибки для неавторизованных пользователей - это нормально
			if (error?.response?.status !== 401) {
				console.error('Error recording view:', error);
			}
		}
	},

	nextPost: () => {
		const { currentPostIndex, posts, isNavigatedViaLink } = get();
		if (posts.length === 0) return;

		// Просто переходим к следующему посту, без зацикливания
		if (currentPostIndex < posts.length - 1) {
			const newIndex = currentPostIndex + 1;
			
			// Если переходим со первого поста - сбрасываем флаг навигации по ссылке
			// Теперь можно листать вверх нормально
			const shouldResetNavFlag = isNavigatedViaLink && currentPostIndex === 0;
			
			// НЕ очищаем старые посты при переключении - это вызывает откат!
			// Очистка будет происходить только при загрузке новых постов
			set({ 
				currentPostIndex: newIndex,
				isNavigatedViaLink: shouldResetNavFlag ? false : isNavigatedViaLink
			});
		}
	},

	prevPost: () => {
		const { currentPostIndex, posts, isNavigatedViaLink, isSinglePost } = get();
		if (posts.length === 0) return;

		// Если переход был по ссылке (не обновление) и мы на первом посте - не позволяем листать вверх
		if (isNavigatedViaLink && currentPostIndex === 0) {
			return; // Не позволяем листать вверх при переходе по ссылке
		}

		// Если показываем только один пост - не позволяем листать
		if (isSinglePost) {
			return;
		}

		// Просто переходим к предыдущему посту, без зацикливания
		if (currentPostIndex > 0) {
			const newIndex = currentPostIndex - 1;
			
			// НЕ очищаем старые посты при переключении - это вызывает откат!
			// Очистка будет происходить только при загрузке новых постов
			set({ 
				currentPostIndex: newIndex
			});
		}
	},

	setCurrentPost: (index: number) => {
		const { posts } = get();
		if (index >= 0 && index < posts.length) {
			// НЕ очищаем старые посты при переключении - это вызывает откат!
			// Очистка будет происходить только при загрузке новых постов
			set({ 
				currentPostIndex: index
			});
		}
	},

	// Загрузка поста по ID (для URL маршрутов)
	// fromProfile и userId опциональны - если указаны, загружаем только посты этого пользователя
	loadPostById: async (postId: string, fromProfile?: boolean, userId?: string) => {
		set({ isLoading: true, error: null, isSinglePost: false }); // НЕ устанавливаем isSinglePost, чтобы можно было листать дальше
		try {
			const response = await postService.getPostById(postId);
			if (response.success && response.post) {
				// Определяем тип поста и устанавливаем правильный feedType
				const postType = response.post.postType || 'media';
				let newFeedType: FeedType = 'media';
				if (postType === 'prompt') {
					newFeedType = 'prompts';
				} else if (postType === 'scenario') {
					newFeedType = 'scenarios';
				}
				
				// Проверяем, есть ли у поста медиа (для media типа)
				// Строгая проверка: медиа должно существовать, иметь url и url не должен быть пустым
				const hasValidMedia = postType !== 'media' || (response.post.media && response.post.media.length > 0 && 
					response.post.media.some((m: any) => !!m && !!m.url && typeof m.url === 'string' && m.url.trim().length > 0));
				
				// Если пост без медиа (для media типа) - показываем ТОЛЬКО его как отдельный пост
				// БЕЗ загрузки фида и БЕЗ возможности листать дальше
				if (postType === 'media' && !hasValidMedia) {
					set({
						posts: [response.post], // ТОЛЬКО один пост, больше ничего не загружаем
						currentPostIndex: 0,
						isLoading: false,
						error: null,
						nextCursor: undefined,
						hasMore: false, // Нет больше постов - нельзя листать
						feedType: newFeedType,
						isSinglePost: true, // Только один пост без медиа - нельзя листать
						fromProfileUsername: undefined,
					});
					return; // ВАЖНО: сразу возвращаемся, НЕ загружаем фид и НЕ загружаем посты пользователя
				}
				
				// Если fromProfile и userId указаны, загружаем посты только этого пользователя
				if (fromProfile && userId && response.post.user?.username) {
					const { usersService } = await import('@/entities/user');
					const profileResponse = await usersService.getProfilePosts(response.post.user.username, 8, undefined, postType);
					if (profileResponse.success && profileResponse.posts) {
						// Находим индекс нужного поста
						const targetIndex = profileResponse.posts.findIndex(p => String(p.id) === postId);
						const finalIndex = targetIndex >= 0 ? targetIndex : 0;
						
						set({
							posts: profileResponse.posts,
							currentPostIndex: finalIndex,
							isLoading: false,
							error: null,
							nextCursor: profileResponse.nextCursor,
							hasMore: profileResponse.hasMore ?? false,
							feedType: newFeedType,
							isSinglePost: false, // Можно листать дальше
							fromProfileUsername: response.post.user.username, // Сохраняем username для дальнейшей загрузки
						});
						return;
					}
				}
				
				// Если не fromProfile, проверяем тип поста
				// Для промтов и сценариев открываем только один пост (isSinglePost: true)
				// Для media постов загружаем фид
				if (postType === 'prompt' || postType === 'scenario') {
					// Для промтов и сценариев открываем только один пост
					set({
						posts: [response.post], // ТОЛЬКО один пост, больше ничего не загружаем
						currentPostIndex: 0,
						isLoading: false,
						error: null,
						nextCursor: undefined,
						hasMore: false, // Нет больше постов - нельзя листать
						feedType: newFeedType,
						isSinglePost: true, // Только один пост - нельзя листать
						fromProfileUsername: undefined,
					});
					return; // ВАЖНО: сразу возвращаемся, НЕ загружаем фид
				}
				
				// Для media постов загружаем фид вокруг этого поста
				// Пост ВСЕГДА должен быть первым (верхним), остальные посты идут после него
				const limit = 10;
				const feedResponse: FeedResponse = await postService.getFeed(limit, undefined, undefined, postType);
				
				if (feedResponse.success && feedResponse.posts) {
					// Находим индекс нужного поста в фиде
					const targetIndex = feedResponse.posts.findIndex(p => String(p.id) === postId);
					
					let finalPosts: Post[];
					if (targetIndex >= 0) {
						// Пост найден в фиде - удаляем его из текущей позиции и перемещаем в начало
						const postsWithoutTarget = feedResponse.posts.filter((_, index) => index !== targetIndex);
						finalPosts = [response.post, ...postsWithoutTarget];
					} else {
						// Пост не найден в фиде, добавляем его в начало
						finalPosts = [response.post, ...feedResponse.posts];
					}
					
					// Пост всегда первый (индекс 0)
					set({
						posts: finalPosts,
						currentPostIndex: 0, // ВСЕГДА первый пост
						isLoading: false,
						error: null,
						nextCursor: feedResponse.nextCursor,
						hasMore: feedResponse.hasMore ?? true,
						feedType: newFeedType,
						isSinglePost: false, // Можно листать дальше
						fromProfileUsername: undefined,
					});
				} else {
					// Если фид не загрузился, показываем только этот пост
					set({
						posts: [response.post],
						currentPostIndex: 0,
						isLoading: false,
						error: null,
						nextCursor: undefined,
						hasMore: false,
						feedType: newFeedType,
						isSinglePost: true, // Только один пост
						fromProfileUsername: undefined,
					});
				}
			} else {
				// Если не удалось загрузить пост, выбрасываем ошибку чтобы обработать её на уровне выше
				throw new Error(response.error || 'Failed to load post');
			}
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : 'Unknown error';
			console.error('Error loading post by ID:', error);
			// Если произошла ошибка, пытаемся загрузить фид
			try {
				const { feedType } = get();
				const postType = feedType === 'media' ? 'media' : feedType === 'prompts' ? 'prompt' : 'scenario';
				const limit = postType === 'media' ? 10 : 8;
				const feedResponse: FeedResponse = await postService.getFeed(limit, undefined, undefined, postType);
				if (feedResponse.success && feedResponse.posts) {
					set({
						posts: feedResponse.posts,
						currentPostIndex: 0,
						isLoading: false,
						error: null,
						nextCursor: feedResponse.nextCursor,
						hasMore: feedResponse.hasMore ?? true,
						isSinglePost: false,
					});
				} else {
					set({
						error: feedResponse.error || errorMessage,
						isLoading: false,
						isSinglePost: false,
					});
				}
			} catch (feedError) {
				set({
					error: errorMessage,
					isLoading: false,
					isSinglePost: false,
				});
			}
		}
	},

	// Загрузка следующего поста по требованию (для плавной прокрутки)
	loadNextPost: async () => {
		const { currentPostIndex, posts, hasMore, nextCursor, feedType, isLoadingMore, isSinglePost, fromProfileUsername, isSearchResults } = get();
		
		// Не загружаем следующий пост если показываем только один пост или результаты поиска
		if (isSinglePost || isLoadingMore || !hasMore || isSearchResults) {
			return;
		}

		// Если следующий пост уже загружен, просто переключаемся
		if (currentPostIndex < posts.length - 1) {
			return;
		}

		// Загружаем следующую порцию постов
		const postType = feedType === 'media' ? 'media' : feedType === 'prompts' ? 'prompt' : 'scenario';
		set({ isLoadingMore: true });
		
		try {
			// Если открыто через профиль, загружаем посты пользователя
			if (fromProfileUsername) {
				const { usersService } = await import('@/entities/user');
				const lastPost = posts[posts.length - 1];
				const cursor = lastPost ? parseInt(String(lastPost.id)) : nextCursor;
				const response = await usersService.getProfilePosts(fromProfileUsername, 8, cursor, postType);
				
				if (response.success && response.posts && response.posts.length > 0) {
					const newPosts = [...posts, ...response.posts];
					const savedIndex = currentPostIndex;
					set({
						posts: newPosts,
						currentPostIndex: savedIndex,
						isLoadingMore: false,
						nextCursor: response.nextCursor,
						hasMore: response.hasMore ?? false,
					});
				} else {
					set({
						isLoadingMore: false,
						hasMore: false,
					});
				}
				return;
			}

			// Обычная загрузка фида
			if (!nextCursor) {
				set({ isLoadingMore: false });
				return;
			}

			const excludePostIds = posts.map(p => p.id);
			const response: FeedResponse = await postService.getFeed(
				10, // Загружаем достаточно постов для плавности
				nextCursor,
				excludePostIds,
				postType
			);

			if (response.success) {
				if (response.posts && response.posts.length > 0) {
					// Бэкенд уже возвращает посты от новых к старым (с учетом рекомендаций)
					// НЕ переворачиваем - просто добавляем в конец
					const newPosts = [...posts, ...response.posts];
					
					// Сохраняем текущий индекс ДО обновления состояния
					const savedIndex = currentPostIndex;
					
					// НЕ очищаем старые посты при подгрузке - это вызывает откат!
					// Просто добавляем новые посты в конец
					set({
						posts: newPosts,
						// Явно сохраняем текущий индекс - не прокручиваем наверх
						currentPostIndex: savedIndex,
						isLoadingMore: false,
						nextCursor: response.nextCursor,
						hasMore: response.hasMore ?? true, // Оптимистично: если не указано, считаем что есть еще
					});
				} else {
					// Постов не пришло, но возможно они есть в БД
					set({
						isLoadingMore: false,
						hasMore: response.hasMore ?? hasMore, // Сохраняем текущее значение, если не указано
					});
				}
			} else {
				// Ошибка при загрузке - не ставим hasMore = false сразу
				set({
					isLoadingMore: false,
					// Не меняем hasMore при ошибке - возможно, это временная проблема
				});
			}
		} catch (error) {
			console.error('❌ [FEED STORE] Error loading next post:', error);
			set({
				isLoadingMore: false,
				// Не ставим hasMore = false при ошибке - возможно, это временная проблема
			});
		}
	},

	// Загрузка предыдущего поста (для навигации назад)
	loadPrevPost: async () => {
		const { currentPostIndex, posts } = get();
		
		// Если уже на первом посте, ничего не делаем
		if (currentPostIndex === 0) {
			return;
		}

		// Предыдущий пост уже загружен, просто переключаемся
		if (currentPostIndex > 0) {
			return;
		}
	},

	// Обновление поста в списке (например, после лайка)
	updatePost: (postId: string, updates: Partial<Post>) => {
		const { posts } = get();
		const updatedPosts = posts.map(p =>
			p.id === postId ? { ...p, ...updates } : p
		);
		set({ posts: updatedPosts });
	},

	// Удаление поста из списка
	removePost: (postId: string) => {
		const { posts, currentPostIndex } = get();
		const postIndex = posts.findIndex(p => p.id === postId);
		if (postIndex === -1) return;

		const newPosts = posts.filter(p => p.id !== postId);
		let newIndex = currentPostIndex;

		// Если удалили текущий пост, переходим на предыдущий или следующий
		if (postIndex === currentPostIndex) {
			if (newPosts.length === 0) {
				newIndex = 0;
			} else if (postIndex > 0) {
				newIndex = postIndex - 1;
			} else {
				newIndex = 0;
			}
		} else if (postIndex < currentPostIndex) {
			// Если удалили пост перед текущим, уменьшаем индекс
			newIndex = currentPostIndex - 1;
		}

		set({ posts: newPosts, currentPostIndex: newIndex });
	},

	// Установка постов (для поиска и других случаев)
	setPosts: (newPosts: Post[]) => {
		const { currentPostIndex } = get();
		const validIndex = Math.min(currentPostIndex, Math.max(0, newPosts.length - 1));
		set({ 
			posts: newPosts,
			currentPostIndex: validIndex,
		});
	},
}));
