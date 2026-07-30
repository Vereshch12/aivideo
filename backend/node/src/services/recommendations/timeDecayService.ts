/**
 * Service for calculating time decay scores
 * Newer posts get higher scores
 */
import { logger } from '../../shared/logger/logger';

/**
 * Calculate time decay score based on post age
 * Returns a score between 0 and 1, where 1 is newest
 */
export function calculateTimeDecayScore(createdAt: Date): number {
	const now = Date.now();
	const postTime = createdAt.getTime();
	const ageInHours = (now - postTime) / (1000 * 60 * 60);
	
	// Exponential decay: newer posts get higher scores
	// Posts from last hour: ~1.0
	// Posts from last day: ~0.8
	// Posts from last week: ~0.5
	// Posts from last month: ~0.2
	// Posts older than month: ~0.1
	
	if (ageInHours < 1) {
		return 1.0; // Very recent
	} else if (ageInHours < 24) {
		return 0.8 + (0.2 * (1 - ageInHours / 24)); // First day
	} else if (ageInHours < 168) { // 1 week
		return 0.5 + (0.3 * (1 - (ageInHours - 24) / 144)); // First week
	} else if (ageInHours < 720) { // 1 month
		return 0.2 + (0.3 * (1 - (ageInHours - 168) / 552)); // First month
	} else {
		return Math.max(0.1, 0.2 - (ageInHours - 720) / 10000); // Older posts
	}
}

/**
 * Get recency boost multiplier
 * Additional boost for very recent posts
 */
export function getRecencyBoost(createdAt: Date): number {
	const now = Date.now();
	const postTime = createdAt.getTime();
	const ageInHours = (now - postTime) / (1000 * 60 * 60);
	
	// Extra boost for posts less than 6 hours old
	if (ageInHours < 1) {
		return 1.5; // 50% boost for posts less than 1 hour old
	} else if (ageInHours < 6) {
		return 1.3; // 30% boost for posts less than 6 hours old
	} else if (ageInHours < 24) {
		return 1.1; // 10% boost for posts less than 1 day old
	} else {
		return 1.0; // No boost for older posts
	}
}

/**
 * Calculate time-based score with decay
 * Combines time decay and recency boost
 */
export function calculateTimeBasedScore(createdAt: Date): number {
	const decayScore = calculateTimeDecayScore(createdAt);
	const recencyBoost = getRecencyBoost(createdAt);
	return decayScore * recencyBoost;
}

