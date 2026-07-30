'use client';

import { useState, useEffect } from 'react';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { CubeIcon } from '@heroicons/react/24/outline';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function ProductsPage() {
	return (
		<AuthGuard>
			<ProductsPageContent />
		</AuthGuard>
	);
}

function ProductsPageContent() {
	const { t } = useTranslation();
	const [products, setProducts] = useState<any[]>([]);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [loading, setLoading] = useState(true);
	const apiBaseUrl = getApiBaseUrl();

	useEffect(() => {
		loadData();
	}, [period]);

	const loadData = async () => {
		setLoading(true);
		try {
			const credentials = sessionStorage.getItem('analytics_credentials');
			if (!credentials) {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				window.location.href = '/dashboard';
				return;
			}

			const response = await fetch(`${apiBaseUrl}/api/analytics/products?period=${period}`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				if (data.success && data.data) {
					setProducts(data.data.products || []);
				}
			} else if (response.status === 401) {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				window.location.href = '/dashboard';
			}
		} catch (error) {
			console.error('Failed to load products stats:', error);
		} finally {
			setLoading(false);
		}
	};

	const chartData = products.slice(0, 20).map((product) => ({
		name: product.brand_name && product.product_name 
			? `${product.brand_name} ${product.product_name}`.substring(0, 30)
			: product.product_name || product.brand_name || product.product_id?.substring(0, 15) || 'Unknown',
		clicks: Number(product.clicks || 0),
		appearances: Number(product.appearances || 0),
		users: Number(product.unique_users || 0),
	}));

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.products.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.products.description')}</p>
				</div>
				<div className="flex gap-2">
					{(['1d', '7d', '30d', 'all'] as const).map((p) => (
						<button
							key={p}
							onClick={() => setPeriod(p)}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								period === p ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{p === '1d' ? t('dashboard.today') : p === '7d' ? '7d' : p === '30d' ? '30d' : t('dashboard.all')}
						</button>
					))}
				</div>
			</div>

			{loading ? (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : (
				<div className="space-y-6">
					{/* Summary */}
					<div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="flex items-center gap-3 mb-3">
								<div className="p-2 bg-blue-600/20 rounded">
									<CubeIcon className="w-5 h-5 text-blue-400" />
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{products.length}</div>
									<div className="text-gray-400 text-xs">{t('dashboard.products.products')}</div>
								</div>
							</div>
						</div>
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="text-2xl font-bold text-white">
								{products.reduce((sum, p) => sum + Number(p.clicks || 0), 0).toLocaleString()}
							</div>
							<div className="text-gray-400 text-xs mt-1">{t('dashboard.products.totalClicks')}</div>
						</div>
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<div className="text-2xl font-bold text-white">
								{products.reduce((sum, p) => sum + Number(p.unique_users || 0), 0).toLocaleString()}
							</div>
							<div className="text-gray-400 text-xs mt-1">{t('dashboard.products.totalUsers')}</div>
						</div>
					</div>

					{/* Chart */}
					{chartData.length > 0 && (
						<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
							<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.products.topProducts')}</h2>
							<ResponsiveContainer width="100%" height={300}>
								<BarChart data={chartData}>
									<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
									<XAxis dataKey="name" stroke="#9ca3af" fontSize={10} angle={-45} textAnchor="end" height={80} />
									<YAxis stroke="#9ca3af" fontSize={12} />
									<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
									<Legend />
									<Bar dataKey="clicks" fill="#3b82f6" name="Clicks" />
									<Bar dataKey="appearances" fill="#10b981" name="Appearances" />
									<Bar dataKey="users" fill="#8b5cf6" name="Users" />
								</BarChart>
							</ResponsiveContainer>
						</div>
					)}

					{/* Products List */}
					<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
						<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.products.allProducts')}</h2>
						{products.length === 0 ? (
							<p className="text-gray-400 text-sm">{t('dashboard.products.noData')}</p>
						) : (
							<div className="space-y-4">
								{products.map((product, idx) => (
									<div key={idx} className="bg-gray-800 rounded-lg p-4">
										<div className="flex items-center justify-between mb-3">
											<div className="flex items-center gap-3 min-w-0 flex-1">
												<span className="text-gray-500 w-6 flex-shrink-0">#{idx + 1}</span>
												<div className="min-w-0 flex-1">
													<div className="text-white font-medium truncate">
														{product.brand_name && product.product_name 
															? `${product.brand_name} ${product.product_name}`
															: product.product_name || product.brand_name || product.product_id || 'Unknown'}
													</div>
													{product.category && (
														<div className="text-gray-400 text-xs mt-1">{product.category}</div>
													)}
													{product.product_description && (
														<div className="text-gray-500 text-xs mt-1 line-clamp-2">{product.product_description}</div>
													)}
												</div>
											</div>
											<div className="flex items-center gap-4 text-gray-400 text-sm flex-shrink-0 ml-4">
												<span>{Number(product.clicks || 0).toLocaleString()} {t('dashboard.products.clicks')}</span>
												<span>{Number(product.appearances || 0).toLocaleString()} {t('dashboard.products.appearances')}</span>
												<span>{Number(product.unique_users || 0).toLocaleString()} {t('dashboard.products.users')}</span>
												<span>{Number(product.posts_count || 0).toLocaleString()} {t('dashboard.products.posts')}</span>
											</div>
										</div>
										{/* Посты, в которых используется продукт */}
										<div className="mt-3 pt-3 border-t border-gray-700">
											<div className="text-xs font-medium text-gray-300 mb-2">
												📝 Used in posts: {product.posts_count || 0}
											</div>
											{product.posts && product.posts.length > 0 ? (
												<div className="space-y-2">
													{product.posts.slice(0, 10).map((post: any, postIdx: number) => (
														<a
															key={postIdx}
															href={`/dashboard/posts?postId=${post.post_id}`}
															onClick={(e) => {
																e.preventDefault();
																window.location.href = `/dashboard/posts?postId=${post.post_id}`;
															}}
															className="block bg-gray-700 hover:bg-gray-600 px-3 py-2 rounded cursor-pointer transition-colors"
														>
															<div className="flex items-center justify-between">
																<div className="flex-1 min-w-0">
																	<div className="flex items-center gap-2">
																		<span className="text-blue-400 hover:text-blue-300 font-medium">
																			Post #{post.post_id}
																		</span>
																		{post.post_type && (
																			<span className="text-xs text-gray-500 bg-gray-800 px-1.5 py-0.5 rounded">
																				{post.post_type}
																			</span>
																		)}
																		{post.scene_number && (
																			<span className="text-xs text-gray-400">
																				{t('dashboard.products.scene')} {post.scene_number}
																			</span>
																		)}
																		{post.relevance_score && (
																			<span className="text-xs text-green-400">
																				{(Number(post.relevance_score) * 100).toFixed(0)}% {t('dashboard.products.match')}
																			</span>
																		)}
																	</div>
																	{post.caption && (
																		<div className="text-xs text-gray-400 mt-1 truncate">
																			{post.caption}
																		</div>
																	)}
																</div>
															</div>
														</a>
													))}
													{product.posts.length > 10 && (
														<div className="text-xs text-gray-500 px-3 py-2 text-center">
															+{product.posts.length - 10} more posts
														</div>
													)}
												</div>
											) : (
												<div className="text-xs text-gray-500 italic">
													No posts found for this product
												</div>
											)}
										</div>
									</div>
								))}
							</div>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

