'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { TrashIcon, EyeIcon, ChatBubbleLeftIcon } from '@heroicons/react/24/outline';

interface Post {
	id: number;
	caption: string | null;
	description: string | null;
	postType: 'media' | 'prompt' | 'scenario';
	createdByUserId: string;
	createdAt: string;
}

export default function AdminModerationPage() {
	const router = useRouter();
	const { t } = useTranslation();
	const [posts, setPosts] = useState<Post[]>([]);
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(true);
	const [offset, setOffset] = useState(0);
	const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [searchQuery, setSearchQuery] = useState('');
	const apiBaseUrl = getApiBaseUrl();
	const observerTarget = useRef<HTMLDivElement>(null);

	const loadPosts = useCallback(async (reset = false) => {
		if (reset) {
			setPosts([]);
			setOffset(0);
			setHasMore(true);
		}

		const currentOffset = reset ? 0 : offset;
		setLoadingMore(true);

		try {
			const response = await fetch(
				`${apiBaseUrl}/api/admin/posts?limit=20&offset=${currentOffset}`,
				{
					credentials: 'include',
				}
			);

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
				router.push('/admin/login');
			}
		} catch (error) {
			console.error('Failed to load posts:', error);
		} finally {
			setLoading(false);
			setLoadingMore(false);
		}
	}, [offset, apiBaseUrl, router]);

	useEffect(() => {
		setLoading(true);
		loadPosts(true);
	}, []);

	// Infinite scroll
	useEffect(() => {
		const observer = new IntersectionObserver(
			entries => {
				if (entries[0].isIntersecting && hasMore && !loadingMore) {
					loadPosts(false);
				}
			},
			{ threshold: 0.1, rootMargin: '100px' } // Добавляем отступ для более раннего срабатывания
		);

		const currentTarget = observerTarget.current;
		if (currentTarget) {
			observer.observe(currentTarget);
		}

		return () => {
			if (currentTarget) {
				observer.unobserve(currentTarget);
			}
		};
	}, [hasMore, loadingMore, loadPosts]);

	const handleDelete = async (postId: number) => {
		setDeleting(true);
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/posts/${postId}`, {
				method: 'DELETE',
				credentials: 'include',
			});

			if (response.ok) {
				setPosts(posts.filter(p => p.id !== postId));
				setDeleteConfirm(null);
			} else {
				alert(t('admin.moderation.deletePostError'));
			}
		} catch (error) {
			alert(t('admin.moderation.deletePostError'));
		} finally {
			setDeleting(false);
		}
	};

	const filteredPosts = posts.filter(post => {
		if (!searchQuery) return true;
		const query = searchQuery.toLowerCase();
		return (
			post.caption?.toLowerCase().includes(query) ||
			post.description?.toLowerCase().includes(query) ||
			post.id.toString().includes(query)
		);
	});

	return (
		<div className="max-w-7xl mx-auto space-y-3 sm:space-y-4 md:space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
				<div>
					<h1 className="text-xl sm:text-2xl font-semibold text-white">{t('admin.moderation.title')}</h1>
					<p className="text-gray-400 text-xs sm:text-sm mt-1">{t('admin.moderation.description')}</p>
				</div>
			</div>

			<div className="bg-gray-900 rounded-lg border border-gray-800 p-2 sm:p-3 md:p-4">
				<input
					type="text"
					placeholder={t('admin.moderation.searchPlaceholder')}
					value={searchQuery}
					onChange={(e) => setSearchQuery(e.target.value)}
					className="w-full px-3 sm:px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
				/>
			</div>

			{loading && posts.length === 0 ? (
				<div className="flex items-center justify-center py-12">
					<div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : (
				<div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
					{/* Mobile Cards View */}
					<div className="md:hidden divide-y divide-gray-800">
						{filteredPosts.map((post) => (
							<div key={post.id} className="p-3 hover:bg-gray-800/50">
								<div className="flex items-start justify-between gap-2 mb-2">
									<div className="flex-1 min-w-0">
										<div className="flex items-center gap-2 mb-1">
											<span className="text-xs text-gray-400">#{post.id}</span>
											<span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-300">
												{post.postType}
											</span>
										</div>
										<p className="text-sm text-gray-300 line-clamp-2 break-words">
											{post.caption || post.description || '-'}
										</p>
										<p className="text-xs text-gray-400 mt-1">
											{new Date(post.createdAt).toLocaleDateString()}
										</p>
									</div>
									<div className="flex items-center gap-2 flex-shrink-0">
										<button
											onClick={() => router.push(`/admin/posts/${post.id}`)}
											className="text-blue-400 hover:text-blue-300 transition-colors p-2"
											title={t('admin.moderation.comments')}
										>
											<ChatBubbleLeftIcon className="w-5 h-5" />
										</button>
										<button
											onClick={() => setDeleteConfirm(post.id)}
											className="text-red-400 hover:text-red-300 transition-colors p-2"
											title={t('admin.moderation.deletePost')}
										>
											<TrashIcon className="w-5 h-5" />
										</button>
									</div>
								</div>
							</div>
						))}
					</div>

					{/* Desktop Table View */}
					<div className="hidden md:block overflow-x-auto">
						<table className="w-full">
							<thead className="bg-gray-800 border-b border-gray-700">
								<tr>
									<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.id')}</th>
									<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.type')}</th>
									<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.description')}</th>
									<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.date')}</th>
									<th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">{t('admin.moderation.actions')}</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-gray-800">
								{filteredPosts.map((post) => (
									<tr key={post.id} className="hover:bg-gray-800/50">
										<td className="px-4 py-3 text-sm text-gray-300">{post.id}</td>
										<td className="px-4 py-3 text-sm text-gray-300">
											<span className="px-2 py-1 bg-gray-800 rounded text-xs">
												{post.postType}
											</span>
										</td>
										<td className="px-4 py-3 text-sm text-gray-300 max-w-md truncate">
											{post.caption || post.description || '-'}
										</td>
										<td className="px-4 py-3 text-sm text-gray-400">
											{new Date(post.createdAt).toLocaleDateString()}
										</td>
										<td className="px-4 py-3 text-sm">
											<div className="flex items-center gap-2">
												<button
													onClick={() => router.push(`/admin/posts/${post.id}`)}
													className="text-blue-400 hover:text-blue-300 transition-colors"
													title={t('admin.moderation.comments')}
												>
													<ChatBubbleLeftIcon className="w-5 h-5" />
												</button>
												<button
													onClick={() => setDeleteConfirm(post.id)}
													className="text-red-400 hover:text-red-300 transition-colors"
													title={t('admin.moderation.deletePost')}
												>
													<TrashIcon className="w-5 h-5" />
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>

					{filteredPosts.length === 0 && !loading && (
						<div className="text-center py-8 sm:py-12 text-gray-400 text-sm sm:text-base">
							{t('admin.moderation.noPosts')}
						</div>
					)}

					{loadingMore && (
						<div className="flex items-center justify-center py-6">
							<div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500 border-t-transparent"></div>
						</div>
					)}

					<div ref={observerTarget} className="h-20" />
				</div>
			)}

			{/* Delete Confirmation Dialog */}
			{deleteConfirm && (
				<div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
					<div className="bg-gray-900 rounded-lg border border-gray-800 p-4 sm:p-6 max-w-md w-full">
						<h2 className="text-lg sm:text-xl font-semibold text-white mb-3 sm:mb-4">{t('admin.moderation.deletePost')}</h2>
						<p className="text-sm sm:text-base text-gray-300 mb-4 sm:mb-6">
							{t('admin.moderation.deletePostConfirm', { id: deleteConfirm })}
						</p>
						<div className="flex gap-2 sm:gap-3 justify-end">
							<button
								onClick={() => setDeleteConfirm(null)}
								disabled={deleting}
								className="px-3 sm:px-4 py-2 bg-gray-800 text-gray-300 rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{t('common.cancel')}
							</button>
							<button
								onClick={() => handleDelete(deleteConfirm)}
								disabled={deleting}
								className="px-3 sm:px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 text-sm sm:text-base"
							>
								{deleting ? t('common.loading') : t('common.delete')}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

