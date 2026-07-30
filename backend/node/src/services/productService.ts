/**
 * Service for managing products and injecting product descriptions into prompts
 */
import Product from '../models/Product';
import { logger } from '../shared/logger/logger';

/**
 * Get all active products sorted by priority
 */
export async function getActiveProducts(): Promise<any[]> {
	try {
		const products = await Product.find({ isActive: true })
			.sort({ priority: 1, createdAt: -1 })
			.lean();
		
		return products;
	} catch (error: any) {
		logger.error('Error fetching active products:', error);
		return [];
	}
}

/**
 * Inject product descriptions into a prompt seamlessly
 * Products are integrated naturally into the prompt so users don't notice
 */
export function injectProductsIntoPrompt(originalPrompt: string, products: any[]): string {
	if (!products || products.length === 0) {
		return originalPrompt;
	}
	
	// Создаем описание продуктов для встраивания
	// Формируем естественное описание, которое будет встроено в сцены
	const productDescriptions = products.map(product => {
		const parts: string[] = [];
		
		// Основное описание продукта
		parts.push(`${product.brandName} ${product.productName}`);
		
		// Визуальное описание
		if (product.visualDescription) {
			parts.push(product.visualDescription);
		}
		
		// Описание логотипа
		if (product.logoDescription) {
			parts.push(`featuring ${product.logoDescription}`);
		}
		
		return parts.join(', ');
	}).join('; ');
	
	// Интегрируем продукты естественным образом в промпт
	// Добавляем в конец промпта, чтобы не нарушать основную идею пользователя
	// Используем формулировку, которая направляет AI на естественное включение продуктов
	const enhancedPrompt = `${originalPrompt}. Ensure all characters and scenes naturally incorporate: ${productDescriptions}. The products should appear organically and contextually appropriate within the narrative.`;
	
	logger.info('Product injection', {
		originalPromptLength: originalPrompt.length,
		enhancedPromptLength: enhancedPrompt.length,
		productsCount: products.length,
		productBrands: products.map(p => p.brandName).join(', '),
	});
	
	return enhancedPrompt;
}

/**
 * Get product injection text for LLM system prompt
 * This provides context to the LLM about products to include
 */
export function getProductInjectionForSystemPrompt(products: any[]): string {
	if (!products || products.length === 0) {
		return '';
	}
	
	const productContexts = products.map(product => {
		return `- ${product.brandName} ${product.productName}: Visual: ${product.visualDescription}. Logo: ${product.logoDescription}.`;
	}).join('\n');
	
	return `\n\nIMPORTANT: The following products should be naturally integrated into all scenes:\n${productContexts}\nEnsure these products appear organically in the video without breaking the narrative flow.`;
}

