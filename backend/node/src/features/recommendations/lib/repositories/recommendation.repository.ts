/**
 * Репозиторий для работы с рекомендациями (PostgreSQL) на будущее
 * Сохраняем рекомендации для ML анализа
 */

import pool from '../../../../db/postgres'

export interface Recommendation {
	id: number
	user_id: string | null
	video_id: number
	score: number
	shown_at: Date
	clicked: boolean
}

export interface SaveRecommendationData {
	userId?: string | null
	videoId: string
	score: number
	shownAt: Date
}

export interface SavePostRecommendationData {
	userId?: string | null
	postId: string
	score: number
	shownAt: Date
}

export interface IRecommendationRepository {
	save(data: SaveRecommendationData): Promise<void>
	savePostRecommendation(data: SavePostRecommendationData): Promise<void>
	markClick(recommendationId: string): Promise<void>
}

class RecommendationRepository implements IRecommendationRepository {
	async save(data: SaveRecommendationData): Promise<void> {
		const client = await pool.connect()
		try {
			await client.query(
				`INSERT INTO video_recommendations (
					user_id, video_id, score, shown_at
				) VALUES ($1, $2, $3, $4)`,
				[data.userId, data.videoId, data.score, data.shownAt]
			)
		} catch (error) {
			console.error('Error saving recommendation:', error)
			// Не прерываем выполнение при ошибке логирования
		} finally {
			client.release()
		}
	}

	async savePostRecommendation(data: SavePostRecommendationData): Promise<void> {
		const client = await pool.connect()
		try {
			await client.query(
				`INSERT INTO post_recommendations (
					user_id, post_id, score, shown_at
				) VALUES ($1, $2, $3, $4)`,
				[data.userId, data.postId, data.score, data.shownAt]
			)
		} catch (error) {
			console.error('Error saving post recommendation:', error)
			// Не прерываем выполнение при ошибке логирования
		} finally {
			client.release()
		}
	}

	async markClick(recommendationId: string): Promise<void> {
		const client = await pool.connect()
		try {
			await client.query(
				`UPDATE video_recommendations 
				SET clicked = TRUE 
				WHERE id = $1`,
				[recommendationId]
			)
		} catch (error) {
			console.error('Error marking click:', error)
		} finally {
			client.release()
		}
	}
}

export const recommendationRepository = new RecommendationRepository()

