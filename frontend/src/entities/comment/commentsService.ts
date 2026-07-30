import { apiClient } from "@/shared/api";
import { ApiResponse } from "@/shared/types";
import { Comment } from "./types";

export const commentsService = {
	/**
	 * Получить количество комментариев к посту
	 */
	getCommentCount: async (postId: string | number): Promise<number> => {
		try {
			// Преобразуем postId в число, если это строка
			const numericPostId = typeof postId === 'string' ? parseInt(postId, 10) : postId;
			const response = await apiClient.get<ApiResponse<{ count: number }>>(
				`/api/comments/${numericPostId}/count`
			);
			if (response.success && response.data) {
				return response.data.count;
			}
			throw new Error(response.error || 'Failed to load comment count');
		} catch (error: any) {
			throw new Error(
				error?.response?.data?.error || 'Failed to load comment count'
			);
		}
	},

	/**
	 * Получить комментарии к посту
	 */
	getComments: async (postId: string | number): Promise<Comment[]> => {
		try {
			// Преобразуем postId в число, если это строка
			const numericPostId = typeof postId === 'string' ? parseInt(postId, 10) : postId;
			const response = await apiClient.get<
				ApiResponse<{ comments: Comment[] }>
			>(`/api/comments/${numericPostId}`);
			if (response.success && response.data) {
				return response.data.comments;
			}
			throw new Error(response.error || 'Failed to load comments');
		} catch (error: any) {
			throw new Error(
				error?.response?.data?.error || 'Failed to load comments'
			);
		}
	},

	/**
	 * Добавить комментарий
	 */
	addComment: async (postId: string | number, text: string): Promise<Comment> => {
		try {
			// Преобразуем postId в число, если это строка
			const numericPostId = typeof postId === 'string' ? parseInt(postId, 10) : postId;
			
			// Проверяем, что получили валидное число
			if (!Number.isFinite(numericPostId) || numericPostId <= 0) {
				throw new Error(`Invalid postId: ${postId}. Must be a positive number.`);
			}
			
			const response = await apiClient.post<ApiResponse<{ comment: Comment }>>(
				'/api/comments',
				{
					postId: numericPostId,
					text,
				}
			);
			if (response.success && response.data) {
				return response.data.comment;
			}
			throw new Error(response.error || 'Failed to add comment');
		} catch (error: any) {
			throw new Error(error?.response?.data?.error || error?.message || 'Failed to add comment');
		}
	},

	/**
	 * Удалить комментарий
	 */
	deleteComment: async (commentId: string): Promise<void> => {
		try {
			const response = await apiClient.delete<ApiResponse<{ message: string }>>(
				`/api/comments/${commentId}`
			);
			if (!response.success) {
				throw new Error(response.error || 'Failed to delete comment');
			}
		} catch (error: any) {
			throw new Error(
				error?.response?.data?.error || 'Failed to delete comment'
			);
		}
	},
};
