/**
 * Service for calculating diversity scores
 * Encourages variety in content (authors, types, etc.)
 */
import { logger } from '../../shared/logger/logger';

/**
 * Calculate diversity bonus for a post
 * Returns a multiplier (0.5 to 1.5) based on diversity
 */
export function calculateDiversityBonus(
	authorId: string,
	postType: string,
	recentAuthors: string[],
	recentTypes: string[]
): number {
	let bonus = 1.0; // Base multiplier
	
	// Check if author was recently shown
	const authorFrequency = recentAuthors.filter(a => a === authorId).length;
	if (authorFrequency === 0) {
		bonus += 0.3; // Boost for new author
	} else if (authorFrequency === 1) {
		bonus += 0.1; // Small boost for second appearance
	} else if (authorFrequency >= 3) {
		bonus -= 0.2; // Penalty for too many posts from same author
	}
	
	// Check if post type was recently shown
	const typeFrequency = recentTypes.filter(t => t === postType).length;
	if (typeFrequency === 0) {
		bonus += 0.2; // Boost for new type
	} else if (typeFrequency >= 3) {
		bonus -= 0.1; // Penalty for too many posts of same type
	}
	
	// Clamp between 0.5 and 1.5
	return Math.max(0.5, Math.min(1.5, bonus));
}

/**
 * Calculate diversity score for author variety
 */
export function calculateAuthorDiversityScore(
	authorId: string,
	recentAuthors: string[]
): number {
	const uniqueAuthors = new Set(recentAuthors).size;
	const authorFrequency = recentAuthors.filter(a => a === authorId).length;
	
	// More unique authors = higher diversity
	const diversityBase = Math.min(1.0, uniqueAuthors / Math.max(1, recentAuthors.length));
	
	// Penalize if this author appears too often
	const frequencyPenalty = authorFrequency > 2 ? 0.3 : 0;
	
	return Math.max(0, diversityBase - frequencyPenalty);
}

/**
 * Calculate diversity score for content type variety
 */
export function calculateTypeDiversityScore(
	postType: string,
	recentTypes: string[]
): number {
	const uniqueTypes = new Set(recentTypes).size;
	const typeFrequency = recentTypes.filter(t => t === postType).length;
	
	// More unique types = higher diversity
	const diversityBase = Math.min(1.0, uniqueTypes / Math.max(1, recentTypes.length));
	
	// Penalize if this type appears too often
	const frequencyPenalty = typeFrequency > 2 ? 0.2 : 0;
	
	return Math.max(0, diversityBase - frequencyPenalty);
}

