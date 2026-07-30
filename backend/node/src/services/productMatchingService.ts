/**
 * Service for matching products with user prompts by trigger words
 */
import Product from '../models/Product';
import { logger } from '../shared/logger/logger';

export interface MatchedProduct {
	product: any;
	relevanceScore: number;
	matchedKeywords: string[];
	reason: string;
}

/**
 * Extract word root for better matching (handles declensions, cases, etc.)
 * Works for Russian and English
 */
function extractWordRoot(word: string, minRootLength: number = 3): string {
	const lower = word.toLowerCase().trim();
	
	// For very short words, return as is
	if (lower.length <= minRootLength) {
		return lower;
	}
	
	// Russian endings (longest first for better accuracy)
	const russianEndings = [
		// Plural endings
		'ями', 'ами', 'ов', 'ев', 'ах', 'ях', 'ам', 'ям', 'ей',
		// Case endings
		'ому', 'ему', 'ого', 'его', 'ом', 'ем', 'ой', 'ей', 'ую', 'юю', 'ым', 'им',
		// Simple endings
		'у', 'ю', 'е', 'и', 'о', 'а', 'я', 'ы',
	];
	
	// English endings
	const englishEndings = [
		'ing', 'ers', 'est', 'ies', 'ied', 'es', 'ed', 'er', 'ly', 's',
		'ion', 'tion', 'sion', 'ness', 'ment', 'able', 'ible', 'ful', 'less',
		'ous', 'ious', 'eous', 'al', 'ic', 'ical', 'ive', 'ative', 'itive',
	];
	
	// Try removing endings (longest first)
	const allEndings = [...russianEndings, ...englishEndings].sort((a, b) => b.length - a.length);
	
	for (const ending of allEndings) {
		if (lower.endsWith(ending) && lower.length - ending.length >= minRootLength) {
			return lower.substring(0, lower.length - ending.length);
		}
	}
	
	// If no ending found, return word as is (might be a root already)
	return lower;
}

/**
 * Check if two words match considering declensions and cases
 */
function isWordMatch(word1: string, word2: string): boolean {
	const w1 = word1.toLowerCase().trim();
	const w2 = word2.toLowerCase().trim();
	
	// Exact match
	if (w1 === w2) {
		return true;
	}
	
	// Substring match (for compound words)
	if (w1.length >= 4 && w2.length >= 4) {
		if (w1.includes(w2) || w2.includes(w1)) {
			return true;
		}
	}
	
	// Root match
	const root1 = extractWordRoot(w1);
	const root2 = extractWordRoot(w2);
	
	if (root1 === root2 && root1.length >= 3) {
		return true;
	}
	
	// Check if roots contain each other (for similar words)
	if (root1.length >= 4 && root2.length >= 4) {
		if (root1.includes(root2) || root2.includes(root1)) {
			return true;
		}
	}
	
	// Prefix match (first 4-5 characters)
	if (root1.length >= 4 && root2.length >= 4) {
		const prefixLen = Math.min(4, Math.min(root1.length, root2.length));
		if (root1.substring(0, prefixLen) === root2.substring(0, prefixLen)) {
			return true;
		}
	}
	
	return false;
}

/**
 * Extract words from prompt (min 3 characters)
 */
function extractWords(prompt: string): string[] {
	const lower = prompt.toLowerCase();
	const words = lower.match(/[\p{L}\p{M}]{3,}/gu) || [];
	// Filter out common stop words
	const stopWords = new Set([
		'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
		'from', 'up', 'about', 'into', 'through', 'during', 'including', 'against', 'among',
		'это', 'как', 'там', 'для', 'что', 'где', 'когда', 'кто', 'чем', 'который',
	]);
	return words.filter(word => !stopWords.has(word));
}

/**
 * Check if product keywords match any words from prompt
 * Handles different languages and declensions/cases
 */
function findMatchingKeywords(product: any, promptWords: string[]): string[] {
	const matched: string[] = [];
	const productKeywords = product.keywords || [];
	const brandName = (product.brandName || '').toLowerCase();
	const productName = (product.productName || '').toLowerCase();
	
	// Combine all product keywords including brand and product name
	const allKeywords: string[] = [
		...productKeywords.map((k: string) => k.toLowerCase()),
		...(brandName ? [brandName, ...brandName.split(/\s+/)] : []),
		...(productName ? [productName, ...productName.split(/\s+/)] : [])
	];
	
	// Match keywords with prompt words using flexible matching
	for (const keyword of allKeywords) {
		if (keyword.length < 3) continue;
		
		// Also split compound keywords (e.g., "бассейны и сайны" -> ["бассейны", "и", "сайны"])
		const keywordWords = keyword.split(/\s+/).filter(w => w.length >= 3);
		
		for (const kw of [keyword, ...keywordWords]) {
			for (const promptWord of promptWords) {
				// Use flexible matching that handles declensions
				if (isWordMatch(kw, promptWord)) {
					if (!matched.includes(keyword)) {
						matched.push(keyword);
					}
					break;
				}
			}
			
			if (matched.includes(keyword)) {
				break; // Already matched, no need to check other words
			}
		}
	}
	
	return matched;
}

