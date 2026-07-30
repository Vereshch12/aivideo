/**
 * Service for calculating engagement metrics
 * Based on Instagram, TikTok, YouTube algorithms
 */
import pool from '../../db/postgres';
import { logger } from '../../shared/logger/logger';

export interface EngagementMetrics {
	watchTime: number; // Average watch time in seconds
	completionRate: number; // Percentage of video watched (0-1)
	replayRate: number; // How often users replay the content
	skipRate: number; // How often users skip (0-1, lower is better)
	interactionRate: number; // Combined interaction rate
}

/**
 * Calculate engagement metrics for a post
 */
export async function calculateEngagementMetrics(postId: number): Promise<EngagementMetrics> {
	const client = await pool.connect();
	
	try {
		// Get view statistics
		const viewsQuery = `
			SELECT 
				AVG(view_duration_seconds) as avg_watch_time,
				COUNT(*) as total_views,
				COUNT(CASE WHEN view_duration_seconds > 0 THEN 1 END) as views_with_duration
			FROM post_views
			WHERE post_id = $1
		`;
		const viewsResult = await client.query(viewsQuery, [postId]);
		
		// Get post media duration
		const mediaQuery = `
			SELECT AVG(duration_seconds) as avg_duration
			FROM post_media
			WHERE post_id = $1 AND media_type = 'video'
		`;
		const mediaResult = await client.query(mediaQuery, [postId]);
		
		const avgWatchTime = parseFloat(viewsResult.rows[0]?.avg_watch_time || '0');
		const totalViews = parseInt(viewsResult.rows[0]?.total_views || '0', 10);
		const viewsWithDuration = parseInt(viewsResult.rows[0]?.views_with_duration || '0', 10);
		const avgDuration = parseFloat(mediaResult.rows[0]?.avg_duration || '0');
		
		// Calculate completion rate
		const completionRate = avgDuration > 0 
			? Math.min(1, avgWatchTime / avgDuration)
			: 0;
		
		// Calculate replay rate (users who viewed multiple times)
		const replayQuery = `
			SELECT COUNT(*) as replay_count
			FROM (
				SELECT user_id, COUNT(*) as view_count
				FROM post_views
				WHERE post_id = $1 AND user_id IS NOT NULL
				GROUP BY user_id
				HAVING COUNT(*) > 1
			) replays
		`;
		const replayResult = await client.query(replayQuery, [postId]);
		const replayCount = parseInt(replayResult.rows[0]?.replay_count || '0', 10);
		const replayRate = totalViews > 0 ? replayCount / totalViews : 0;
		
		// Calculate skip rate (views with very short duration)
		const skipThreshold = avgDuration > 0 ? avgDuration * 0.1 : 3; // Skip if watched less than 10% or 3 seconds
		const skipQuery = `
			SELECT COUNT(*) as skip_count
			FROM post_views
			WHERE post_id = $1 AND view_duration_seconds < $2
		`;
		const skipResult = await client.query(skipQuery, [postId, skipThreshold]);
		const skipCount = parseInt(skipResult.rows[0]?.skip_count || '0', 10);
		const skipRate = totalViews > 0 ? skipCount / totalViews : 0;
		
		// Combined interaction rate
		const interactionRate = Math.min(1, 
			completionRate * 0.5 + // Completion is most important
			(1 - skipRate) * 0.3 + // Low skip rate is good
			replayRate * 0.2 // Replays indicate quality
		);
		
		return {
			watchTime: avgWatchTime,
			completionRate,
			replayRate,
			skipRate,
			interactionRate,
		};
	} catch (error: any) {
		logger.error('Error calculating engagement metrics:', error);
		return {
			watchTime: 0,
			completionRate: 0,
			replayRate: 0,
			skipRate: 1,
			interactionRate: 0,
		};
	} finally {
		client.release();
	}
}

/**
 * Batch calculate engagement metrics
 */
export async function calculateBatchEngagement(postIds: number[]): Promise<Map<number, EngagementMetrics>> {
	if (postIds.length === 0) {
		return new Map();
	}
	
	const client = await pool.connect();
	const resultMap = new Map<number, EngagementMetrics>();
	
	try {
		// Get all metrics in batch
		const [viewsResult, mediaResult, replayResult] = await Promise.all([
			client.query(`
				SELECT 
					post_id,
					AVG(view_duration_seconds) as avg_watch_time,
					COUNT(*) as total_views
				FROM post_views
				WHERE post_id = ANY($1)
				GROUP BY post_id
			`, [postIds]),
			client.query(`
				SELECT 
					post_id,
					AVG(duration_seconds) as avg_duration
				FROM post_media
				WHERE post_id = ANY($1) AND media_type = 'video'
				GROUP BY post_id
			`, [postIds]),
			client.query(`
				SELECT 
					post_id,
					COUNT(*) as replay_count
				FROM (
					SELECT post_id, user_id, COUNT(*) as view_count
					FROM post_views
					WHERE post_id = ANY($1) AND user_id IS NOT NULL
					GROUP BY post_id, user_id
					HAVING COUNT(*) > 1
				) replays
				GROUP BY post_id
			`, [postIds]),
		]);
		
		// Create maps
		const viewsMap = new Map<number, { watchTime: number; totalViews: number }>();
		const mediaMap = new Map<number, number>();
		const replayMap = new Map<number, number>();
		
		viewsResult.rows.forEach((row: any) => {
			viewsMap.set(row.post_id, {
				watchTime: parseFloat(row.avg_watch_time || '0'),
				totalViews: parseInt(row.total_views, 10),
			});
		});
		
		mediaResult.rows.forEach((row: any) => {
			mediaMap.set(row.post_id, parseFloat(row.avg_duration || '0'));
		});
		
		replayResult.rows.forEach((row: any) => {
			replayMap.set(row.post_id, parseInt(row.replay_count, 10));
		});
		
		// Calculate metrics for each post
		for (const postId of postIds) {
			const views = viewsMap.get(postId) || { watchTime: 0, totalViews: 0 };
			const duration = mediaMap.get(postId) || 0;
			const replays = replayMap.get(postId) || 0;
			
			const completionRate = duration > 0 
				? Math.min(1, views.watchTime / duration)
				: 0;
			
			const replayRate = views.totalViews > 0 ? replays / views.totalViews : 0;
			const skipThreshold = duration > 0 ? duration * 0.1 : 3;
			
			// Simplified skip rate calculation
			const skipRate = views.watchTime < skipThreshold ? 0.5 : 0.1;
			
			const interactionRate = Math.min(1,
				completionRate * 0.5 +
				(1 - skipRate) * 0.3 +
				replayRate * 0.2
			);
			
			resultMap.set(postId, {
				watchTime: views.watchTime,
				completionRate,
				replayRate,
				skipRate,
				interactionRate,
			});
		}
		
		return resultMap;
	} catch (error: any) {
		logger.error('Error calculating batch engagement:', error);
		return new Map();
	} finally {
		client.release();
	}
}



