/**
 * Service for calculating post popularity metrics
 * Based on likes, comments, views, etc.
 */
import pool from '../../db/postgres';
import { logger } from '../../shared/logger/logger';

export interface PostPopularityMetrics {
	likesCount: number;
	commentsCount: number;
	viewsCount: number;
	engagementRate: number;
	viralityScore: number;
	popularityScore: number; // 0-100 score
}

/**
 * Calculate popularity metrics for a single post
 */
export async function calculatePopularity(postId: number): Promise<PostPopularityMetrics> {
	const client = await pool.connect();
	
	try {
		const [likesResult, commentsResult, viewsResult] = await Promise.all([
			client.query(`
				SELECT COUNT(*) as count
				FROM post_likes
				WHERE post_id = $1
			`, [postId]),
			client.query(`
				SELECT COUNT(*) as count
				FROM post_comments
				WHERE post_id = $1
			`, [postId]),
			client.query(`
				SELECT COUNT(*) as count
				FROM post_views
				WHERE post_id = $1
			`, [postId]),
		]);
		
		const likesCount = parseInt(likesResult.rows[0]?.count || '0', 10);
		const commentsCount = parseInt(commentsResult.rows[0]?.count || '0', 10);
		const viewsCount = parseInt(viewsResult.rows[0]?.count || '0', 10);
		
		// Calculate engagement rate (likes + comments) / views
		const engagementRate = viewsCount > 0 
			? (likesCount + commentsCount) / viewsCount 
			: 0;
		
		// Calculate virality score (exponential growth indicator)
		const viralityScore = Math.min(1, 
			Math.log10(likesCount + 1) * 0.3 +
			Math.log10(commentsCount + 1) * 0.4 +
			Math.log10(viewsCount + 1) * 0.3
		);
		
		// Overall popularity score (0-100)
		const popularityScore = Math.min(100,
			Math.log10(likesCount + 1) * 20 +
			Math.log10(commentsCount + 1) * 25 +
			Math.log10(viewsCount + 1) * 15 +
			engagementRate * 30 +
			viralityScore * 10
		);
		
		return {
			likesCount,
			commentsCount,
			viewsCount,
			engagementRate,
			viralityScore,
			popularityScore,
		};
	} catch (error: any) {
		logger.error('Error calculating popularity:', error);
		return {
			likesCount: 0,
			commentsCount: 0,
			viewsCount: 0,
			engagementRate: 0,
			viralityScore: 0,
			popularityScore: 0,
		};
	} finally {
		client.release();
	}
}

/**
 * Batch calculate popularity metrics for multiple posts
 */
export async function calculateBatchPopularity(
	postIds: number[]
): Promise<Map<number, PostPopularityMetrics>> {
	if (postIds.length === 0) {
		return new Map();
	}
	
	const client = await pool.connect();
	const resultMap = new Map<number, PostPopularityMetrics>();
	
	try {
		const [likesResult, commentsResult, viewsResult] = await Promise.all([
			client.query(`
				SELECT post_id, COUNT(*) as count
				FROM post_likes
				WHERE post_id = ANY($1)
				GROUP BY post_id
			`, [postIds]),
			client.query(`
				SELECT post_id, COUNT(*) as count
				FROM post_comments
				WHERE post_id = ANY($1)
				GROUP BY post_id
			`, [postIds]),
			client.query(`
				SELECT post_id, COUNT(*) as count
				FROM post_views
				WHERE post_id = ANY($1)
				GROUP BY post_id
			`, [postIds]),
		]);
		
		// Create maps for quick lookup
		const likesMap = new Map<number, number>();
		const commentsMap = new Map<number, number>();
		const viewsMap = new Map<number, number>();
		
		likesResult.rows.forEach((row: any) => {
			likesMap.set(row.post_id, parseInt(row.count, 10));
		});
		
		commentsResult.rows.forEach((row: any) => {
			commentsMap.set(row.post_id, parseInt(row.count, 10));
		});
		
		viewsResult.rows.forEach((row: any) => {
			viewsMap.set(row.post_id, parseInt(row.count, 10));
		});
		
		// Calculate metrics for each post
		for (const postId of postIds) {
			const likesCount = likesMap.get(postId) || 0;
			const commentsCount = commentsMap.get(postId) || 0;
			const viewsCount = viewsMap.get(postId) || 0;
			
			const engagementRate = viewsCount > 0 
				? (likesCount + commentsCount) / viewsCount 
				: 0;
			
			const viralityScore = Math.min(1,
				Math.log10(likesCount + 1) * 0.3 +
				Math.log10(commentsCount + 1) * 0.4 +
				Math.log10(viewsCount + 1) * 0.3
			);
			
			const popularityScore = Math.min(100,
				Math.log10(likesCount + 1) * 20 +
				Math.log10(commentsCount + 1) * 25 +
				Math.log10(viewsCount + 1) * 15 +
				engagementRate * 30 +
				viralityScore * 10
			);
			
			resultMap.set(postId, {
				likesCount,
				commentsCount,
				viewsCount,
				engagementRate,
				viralityScore,
				popularityScore,
			});
		}
		
		return resultMap;
	} catch (error: any) {
		logger.error('Error calculating batch popularity:', error);
		return new Map();
	} finally {
		client.release();
	}
}