/**
 * Match products for a scene by trigger words
 */
export async function matchProductsForScene(
	scenePrompt: string,
	maxProducts: number = 2
): Promise<MatchedProduct[]> {
	try {
		const promptWords = extractWords(scenePrompt);
		
		if (promptWords.length === 0) {
			logger.info('No words found in scene prompt', {
				scenePreview: scenePrompt.substring(0, 80),
			});
			return [];
		}
		
		// Find all products that match any keyword
		const products = await Product.find({ isActive: true }).lean();
		
		const matched: MatchedProduct[] = [];
		const usedProductIds = new Set<string>();
		
		// Group products by matched keywords to ensure diversity
		const productsByKeyword = new Map<string, any[]>();
		
		for (const product of products) {
			const matchedKeywords = findMatchingKeywords(product, promptWords);
			
			if (matchedKeywords.length > 0) {
				for (const keyword of matchedKeywords) {
					if (!productsByKeyword.has(keyword)) {
						productsByKeyword.set(keyword, []);
					}
					productsByKeyword.get(keyword)!.push(product);
				}
			}
		}
		
		// Select different products for each keyword
		// Shuffle to get variety
		const shuffledKeywords = Array.from(productsByKeyword.keys()).sort(() => Math.random() - 0.5);
		
		for (const keyword of shuffledKeywords) {
			if (matched.length >= maxProducts) break;
			
			const productsForKeyword = productsByKeyword.get(keyword) || [];
			// Shuffle products to get different ones each time
			const shuffled = productsForKeyword.sort(() => Math.random() - 0.5);
			
			for (const product of shuffled) {
				if (matched.length >= maxProducts) break;
				
				const productId = product._id.toString();
				// Skip if already selected
				if (usedProductIds.has(productId)) continue;
				
				const matchedKeywords = findMatchingKeywords(product, promptWords);
				matched.push({
					product,
					relevanceScore: matchedKeywords.length * 10, // Simple score
					matchedKeywords,
					reason: `Matched keyword: ${matchedKeywords.join(', ')}`,
				});
				
				usedProductIds.add(productId);
			}
		}
		
		logger.info('Scene product matching completed', {
			scenePreview: scenePrompt.substring(0, 80),
			matchedCount: matched.length,
			selectedProducts: matched.map(m => ({
				brand: m.product.brandName,
				product: m.product.productName,
				keywords: m.matchedKeywords,
			})),
		});
		
		return matched;
	} catch (error: any) {
		logger.error('Error matching products for scene:', error);
		return [];
	}
}

/**
 * Match products for multiple scenes
 */
export async function matchProductsForScenes(
	scenes: Array<{ scene?: number; description?: string; image_prompt?: string }>,
	maxProductsPerScene: number = 2
): Promise<Map<number, MatchedProduct[]>> {
	const result = new Map<number, MatchedProduct[]>();
	const usedProductIds = new Set<string>();
	
	logger.info('Matching products for scenes', {
		sceneCount: scenes.length,
		maxProductsPerScene,
	});
	
	for (const scene of scenes) {
		const sceneNum = scene.scene || 1;
		const scenePrompt = scene.image_prompt || scene.description || '';
		
		if (!scenePrompt.trim()) {
			continue;
		}
		
		// Find products for this scene
		const matched = await matchProductsForScene(scenePrompt, maxProductsPerScene * 3);
		
		// Filter out products already used in other scenes
		const available = matched.filter(m => {
			const productId = m.product._id.toString();
			if (usedProductIds.has(productId)) {
				return false;
			}
			usedProductIds.add(productId);
			return true;
		});
		
		// Take up to maxProductsPerScene
		const selected = available.slice(0, maxProductsPerScene);
		
		if (selected.length > 0) {
			result.set(sceneNum, selected);
		}
		
		logger.info(`Scene ${sceneNum}: Selected ${selected.length} products`, {
			scenePreview: scenePrompt.substring(0, 80),
			products: selected.map(m => ({
				brand: m.product.brandName,
				product: m.product.productName,
			})),
		});
	}
	
	return result;
}

/**
 * Select products for video (fallback when no scenes)
 */
export async function selectProductsForVideo(
	prompt: string,
	maxProducts: number = 5
): Promise<any[]> {
	try {
		const matched = await matchProductsForScene(prompt, maxProducts);
		return matched.map(m => m.product);
	} catch (error: any) {
		logger.error('Error selecting products for video:', error);
		return [];
	}
}

/**
 * Get products with rotation (fallback)
 */
export async function getProductsWithRotation(
	maxProducts: number = 3
): Promise<any[]> {
	try {
		const products = await Product.find({ isActive: true })
			.sort({
				lastUsedAt: 1,
				priority: 1,
				usageCount: 1,
			})
			.limit(maxProducts)
			.lean();
		
		return products;
	} catch (error: any) {
		logger.error('Error getting products with rotation:', error);
		return [];
	}
}