/**
 * Service for analyzing user preferences
 * Based on user's interaction history
 */
import pool from '../../db/postgres';
import { logger } from '../../shared/logger/logger';

export interface UserPreferences {
	likedAuthors: string[];
	likedPostTypes: string[];
	preferredCategories: string[];
}

export interface UserPostInteraction {
	viewed: boolean;
	liked: boolean;
	commented: boolean;
}

/**
 * Analyze user preferences based on interaction history
 */
export async function analyzeUserPreferences(userId: string): Promise<UserPreferences> {
	const client = await pool.connect();
	
	try {
		// Get authors user has liked
		const likedAuthorsResult = await client.query(`
			SELECT DISTINCT p.created_by_user_id as author_id
			FROM post_likes pl
			JOIN posts p ON pl.post_id = p.id
			WHERE pl.user_id = $1
			LIMIT 50
		`, [userId]);
		
		// Get post types user has liked
		const likedTypesResult = await client.query(`
			SELECT DISTINCT p.post_type
			FROM post_likes pl
			JOIN posts p ON pl.post_id = p.id
			WHERE pl.user_id = $1
			GROUP BY p.post_type
			ORDER BY COUNT(*) DESC
			LIMIT 10
		`, [userId]);
		
		return {
			likedAuthors: likedAuthorsResult.rows.map((row: any) => row.author_id),
			likedPostTypes: likedTypesResult.rows.map((row: any) => row.post_type || 'media'),
			preferredCategories: [], // TODO: implement category analysis
		};
	} catch (error: any) {
		logger.error('Error analyzing user preferences:', error);
		return {
			likedAuthors: [],
			likedPostTypes: [],
			preferredCategories: [],
		};
	} finally {
		client.release();
	}
}

/**
 * Get user's interaction with a specific post
 */
export async function getUserPostInteraction(
	userId: string,
	postId: number
): Promise<UserPostInteraction> {
	const client = await pool.connect();
	
	try {
		const [viewedResult, likedResult, commentedResult] = await Promise.all([
			client.query(`
				SELECT COUNT(*) as count
				FROM post_views
				WHERE user_id = $1 AND post_id = $2
			`, [userId, postId]),
			client.query(`
				SELECT COUNT(*) as count
				FROM post_likes
				WHERE user_id = $1 AND post_id = $2
			`, [userId, postId]),
			client.query(`
				SELECT COUNT(*) as count
				FROM post_comments
				WHERE user_id = $1 AND post_id = $2
			`, [userId, postId]),
		]);
		
		return {
			viewed: parseInt(viewedResult.rows[0]?.count || '0', 10) > 0,
			liked: parseInt(likedResult.rows[0]?.count || '0', 10) > 0,
			commented: parseInt(commentedResult.rows[0]?.count || '0', 10) > 0,
		};
	} catch (error: any) {
		logger.error('Error getting user post interaction:', error);
		return {
			viewed: false,
			liked: false,
			commented: false,
		};
	} finally {
		client.release();
	}
}

