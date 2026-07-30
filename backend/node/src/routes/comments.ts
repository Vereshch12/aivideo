/**
 * API endpoints для комментариев к постам
 */
import express from 'express';
import { AuthenticatedRequest, authenticateToken } from '../middleware/auth';
import { getPostComments, addComment, deleteComment, getCommentCount } from '../services/commentsService';
import { validatePostId } from '../shared/utils/parsers';
import { validateCreateCommentRequest } from '../shared/validators/comments.validator';
import { asyncHandler, requireAuth, successResponse } from '../shared/middleware/route.helpers';
import { NotFoundError } from '../shared/errors/app.error';

const router = express.Router();

// GET /api/comments/:postId/count - получить количество комментариев к посту
router.get('/:postId/count', asyncHandler(async (req, res) => {
	const postId = validatePostId(req.params.postId)
	const count = await getCommentCount(postId)
	successResponse(res, { count })
}))

// GET /api/comments/:postId - получить комментарии к посту
router.get('/:postId', asyncHandler(async (req, res) => {
	const postId = validatePostId(req.params.postId)
	const comments = await getPostComments(postId)
	successResponse(res, {
		comments: comments.map((c) => ({
			id: String(c.id),
			postId: String(c.postId),
			userId: c.userId,
			text: c.text,
			createdAt: c.createdAt.toISOString(),
			updatedAt: c.updatedAt.toISOString(),
			user: c.user,
		})),
	})
}))

// POST /api/comments - добавить комментарий
router.post('/', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const userId = requireAuth(req)
	const data = validateCreateCommentRequest(req.body)
	const comment = await addComment(data.postId, userId, data.text)
	successResponse(res, {
		comment: {
			id: String(comment.id),
			postId: String(comment.postId),
			userId: comment.userId,
			text: comment.text,
			createdAt: comment.createdAt.toISOString(),
			updatedAt: comment.updatedAt.toISOString(),
			user: comment.user,
		},
	})
}))

// DELETE /api/comments/:commentId - удалить комментарий
router.delete('/:commentId', authenticateToken, asyncHandler(async (req: AuthenticatedRequest, res) => {
	const commentId = validatePostId(req.params.commentId)
	const userId = requireAuth(req)
	const deleted = await deleteComment(commentId, userId)
	if (!deleted) throw new NotFoundError('Comment not found or you do not have permission to delete it')
	successResponse(res, { message: 'Comment deleted' })
}))

export default router;


