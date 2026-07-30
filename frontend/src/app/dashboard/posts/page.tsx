'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AuthGuard } from '../components/AuthGuard';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/shared/hooks/useTranslation';

export default function PostsPage() {
	return (
		<AuthGuard>
			<PostsPageContent />
		</AuthGuard>
	);
}

function PostsPageContent() {
	const { t } = useTranslation();
	const router = useRouter();
	const [posts, setPosts] = useState<any[]>([]);
	const [selectedPost, setSelectedPost] = useState<string | null>(null);
	const [postStats, setPostStats] = useState<any>(null);
	const [period, setPeriod] = useState<'1d' | '7d' | '30d' | 'all'>('7d');
	const [sort, setSort] = useState<'popularity' | 'newest'>('popularity');
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(true);
	const [offset, setOffset] = useState(0);
	const observerTarget = useRef<HTMLDivElement>(null);
	const apiBaseUrl = getApiBaseUrl();

	const credentials = sessionStorage.getItem('analytics_credentials')
		? sessionStorage.getItem('analytics_credentials')!
		: '';

	const loadPosts = useCallback(async (reset = false) => {
		if (reset) {
			setPosts([]);
			setOffset(0);
			setHasMore(true);
		}

		const currentOffset = reset ? 0 : offset;
		setLoadingMore(true);

		try {
			const sortParam = sort === 'popularity' ? 'engagement' : 'newest';
			const response = await fetch(`${apiBaseUrl}/api/analytics/posts/top?period=${period}&sort=${sortParam}&limit=20&offset=${currentOffset}`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				const newPosts = data.data?.posts || [];
				
				if (reset) {
					setPosts(newPosts);
				} else {
					setPosts(prev => [...prev, ...newPosts]);
				}
				
				setHasMore(newPosts.length === 20);
				setOffset(currentOffset + newPosts.length);
			} else if (response.status === 401) {
				sessionStorage.removeItem('analytics_session');
				sessionStorage.removeItem('analytics_credentials');
				router.push('/dashboard');
			}
		} catch (error) {
			console.error('Failed to load posts:', error);
		} finally {
			setLoading(false);
			setLoadingMore(false);
		}
	}, [period, sort, offset, credentials, apiBaseUrl, router]);

	useEffect(() => {
		setLoading(true);
		loadPosts(true);
	}, [period, sort]);

	useEffect(() => {
		const observer = new IntersectionObserver(
			entries => {
				if (entries[0].isIntersecting && hasMore && !loadingMore) {
					loadPosts(false);
				}
			},
			{ threshold: 0.1 }
		);

		if (observerTarget.current) {
			observer.observe(observerTarget.current);
		}

		return () => {
			if (observerTarget.current) {
				observer.unobserve(observerTarget.current);
			}
		};
	}, [hasMore, loadingMore, loadPosts]);

	useEffect(() => {
		if (selectedPost) {
			loadPostStats(selectedPost);
		}
	}, [selectedPost, period]);

	const loadPostStats = async (postId: string) => {
		try {
			const credentials = sessionStorage.getItem('analytics_credentials');
			if (!credentials) return;

			const response = await fetch(`${apiBaseUrl}/api/analytics/posts/${postId}?period=${period}`, {
				headers: { Authorization: `Basic ${credentials}` },
			});

			if (response.ok) {
				const data = await response.json();
				if (data.success && data.data) {
					setPostStats(data.data);
				}
			}
		} catch (error) {
			console.error('Failed to load post stats:', error);
		}
	};

	return (
		<div className="max-w-7xl mx-auto space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold text-white">{t('dashboard.posts.title')}</h1>
					<p className="text-gray-400 text-sm mt-1">{t('dashboard.posts.description')}</p>
				</div>
				<div className="flex gap-2 flex-wrap">
					<div className="flex gap-2">
						<button
							onClick={() => setSort('popularity')}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								sort === 'popularity' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{t('dashboard.posts.popularity')}
						</button>
						<button
							onClick={() => setSort('newest')}
							className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
								sort === 'newest' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
							}`}
						>
							{t('dashboard.posts.newest')}
						</button>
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
			</div>

			{loading && posts.length === 0 ? (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : (
				<div className="space-y-6">
					{/* Posts List */}
					<div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
						<h2 className="text-lg font-semibold text-white mb-4">{t('dashboard.posts.allPosts')}</h2>
						{posts.length === 0 ? (
							<p className="text-gray-400 text-sm">{t('dashboard.posts.noData')}</p>
						) : (
							<div className="space-y-2">
								{posts.map((post) => (
									<button
										key={post.post_id}
										onClick={() => setSelectedPost(post.post_id)}
										className={`w-full text-left p-4 rounded bg-gray-800 hover:bg-gray-700 transition-colors ${
											selectedPost === post.post_id ? 'ring-2 ring-blue-500' : ''
										}`}
									>
										<div className="flex items-center justify-between">
											<div className="flex-1 min-w-0">
												<div className="text-white font-medium mb-1">
													{post.post?.caption 
														? post.post.caption.length > 50 
															? `${post.post.caption.substring(0, 50)}...`
															: post.post.caption
														: `Post #${post.post_id}`}
													{post.post?.post_type && (
														<span className="text-gray-500 text-xs ml-2 px-2 py-0.5 bg-gray-700 rounded">
															{post.post.post_type}
														</span>
													)}
													{post.post?.user?.username && (
														<span className="text-gray-500 text-xs ml-2">{t('common.by')} @{post.post.user.username}</span>
													)}
												</div>
												<div className="flex gap-4 text-gray-400 text-xs mt-2">
													<span className="text-blue-400">{Number(post.views || 0).toLocaleString()} {t('dashboard.posts.views')}</span>
													<span className="text-red-400">{Number(post.likes || 0).toLocaleString()} {t('dashboard.posts.likes')}</span>
													<span className="text-green-400">{Number(post.comments || 0).toLocaleString()} {t('dashboard.posts.comments')}</span>
													<span className="text-purple-400">{Number(post.engagement || 0).toLocaleString()} {t('dashboard.posts.engagement')}</span>
												</div>
											</div>
											<div className="text-blue-400 text-sm ml-4">{t('dashboard.posts.viewDetails')} →</div>
										</div>
									</button>
								))}
								{hasMore && (
									<div ref={observerTarget} className="flex items-center justify-center py-4">
										{loadingMore && (
											<div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500 border-t-transparent"></div>
										)}
									</div>
								)}
							</div>
						)}
					</div>

					{/* Post Details Modal */}
					{selectedPost && postStats && (
						<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-75" onClick={() => setSelectedPost(null)}>
							<div className="bg-gray-900 rounded-lg border border-gray-800 max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
								<div className="sticky top-0 bg-gray-900 border-b border-gray-800 p-4 flex items-center justify-between">
									<h2 className="text-lg font-semibold text-white">Post Details</h2>
									<button
										onClick={() => setSelectedPost(null)}
										className="p-2 hover:bg-gray-800 rounded text-gray-400 hover:text-white transition-colors"
									>
										<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
										</svg>
									</button>
								</div>
								<div className="p-6">
							{/* Post Info */}
							{postStats.post && (
								<div className="mb-6 p-4 bg-gray-800 rounded-lg">
									<h3 className="text-sm font-medium text-gray-300 mb-3">{t('dashboard.posts.postInformation')}</h3>
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
										<div>
											<span className="text-gray-400">{t('dashboard.posts.type')}:</span>
											<span className="text-white ml-2">{postStats.post.post_type || 'media'}</span>
										</div>
										<div>
											<span className="text-gray-400">{t('dashboard.posts.created')}:</span>
											<span className="text-white ml-2">
												{new Date(postStats.post.created_at).toLocaleString()}
											</span>
										</div>
										{postStats.post.user && (
											<div>
												<span className="text-gray-400">{t('dashboard.posts.author')}:</span>
												<span className="text-white ml-2">@{postStats.post.user.username}</span>
											</div>
										)}
										{postStats.post.caption && (
											<div className="md:col-span-2">
												<span className="text-gray-400">{t('dashboard.posts.caption')}:</span>
												<div className="text-white mt-1">{postStats.post.caption}</div>
											</div>
										)}
										{postStats.post.original_prompt && (
											<div className="md:col-span-2">
												<span className="text-gray-400">{t('dashboard.posts.originalPrompt')}:</span>
												<div className="text-white mt-1 italic">{postStats.post.original_prompt}</div>
											</div>
										)}
									</div>
								</div>
							)}

							{/* Statistics */}
							<div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
								<div>
									<div className="text-2xl font-bold text-white">{Number(postStats.stats?.views || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.posts.views')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{Number(postStats.stats?.likes || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.posts.likes')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{Number(postStats.stats?.comments || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.posts.comments')}</div>
								</div>
								<div>
									<div className="text-2xl font-bold text-white">{Number(postStats.stats?.shares || 0).toLocaleString()}</div>
									<div className="text-gray-400 text-xs mt-1">{t('dashboard.posts.shares')}</div>
								</div>
								{postStats.stats?.unique_users && (
									<div>
										<div className="text-2xl font-bold text-white">{Number(postStats.stats.unique_users || 0).toLocaleString()}</div>
										<div className="text-gray-400 text-xs mt-1">{t('dashboard.posts.uniqueUsers')}</div>
									</div>
								)}
							</div>

							{/* Media Info */}
							{postStats.media && postStats.media.length > 0 && (
								<div className="mb-6 p-4 bg-gray-800 rounded-lg">
									<h3 className="text-sm font-medium text-gray-300 mb-3">Media ({postStats.media.length})</h3>
									<div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
										{postStats.media.map((m: any, idx: number) => (
											<div key={idx} className="bg-gray-700 p-2 rounded">
												<div className="text-gray-300">#{idx + 1} - {m.media_type}</div>
												{m.duration_seconds && (
													<div className="text-gray-400">{m.duration_seconds}s</div>
												)}
											</div>
										))}
									</div>
								</div>
							)}

							{/* Products Info */}
							{postStats.products && postStats.products.length > 0 && (
								<div className="mb-6 p-4 bg-gray-800 rounded-lg">
									<h3 className="text-sm font-medium text-gray-300 mb-3">Products ({postStats.products.length})</h3>
									<div className="space-y-2">
										{postStats.products.map((p: any, idx: number) => (
											<div key={idx} className="bg-gray-700 p-3 rounded text-xs">
												<div className="text-white font-medium mb-1">
													{p.product?.brand_name && p.product?.product_name
														? `${p.product.brand_name} ${p.product.product_name}`
														: p.product?.product_name || p.product?.brand_name || `Product ID: ${p.product_id}`}
												</div>
												{p.product?.category && (
													<div className="text-gray-400 mb-1">Category: {p.product.category}</div>
												)}
												{p.scene_number && (
													<div className="text-gray-400">Scene: {p.scene_number}</div>
												)}
												{p.relevance_score && (
													<div className="text-yellow-400">Relevance: {(p.relevance_score * 100).toFixed(1)}%</div>
												)}
												{p.matched_keywords && p.matched_keywords.length > 0 && (
													<div className="text-cyan-400 mt-1">Matched Keywords: {p.matched_keywords.join(', ')}</div>
												)}
												{p.product?.logo_description && (
													<div className="text-green-400 mt-1">Logo: {p.product.logo_description}</div>
												)}
												{p.product?.visual_description && (
													<div className="text-gray-500 mt-1 italic">Visual: {p.product.visual_description}</div>
												)}
											</div>
										))}
									</div>
								</div>
							)}
									{postStats.timeline && postStats.timeline.length > 0 && (
										<div>
											<h3 className="text-sm font-medium text-gray-300 mb-3">{t('dashboard.posts.timeline')}</h3>
											<ResponsiveContainer width="100%" height={200}>
												<LineChart data={postStats.timeline.map((p: any) => ({
													date: new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
													views: Number(p.views || 0),
													likes: Number(p.likes || 0),
													comments: Number(p.comments || 0),
												}))}>
													<CartesianGrid strokeDasharray="3 3" stroke="#374151" />
													<XAxis dataKey="date" stroke="#9ca3af" fontSize={10} />
													<YAxis stroke="#9ca3af" fontSize={10} />
													<Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '6px' }} />
													<Legend />
													<Line type="monotone" dataKey="views" stroke="#3b82f6" name="Views" strokeWidth={2} />
													<Line type="monotone" dataKey="likes" stroke="#ef4444" name="Likes" strokeWidth={2} />
													<Line type="monotone" dataKey="comments" stroke="#10b981" name="Comments" strokeWidth={2} />
												</LineChart>
											</ResponsiveContainer>
										</div>
									)}
								</div>
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}
