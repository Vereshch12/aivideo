/**
 * Service for social graph analysis
 * Considers follow relationships, similar users, etc.
 */
import pool from '../../db/postgres';
import { logger } from '../../shared/logger/logger';
import { subscriptionRepository } from '../../features/subscription/lib/repositories/subscription.repository';

/**
 * Check if user follows the post author
 * Uses MongoDB Subscription model
 */
export async function doesUserFollowAuthor(userId: string, authorId: string): Promise<boolean> {
	try {
		const exists = await subscriptionRepository.exists(userId, authorId);
		return exists;
	} catch (error: any) {
		logger.error('Error checking follow relationship:', error);
		return false;
	}
}

/**
 * Get users similar to current user (based on likes/interactions)
 */
export async function getSimilarUsers(userId: string, limit: number = 10): Promise<string[]> {
	const client = await pool.connect();
	
	try {
		// Find users who liked similar posts
		// Fixed: removed DISTINCT and added COUNT(*) to SELECT for ORDER BY
		const result = await client.query(`
			SELECT p2.created_by_user_id as similar_user_id, COUNT(*) as similarity_score
			FROM post_likes pl1
			JOIN posts p1 ON pl1.post_id = p1.id
			JOIN post_likes pl2 ON pl2.post_id = p1.id
			JOIN posts p2 ON pl2.post_id = p2.id
			WHERE pl1.user_id = $1
				AND pl2.user_id != $1
				AND p2.created_by_user_id != $1
			GROUP BY p2.created_by_user_id
			ORDER BY similarity_score DESC
			LIMIT $2
		`, [userId, limit]);
		
		return result.rows.map((row: any) => row.similar_user_id);
	} catch (error: any) {
		logger.error('Error finding similar users:', error);
		return [];
	} finally {
		client.release();
	}
}

/**
 * Calculate social graph score for a post
 */
export async function calculateSocialGraphScore(
	userId: string,
	postAuthorId: string
): Promise<number> {
	let score = 0.5; // Base score
	
	// Boost if user follows the author
	const isFollowing = await doesUserFollowAuthor(userId, postAuthorId);
	if (isFollowing) {
		score += 0.4; // Strong boost for followed users
	}
	
	// Boost if author is similar to user's preferences
	const similarUsers = await getSimilarUsers(userId, 20);
	if (similarUsers.includes(postAuthorId)) {
		score += 0.2; // Boost for similar users
	}
	
	return Math.min(1, score);
}

