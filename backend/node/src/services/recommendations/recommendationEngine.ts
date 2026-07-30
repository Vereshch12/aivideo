/**
 * Advanced recommendation engine with multi-factor scoring
 * Similar to Instagram, TikTok, YouTube algorithms
 */
import pool from '../../db/postgres';
import { logger } from '../../shared/logger/logger';
import { analyzeUserPreferences, getUserPostInteraction } from './userPreferencesService';
import { calculateBatchPopularity, PostPopularityMetrics } from './popularityService';
import { calculateTimeDecayScore, getRecencyBoost } from './timeDecayService';
import { calculateDiversityBonus } from './diversityService';
import { calculateBatchEngagement } from './engagementService';
import { calculateSocialGraphScore } from './socialGraphService';

export interface ScoredPost {
	postId: number;
	score: number;
	breakdown: {
		popularityScore: number;
		timeDecayScore: number;
		preferenceScore: number;
		diversityScore: number;
		engagementScore: number;
		socialScore: number;
	};
	metrics: PostPopularityMetrics;
}

export interface RecommendationOptions {
	userId: string;
	limit: number;
	excludePostIds?: number[];
	cursor?: number;
	postType?: 'media' | 'prompt' | 'scenario';
}

/**
 * Main recommendation engine
 * Combines multiple factors for intelligent recommendations
 */
export async function generateRecommendations(
	options: RecommendationOptions
): Promise<ScoredPost[]> {
	const { userId, limit, excludePostIds = [], cursor, postType } = options;
	
	try {
		// Step 1: Get candidate posts from database
		const candidates = await getCandidatePosts({
			userId,
			limit: Math.max(limit * 5, 50), // Get 5x more candidates for better recommendations
			excludePostIds,
			cursor,
			postType,
		});
		
		if (candidates.length === 0) {
			return [];
		}
		
		// Step 2: Analyze user preferences (cache this if possible)
		const userPreferences = await analyzeUserPreferences(userId);
		
		// Step 3: Calculate popularity and engagement metrics for all candidates
		const postIds = candidates.map(p => p.id);
		const [popularityMap, engagementMap] = await Promise.all([
			calculateBatchPopularity(postIds),
			calculateBatchEngagement(postIds),
		]);
		
		// Step 4: Score each candidate post
		const scoredPosts: ScoredPost[] = [];
		
		const authorCounts = new Map<string, number>(); // For diversity
		const seenAuthors = new Set<string>();
		const recentAuthors: string[] = []; // Track recent authors for diversity
		const recentTypes: string[] = []; // Track recent types for diversity
		
		for (const post of candidates) {
			const popularity = popularityMap.get(post.id) || {
				likesCount: 0,
				commentsCount: 0,
				viewsCount: 0,
				engagementRate: 0,
				viralityScore: 0,
				popularityScore: 0,
			};
			
			// Check user interaction (penalize already interacted posts, but don't skip)
			const interaction = await getUserPostInteraction(userId, post.id);
			// Don't skip posts - just penalize them slightly
			
			// Calculate individual score components
			const popularityScore = popularity.popularityScore;
			const timeDecayScore = calculateTimeDecayScore(new Date(post.created_at));
			const recencyBoost = getRecencyBoost(new Date(post.created_at));
			
			// Preference score based on user behavior
			let preferenceScore = 0.5; // Base score
			
			// Boost if from liked author
			if (userPreferences.likedAuthors.includes(post.created_by_user_id)) {
				preferenceScore += 0.3;
			}
			
			// Boost if preferred post type
			const postType = post.post_type || 'media';
			if (userPreferences.likedPostTypes.includes(postType)) {
				preferenceScore += 0.2;
			}
			
			// Penalize if user already interacted (but not too much - allow re-engagement)
			if (interaction.viewed && !interaction.liked && !interaction.commented) {
				preferenceScore -= 0.2; // Penalty for viewed without engagement
			}
			if (interaction.liked) {
				preferenceScore -= 0.15; // Slight penalty for already liked
			}
			if (interaction.commented) {
				preferenceScore -= 0.1; // Slight penalty for commented
			}
			
			// Diversity score - encourage variety in authors and content
			const author = post.created_by_user_id;
			const authorPostCount = authorCounts.get(author) || 0;
			const diversityBonus = calculateDiversityBonus(
				author,
				postType,
				recentAuthors.slice(-10), // Last 10 authors
				recentTypes.slice(-10) // Last 10 types
			);
			
			const baseDiversityScore = seenAuthors.has(author) 
				? Math.max(0.3, 1.0 - (authorPostCount * 0.1)) // Penalize repeated authors
				: 1.0; // Boost new authors
			
			const diversityScore = baseDiversityScore * diversityBonus;
			
			authorCounts.set(author, authorPostCount + 1);
			seenAuthors.add(author);
			recentAuthors.push(author);
			recentTypes.push(postType);
			
			// Engagement score - based on watch time, completion rate, etc.
			const engagement = engagementMap.get(post.id) || {
				watchTime: 0,
				completionRate: 0,
				replayRate: 0,
				skipRate: 1,
				interactionRate: 0,
			};
			
			const engagementScore = Math.min(1.0,
				engagement.interactionRate * 0.4 + // Overall interaction
				engagement.completionRate * 0.3 + // Completion rate
				(1 - engagement.skipRate) * 0.2 + // Low skip rate
				engagement.replayRate * 0.1 // Replay rate
			);
			
			// Social graph score - follow relationships, similar users
			const socialScore = await calculateSocialGraphScore(userId, post.created_by_user_id);
			
			// Combined score with improved weights (based on Instagram/TikTok/YouTube)
			// Popularity: 20%, Time: 20%, Preferences: 20%, Engagement: 20%, Social: 10%, Diversity: 10%
			const finalScore = 
				(popularityScore / 100 * 0.20) +
				(timeDecayScore * recencyBoost * 0.20) +
				(preferenceScore * 0.20) +
				(engagementScore * 0.20) +
				(socialScore * 0.10) +
				(diversityScore * 0.10);
			
			scoredPosts.push({
				postId: post.id,
				score: finalScore,
				breakdown: {
					popularityScore: popularityScore / 100,
					timeDecayScore: timeDecayScore * recencyBoost,
					preferenceScore,
					diversityScore,
					engagementScore,
					socialScore,
				},
				metrics: popularity,
			});
		}
		
		// Step 5: Sort by score and return top N
		scoredPosts.sort((a, b) => b.score - a.score);
		
		logger.info('Recommendation scores calculated', {
			userId,
			candidatesCount: candidates.length,
			scoredCount: scoredPosts.length,
			topScores: scoredPosts.slice(0, 5).map(p => ({
				postId: p.postId,
				score: p.score.toFixed(3),
			})),
		});
		
		return scoredPosts.slice(0, limit);
	} catch (error: any) {
		logger.error('Error generating recommendations:', error);
		// Fallback to simple query
		return [];
	}
}

