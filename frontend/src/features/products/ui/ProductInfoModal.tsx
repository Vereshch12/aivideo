'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { productService, Product } from '@/entities/product';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { Button } from '@/shared/ui/button/button';
import toast from 'react-hot-toast';
import { XMarkIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { apiClient } from '@/shared/api';
import { Post } from '@/entities/post';
import { PostGrid } from '@/features/posts';
import { EditProductModal } from './EditProductModal';

interface PostWithProduct {
	postId: number;
	sceneNumber?: number;
	isActive: boolean;
	relevanceScore?: number;
	matchedKeywords?: string[];
	createdAt: string;
	post: Post | null;
}

interface ProductInfoModalProps {
	isOpen: boolean;
	product: Product | null;
	onClose: () => void;
	onProductUpdated?: () => void;
}

export function ProductInfoModal({ isOpen, product, onClose, onProductUpdated }: ProductInfoModalProps) {
	const router = useRouter();
	const [posts, setPosts] = useState<PostWithProduct[]>([]);
	const [loading, setLoading] = useState(false);
	const [postsLoading, setPostsLoading] = useState(false);
	const [showEditModal, setShowEditModal] = useState(false);

	useEffect(() => {
		if (isOpen && product) {
			// Check if product has id
			const productId = product.id || (product as any)._id;
			if (!productId) {
				console.error('Product ID is missing in ProductInfoModal:', product);
				return;
			}
			loadPosts();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isOpen, product?.id || (product as any)?._id]);

	const loadPosts = async () => {
		if (!product) return;
		
		// Check if product has id (could be _id from MongoDB)
		const productId = product.id || (product as any)._id;
		if (!productId) {
			console.error('Product ID is missing:', product);
			console.error('Product keys:', Object.keys(product));
			toast.error('Product ID is missing');
			return;
		}
		
		// Convert to string if it's an object
		const productIdStr = typeof productId === 'string' ? productId : String(productId);
		
		setPostsLoading(true);
		try {
			const response = await apiClient.get<{ success: boolean; data: { posts: PostWithProduct[] } }>(
				`/api/products/${productIdStr}/posts`
			);
			if (response.success && response.data?.posts) {
				const postsWithData = response.data.posts.filter(p => p.post !== null && p.post !== undefined);
				console.log('Loaded posts:', postsWithData.length, 'out of', response.data.posts.length, postsWithData);
				setPosts(postsWithData);
			} else {
				console.log('No posts in response:', response);
				setPosts([]);
			}
		} catch (error: any) {
			console.error('Error loading posts:', error);
			console.error('Product ID used:', productIdStr);
			toast.error(error?.response?.data?.error || 'Failed to load posts');
			setPosts([]);
		} finally {
			setPostsLoading(false);
		}
	};


	const handlePostClick = (post: Post) => {
		if (!post.id) {
			toast.error('Cannot open post: post ID missing');
			return;
		}
		// Open post in feed (same as everywhere else)
		router.push(`/feed/${post.id}`);
	};

	const handleDeleteProduct = async () => {
		if (!product) return;
		if (!confirm('Are you sure you want to delete this product? This will also remove it from all posts.')) return;
		
		const productId = product.id || (product as any)._id;
		const productIdStr = productId ? (typeof productId === 'string' ? productId : String(productId)) : null;
		if (!productIdStr) {
			toast.error('Product ID is missing');
			return;
		}
		
		try {
			await productService.deleteProduct(productIdStr);
			toast.success('Product deleted successfully');
			onProductUpdated?.();
			onClose();
		} catch (error: any) {
			toast.error(error.message || 'Failed to delete product');
		}
	};

	if (!isOpen || !product) return null;

	return (
		<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
			<div className="bg-[var(--card-bg)] rounded-2xl p-6 max-w-4xl w-full border border-[var(--border-color)] max-h-[90vh] overflow-y-auto">
				<div className="flex items-center justify-between mb-6">
					<h2 className="text-2xl font-bold text-[var(--foreground)]">Product Details</h2>
					<button
						onClick={onClose}
						className="p-2 rounded-full hover:bg-[var(--background)] transition-colors"
						aria-label="Close"
					>
						<XMarkIcon className="w-6 h-6 text-[var(--foreground)]" />
					</button>
				</div>

				{/* Product Information */}
				<div className="mb-6 space-y-4">
					<div className="flex items-center justify-between">
						<div className="flex-1">
							<h3 className="text-xl font-semibold text-[var(--foreground)] mb-1">
								{product.brandName} {product.productName}
							</h3>
							{product.category && (
								<span className="inline-block px-2 py-0.5 text-xs bg-blue-500/20 text-blue-600 rounded capitalize">
									{product.category}
								</span>
							)}
						</div>
						<div className="flex gap-2">
							<Button 
								variant="outline" 
								size="sm" 
								onClick={async () => {
									if (!product) return;
									const productId = product.id || (product as any)._id;
									const productIdStr = productId ? (typeof productId === 'string' ? productId : String(productId)) : null;
									if (!productIdStr) {
										toast.error('Product ID is missing');
										return;
									}
									setLoading(true);
									try {
										await productService.updateProduct(productIdStr, {
											isActive: !product.isActive,
										});
										toast.success(`Product ${!product.isActive ? 'enabled' : 'disabled'}`);
										onProductUpdated?.();
									} catch (error: any) {
										toast.error(error.message || 'Failed to update product');
									} finally {
										setLoading(false);
									}
								}}
								className={product.isActive ? 'text-yellow-600' : 'text-green-600'}
							>
								{product.isActive ? 'Disable' : 'Enable'}
							</Button>
							<Button variant="outline" size="sm" onClick={() => setShowEditModal(true)}>
								<PencilIcon className="w-4 h-4 mr-1" />
								Edit
							</Button>
							<Button variant="outline" size="sm" onClick={handleDeleteProduct} className="text-red-500">
								<TrashIcon className="w-4 h-4 mr-1" />
								Delete
							</Button>
						</div>
					</div>
					
					{(product.brandLogoUrl || product.productImageUrl) && (
						<div className="flex gap-4 mb-4">
							{product.brandLogoUrl && (
								<div>
									<p className="text-xs text-white/60 mb-1">Brand logo</p>
									<img
										src={product.brandLogoUrl.startsWith('http') ? product.brandLogoUrl : `${getApiBaseUrl()}${product.brandLogoUrl}`}
										alt="Brand logo"
										className="w-16 h-16 object-cover rounded-xl border border-white/20"
									/>
								</div>
							)}
							{product.productImageUrl && (
								<div>
									<p className="text-xs text-white/60 mb-1">Product photo</p>
									<img
										src={product.productImageUrl.startsWith('http') ? product.productImageUrl : `${getApiBaseUrl()}${product.productImageUrl}`}
										alt="Product"
										className="w-16 h-16 object-cover rounded-xl border border-white/20"
									/>
								</div>
							)}
						</div>
					)}
					{product.languages && product.languages.length > 0 && (
						<div className="mb-4">
							<p className="text-xs text-white/60 mb-1">Languages (ad in video)</p>
							<p className="text-sm text-white">{product.languages.join(', ')}</p>
						</div>
					)}
					{product.keywords && product.keywords.length > 0 && (
						<div>
							<strong className="text-[var(--foreground)] text-sm mb-2 block">Keywords:</strong>
							<div className="flex flex-wrap gap-2">
								{product.keywords.map((keyword, idx) => (
									<span key={idx} className="px-3 py-1.5 text-sm bg-primary-500/20 text-primary-600 rounded-lg font-medium">
										{keyword}
									</span>
								))}
							</div>
						</div>
					)}
				</div>

				{/* Edit Product Modal */}
				{product && (
					<EditProductModal
						isOpen={showEditModal}
						product={product}
						onClose={() => setShowEditModal(false)}
						onSuccess={() => {
							setShowEditModal(false);
							onProductUpdated?.();
						}}
					/>
				)}

				{/* Posts with this Product */}
				<div className="border-t border-[var(--border-color)] pt-6">
					<h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">Posts with this Product</h3>
					{postsLoading ? (
						<div className="text-center py-8">
							<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
						</div>
					) : posts.length === 0 ? (
						<div className="text-center py-8 text-[var(--text-secondary)]">
							<p>No posts found with this product</p>
						</div>
					) : (
						<PostGrid
							posts={posts.filter(p => p.post !== null && p.post !== undefined).map(p => p.post!).filter(Boolean)}
							onPostClick={handlePostClick}
						/>
					)}
				</div>
			</div>
		</div>
	);
}

