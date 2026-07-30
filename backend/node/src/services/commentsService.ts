/**
 * Сервис для работы с комментариями к постам
 */
import { commentRepository } from '../features/comments/lib/repositories/comment.repository'
import { userRepository } from '../features/user/lib/repositories/user.repository'

export interface Comment {
	id: number
	postId: number
	userId: string
	text: string
	createdAt: Date
	updatedAt: Date
	user?: {
		id: string
		username: string
		avatarUrl?: string
	}
}

/**
 * Получить количество комментариев к посту
 */
export const getCommentCount = async (postId: number): Promise<number> => {
	return await commentRepository.getCount(postId)
}

/**
 * Получить комментарии к посту
 */
export const getPostComments = async (postId: number): Promise<Comment[]> => {
	const dbComments = await commentRepository.findByPostId(postId)

	const userIds = [...new Set(dbComments.map((c) => c.user_id))]
	const users = await userRepository.findByIds(userIds)

	const userMap = new Map<string, { id: string; username: string; avatarUrl?: string }>()
	users.forEach((u) => {
		if (u) {
			const userIdStr = String(u._id)
			userMap.set(userIdStr, { 
				id: userIdStr, 
				username: u.username,
				avatarUrl: (u as any).avatarUrl || undefined
			})
		}
	})

	return dbComments.map((comment) => ({
		id: comment.id,
		postId: comment.post_id,
		userId: comment.user_id,
		text: comment.text,
		createdAt: comment.created_at,
		updatedAt: comment.updated_at,
		user: userMap.get(comment.user_id) || userMap.get(comment.user_id.toString()),
	}))
}

/**
 * Добавить комментарий к посту
 */
export const addComment = async (
	postId: number,
	userId: string,
	text: string
): Promise<Comment> => {
	const dbComment = await commentRepository.create({
		postId,
		userId,
		text,
	})

	const user = await userRepository.findById(userId)
	const comment: Comment = {
		id: dbComment.id,
		postId: dbComment.post_id,
		userId: dbComment.user_id,
		text: dbComment.text,
		createdAt: dbComment.created_at,
		updatedAt: dbComment.updated_at,
	}

	if (user) {
		comment.user = {
			id: String(user._id),
			username: user.username,
			avatarUrl: (user as any).avatarUrl || undefined,
		}
	}

	return comment
}

/**
 * Удалить комментарий
 */
export const deleteComment = async (commentId: number, userId: string): Promise<boolean> => {
	return await commentRepository.delete(commentId, userId)
}

