/**
 * Репозиторий для работы с комментариями (PostgreSQL)
 */

import pool from '../../../../db/postgres'

export interface Comment {
	id: number
	post_id: number
	user_id: string
	text: string
	created_at: Date
	updated_at: Date
}

export interface CreateCommentData {
	postId: number
	userId: string
	text: string
}

export interface ICommentRepository {
	getCount(postId: number): Promise<number>
	findByPostId(postId: number): Promise<Comment[]>
	create(data: CreateCommentData): Promise<Comment>
	delete(commentId: number, userId: string): Promise<boolean>
}

class CommentRepository implements ICommentRepository {
	async getCount(postId: number): Promise<number> {
		const client = await pool.connect()
		try {
			const result = await client.query<{ count: string }>(
				'SELECT COUNT(*) as count FROM post_comments WHERE post_id = $1',
				[postId]
			)
			return parseInt(result.rows[0].count, 10)
		} finally {
			client.release()
		}
	}

	async findByPostId(postId: number): Promise<Comment[]> {
		const client = await pool.connect()
		try {
			const result = await client.query<Comment>(
				`SELECT 
					pc.id,
					pc.post_id,
					pc.user_id,
					pc.text,
					pc.created_at,
					pc.updated_at
				FROM post_comments pc
				WHERE pc.post_id = $1
				ORDER BY pc.created_at ASC`,
				[postId]
			)
			return result.rows
		} finally {
			client.release()
		}
	}

	async create(data: CreateCommentData): Promise<Comment> {
		const client = await pool.connect()
		try {
			const result = await client.query<Comment>(
				`INSERT INTO post_comments (post_id, user_id, text)
				VALUES ($1, $2, $3)
				RETURNING id, post_id, user_id, text, created_at, updated_at`,
				[data.postId, data.userId, data.text]
			)
			return result.rows[0]
		} finally {
			client.release()
		}
	}

	async delete(commentId: number, userId: string): Promise<boolean> {
		const client = await pool.connect()
		try {
			const result = await client.query(
				'DELETE FROM post_comments WHERE id = $1 AND user_id = $2',
				[commentId, userId]
			)
			return (result.rowCount ?? 0) > 0
		} finally {
			client.release()
		}
	}

	async deleteById(commentId: number): Promise<boolean> {
		const client = await pool.connect()
		try {
			const result = await client.query(
				'DELETE FROM post_comments WHERE id = $1',
				[commentId]
			)
			return (result.rowCount ?? 0) > 0
		} finally {
			client.release()
		}
	}
}

export const commentRepository = new CommentRepository()