/**
 * Get candidate posts from database
 */
async function getCandidatePosts(opts: {
	userId: string;
	limit: number;
	excludePostIds: number[];
	cursor?: number;
	postType?: 'media' | 'prompt' | 'scenario';
}): Promise<any[]> {
	const client = await pool.connect();
	
	try {
		let sql = `
			SELECT p.*
			FROM posts p
			WHERE 1=1
		`;
		
		const params: any[] = [];
		let paramIndex = 1;
		
		// Filter by post type
		if (opts.postType) {
			sql += ` AND p.post_type = $${paramIndex}`;
			params.push(opts.postType);
			paramIndex++;
		}
		
		// Exclude post IDs
		if (opts.excludePostIds.length > 0) {
			sql += ` AND p.id != ALL($${paramIndex})`;
			params.push(opts.excludePostIds);
			paramIndex++;
		}
		
		// Cursor-based pagination
		if (opts.cursor) {
			sql += ` AND p.id > $${paramIndex}`;
			params.push(opts.cursor);
			paramIndex++;
		}
		
		// Order by creation date (newer first) for initial selection
		sql += ` ORDER BY p.created_at DESC LIMIT $${paramIndex}`;
		params.push(opts.limit);
		
		const result = await client.query(sql, params);
		return result.rows;
	} catch (error: any) {
		logger.error('Error getting candidate posts:', error);
		return [];
	} finally {
		client.release();
	}
}

/**
 * Get final posts with media after scoring
 */
export async function getScoredPostsWithMedia(
	scoredPosts: ScoredPost[]
): Promise<any[]> {
	if (scoredPosts.length === 0) {
		return [];
	}
	
	const client = await pool.connect();
	const postIds = scoredPosts.map(p => p.postId);
	
	try {
		// Get posts in score order
		const postsQuery = `
			SELECT p.*
			FROM posts p
			WHERE p.id = ANY($1)
		`;
		const postsResult = await client.query(postsQuery, [postIds]);
		
		// Create map for quick lookup
		const postsMap = new Map<number, any>();
		postsResult.rows.forEach((post: any) => {
			postsMap.set(post.id, post);
		});
		
		// Get media for all posts
		const mediaQuery = `
			SELECT *
			FROM post_media
			WHERE post_id = ANY($1)
			ORDER BY post_id, order_index ASC
		`;
		const mediaResult = await client.query(mediaQuery, [postIds]);
		
		// Group media by post_id
		const mediaMap = new Map<number, any[]>();
		mediaResult.rows.forEach((media: any) => {
			if (!mediaMap.has(media.post_id)) {
				mediaMap.set(media.post_id, []);
			}
			mediaMap.get(media.post_id)!.push(media);
		});
		
		// Combine posts with media in score order
		const result = scoredPosts
			.map(scored => {
				const post = postsMap.get(scored.postId);
				if (!post) return null;
				
				return {
					...post,
					media: mediaMap.get(scored.postId) || [],
					_recommendationScore: scored.score,
					_recommendationBreakdown: scored.breakdown,
				};
			})
			.filter(p => p !== null);
		
		return result;
	} catch (error: any) {
		logger.error('Error getting scored posts with media:', error);
		return [];
	} finally {
		client.release();
	}
}

