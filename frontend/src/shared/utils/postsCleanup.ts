import { Post } from '@/entities/post';
import { postMediaCache } from './postMediaCache';

// Константы для ограничения памяти
// Учитываем что в каждом посте может быть до 10 видео по 2 минуты - это огромная нагрузка
export const MAX_POSTS_IN_MEMORY = 15; // Максимум постов в памяти одновременно (было 50)
export const POSTS_KEEP_RANGE = 7; // Оставляем текущий ± 7 постов (всего до 15 постов, было 20)

/**
 * Очищает старые посты, оставляя только посты вокруг текущего индекса
 * Возвращает очищенные посты и новый индекс текущего поста
 */
export function cleanupOldPosts(
	posts: Post[],
	currentPostIndex: number
): { posts: Post[]; newIndex: number } {
	if (posts.length <= MAX_POSTS_IN_MEMORY) {
		return { posts, newIndex: currentPostIndex }; // Не превышен лимит, ничего не делаем
	}

	// Определяем диапазон постов для сохранения
	const startIndex = Math.max(0, currentPostIndex - POSTS_KEEP_RANGE);
	const endIndex = Math.min(posts.length - 1, currentPostIndex + POSTS_KEEP_RANGE);

	// Получаем посты для сохранения
	const postsToKeep = posts.slice(startIndex, endIndex + 1);

	// Получаем ID постов, которые будут удалены
	const postsToRemove = posts.filter((_, index) => index < startIndex || index > endIndex);
	const postIdsToRemove = postsToRemove.map((p) => p.id);

	// Очищаем медиа для удаленных постов
	postIdsToRemove.forEach((postId) => {
		postMediaCache.clearPost(postId);
	});

	// Новый индекс = старый индекс - количество удаленных постов с начала
	const newIndex = currentPostIndex - startIndex;

	return { posts: postsToKeep, newIndex };
}

