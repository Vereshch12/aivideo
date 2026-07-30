/**
 * Service for managing product-post associations
 * Tracks which products were added to which posts/scenes
 */
import pool from '../db/postgres';
import { logger } from '../shared/logger/logger';

export interface PostProductAssociation {
	postId: number;
	productId: string; // MongoDB ObjectId as string
	sceneNumber?: number; // Which scene (1-based, NULL for posts without scenes)
	isActive: boolean;
	relevanceScore?: number;
	matchedKeywords?: string[];
}

/**
 * Save product associations for a post
 */
export async function savePostProducts(associations: PostProductAssociation[]): Promise<void> {
	if (associations.length === 0) {
		return;
	}

	const client = await pool.connect();
	try {
		await client.query('BEGIN');

		// Delete existing associations for this post (if any)
		const postIds = [...new Set(associations.map(a => a.postId))];
		for (const postId of postIds) {
			await client.query(
				'DELETE FROM post_products WHERE post_id = $1',
				[postId]
			);
		}

		// Insert new associations
		for (const assoc of associations) {
			await client.query(
				`INSERT INTO post_products 
				(post_id, product_id, scene_number, is_active, relevance_score, matched_keywords)
				VALUES ($1, $2, $3, $4, $5, $6)
				ON CONFLICT (post_id, product_id, scene_number) 
				DO UPDATE SET 
					is_active = EXCLUDED.is_active,
					relevance_score = EXCLUDED.relevance_score,
					matched_keywords = EXCLUDED.matched_keywords,
					updated_at = CURRENT_TIMESTAMP`,
				[
					assoc.postId,
					assoc.productId,
					assoc.sceneNumber || null,
					assoc.isActive,
					assoc.relevanceScore || null,
					assoc.matchedKeywords || [],
				]
			);
		}

		await client.query('COMMIT');
		logger.info('Post product associations saved', {
			postIds: postIds,
			associationsCount: associations.length,
		});
	} catch (error: any) {
		await client.query('ROLLBACK');
		logger.error('Error saving post product associations:', error);
		throw error;
	} finally {
		client.release();
	}
}

/**
 * Get products for a specific post
 */
export async function getPostProducts(postId: number): Promise<PostProductAssociation[]> {
	const client = await pool.connect();
	try {
		const result = await client.query<{
			post_id: number;
			product_id: string;
			scene_number: number | null;
			is_active: boolean;
			relevance_score: number | null;
			matched_keywords: string[];
		}>(
			`SELECT post_id, product_id, scene_number, is_active, relevance_score, matched_keywords
			FROM post_products
			WHERE post_id = $1
			ORDER BY scene_number NULLS LAST, relevance_score DESC NULLS LAST`,
			[postId]
		);

		return result.rows.map(row => ({
			postId: row.post_id,
			productId: row.product_id,
			sceneNumber: row.scene_number || undefined,
			isActive: row.is_active,
			relevanceScore: row.relevance_score || undefined,
			matchedKeywords: row.matched_keywords || [],
		}));
	} catch (error: any) {
		logger.error('Error getting post products:', error);
		throw error;
	} finally {
		client.release();
	}
}

/**
 * Get posts that contain a specific product
 * Returns full post data with media
 */
export async function getPostsByProduct(
	productId: string,
	limit: number = 50,
	offset: number = 0
): Promise<Array<{
	postId: number;
	sceneNumber?: number;
	isActive: boolean;
	relevanceScore?: number;
	matchedKeywords?: string[];
	createdAt: Date;
	post?: any; // Full post data
}>> {
	const client = await pool.connect();
	try {
		const result = await client.query<{
			post_id: number;
			scene_number: number | null;
			is_active: boolean;
			relevance_score: number | null;
			matched_keywords: string[];
			created_at: Date;
		}>(
			`SELECT pp.post_id, pp.scene_number, pp.is_active, pp.relevance_score, pp.matched_keywords, p.created_at
			FROM post_products pp
			JOIN posts p ON pp.post_id = p.id
			WHERE pp.product_id = $1
			ORDER BY p.created_at DESC
			LIMIT $2 OFFSET $3`,
			[productId, limit, offset]
		);

		// Load full post data for each post
		const { postRepository } = await import('../features/post/lib/repositories/post.repository');
		const postsWithData = await Promise.all(
			result.rows.map(async (row) => {
				const fullPost = await postRepository.findById(row.post_id);
				if (!fullPost) {
					logger.warn('Post not found in repository', { postId: row.post_id });
				}
				return {
					postId: row.post_id,
					sceneNumber: row.scene_number || undefined,
					isActive: row.is_active,
					relevanceScore: row.relevance_score || undefined,
					matchedKeywords: row.matched_keywords || [],
					createdAt: row.created_at,
					post: fullPost || undefined,
				};
			})
		);

		return postsWithData;
	} catch (error: any) {
		logger.error('Error getting posts by product:', error);
		throw error;
	} finally {
		client.release();
	}
}

/**
 * Update product association (enable/disable for specific post)
 */
export async function updatePostProduct(
	postId: number,
	productId: string,
	sceneNumber: number | null,
	updates: { isActive?: boolean }
): Promise<void> {
	const client = await pool.connect();
	try {
		await client.query(
			`UPDATE post_products
			SET is_active = COALESCE($1, is_active),
				updated_at = CURRENT_TIMESTAMP
			WHERE post_id = $2 AND product_id = $3 AND (scene_number = $4 OR ($4 IS NULL AND scene_number IS NULL))`,
			[updates.isActive, postId, productId, sceneNumber]
		);
	} catch (error: any) {
		logger.error('Error updating post product:', error);
		throw error;
	} finally {
		client.release();
	}
}

/**
 * Delete product association from a post
 */
export async function deletePostProduct(
	postId: number,
	productId: string,
	sceneNumber?: number
): Promise<void> {
	const client = await pool.connect();
	try {
		if (sceneNumber !== undefined) {
			await client.query(
				'DELETE FROM post_products WHERE post_id = $1 AND product_id = $2 AND scene_number = $3',
				[postId, productId, sceneNumber]
			);
		} else {
			await client.query(
				'DELETE FROM post_products WHERE post_id = $1 AND product_id = $2 AND scene_number IS NULL',
				[postId, productId]
			);
		}
	} catch (error: any) {
		logger.error('Error deleting post product:', error);
		throw error;
	} finally {
		client.release();
	}
}

