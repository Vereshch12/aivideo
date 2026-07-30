import { apiClient } from '@/shared/api';
import { ApiResponse } from '@/shared/types';

export interface Product {
	id: string;
	advertiserId: string;
	brandName: string;
	productName: string;
	logoDescription: string;
	visualDescription: string;
	keywords?: string[];
	category?: string;
	languages?: string[];
	brandLogoUrl?: string;
	productImageUrl?: string;
	isActive: boolean;
	priority?: number;
	lastUsedAt?: string;
	usageCount?: number;
	createdAt?: string;
	updatedAt?: string;
}

export interface CreateProductRequest {
	brandName: string;
	productName: string;
	logoDescription: string;
	visualDescription: string;
	keywords?: string[];
	category: string;
	languages: string[];
	brandLogoUrl?: string;
	productImageUrl?: string;
	isActive?: boolean;
	priority?: number;
}

export interface UpdateProductRequest extends Partial<CreateProductRequest> {}

class ProductService {
	/**
	 * Get all active products
	 */
	async getActiveProducts(): Promise<Product[]> {
		const response = await apiClient.get<ApiResponse<{ products: Product[] }>>(
			'/api/products?activeOnly=true'
		);
		return response.data?.products || [];
	}

	/**
	 * Get all products for current user
	 */
	async getMyProducts(): Promise<Product[]> {
		const response = await apiClient.get<ApiResponse<{ products: Product[] }>>(
			'/api/products/my'
		);
		return response.data?.products || [];
	}

	/**
	 * Get a specific product by ID
	 */
	async getProduct(id: string): Promise<Product> {
		const response = await apiClient.get<ApiResponse<{ product: Product }>>(
			`/api/products/${id}`
		);
		if (!response.data?.product) {
			throw new Error('Product not found');
		}
		return response.data.product;
	}

	/**
	 * Create a new product
	 */
	async createProduct(data: CreateProductRequest): Promise<Product> {
		const response = await apiClient.post<ApiResponse<{ product: Product }>>(
			'/api/products',
			data
		);
		if (!response.data?.product) {
			throw new Error('Failed to create product');
		}
		return response.data.product;
	}

	/**
	 * Update a product
	 */
	async updateProduct(id: string, data: UpdateProductRequest): Promise<Product> {
		const response = await apiClient.put<ApiResponse<{ product: Product }>>(
			`/api/products/${id}`,
			data
		);
		if (!response.data?.product) {
			throw new Error('Failed to update product');
		}
		return response.data.product;
	}

	/**
	 * Delete a product
	 */
	async deleteProduct(id: string): Promise<void> {
		await apiClient.delete<ApiResponse<{ message: string }>>(`/api/products/${id}`);
	}

	/**
	 * Upload product image (logo or product photo)
	 */
	async uploadProductImage(file: File): Promise<string> {
		const formData = new FormData();
		formData.append('file', file);
		const response = await apiClient.post<ApiResponse<{ url: string }>>(
			'/api/products/upload',
			formData,
			{ headers: { 'Content-Type': 'multipart/form-data' } }
		);
		if (!response.data?.url) throw new Error('Upload failed');
		return response.data.url;
	}
}

export const productService = new ProductService();

