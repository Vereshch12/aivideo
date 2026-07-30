'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { TrashIcon, ArrowLeftIcon } from '@heroicons/react/24/outline';
import { formatDistanceToNow } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Avatar } from '@/shared/ui/avatar';

interface Comment {
	id: string;
	postId: string;
	userId: string;
	text: string;
	createdAt: string;
	updatedAt: string;
	user?: {
		id: string;
		username: string;
		avatarUrl?: string;
	};
}

export default function AdminPostCommentsPage() {
	const router = useRouter();
	const params = useParams();
	const { t } = useTranslation();
	const postId = params.postId as string;
	const [comments, setComments] = useState<Comment[]>([]);
	const [loading, setLoading] = useState(true);
	const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
	const apiBaseUrl = getApiBaseUrl();

	useEffect(() => {
		const loadComments = async () => {
			if (!postId) return;

			setLoading(true);
			try {
				const response = await fetch(`${apiBaseUrl}/api/admin/posts/${postId}/comments`, {
					credentials: 'include',
				});

				if (response.ok) {
					const data = await response.json();
					setComments(data.data?.comments || []);
				} else if (response.status === 401) {
					router.push('/admin/login');
				} else {
					console.error('Failed to load comments');
				}
			} catch (error) {
				console.error('Failed to load comments:', error);
			} finally {
				setLoading(false);
			}
		};

		loadComments();
	}, [postId, apiBaseUrl, router]);

	const handleDeleteComment = async (commentId: string) => {
		if (!confirm(t('admin.comments.deleteCommentConfirm'))) {
			return;
		}

		setDeletingCommentId(commentId);
		try {
			const response = await fetch(`${apiBaseUrl}/api/admin/comments/${commentId}`, {
				method: 'DELETE',
				credentials: 'include',
			});

			if (response.ok) {
				setComments(comments.filter(c => c.id !== commentId));
			} else {
				const errorData = await response.json();
				alert(t('admin.comments.deleteCommentError', { error: errorData.error || t('admin.comments.deleteError') }));
			}
		} catch (error) {
			console.error('Failed to delete comment:', error);
			alert(t('admin.comments.deleteError'));
		} finally {
			setDeletingCommentId(null);
		}
	};

	return (
		<div className="max-w-4xl mx-auto space-y-3 sm:space-y-4 md:space-y-6">
			<div className="flex items-center gap-2 sm:gap-4">
				<button
					onClick={() => router.push('/admin')}
					className="text-gray-400 hover:text-white transition-colors p-1"
					title={t('admin.comments.backToModeration')}
				>
					<ArrowLeftIcon className="w-5 h-5 sm:w-6 sm:h-6" />
				</button>
				<div>
					<h1 className="text-xl sm:text-2xl font-semibold text-white">{t('admin.comments.title', { postId })}</h1>
					<p className="text-gray-400 text-xs sm:text-sm mt-1">{t('admin.comments.description')}</p>
				</div>
			</div>

			{loading ? (
				<div className="flex items-center justify-center py-8 sm:py-12">
					<div className="animate-spin rounded-full h-6 w-6 sm:h-8 sm:w-8 border-2 border-blue-500 border-t-transparent"></div>
				</div>
			) : comments.length === 0 ? (
				<div className="bg-gray-900 rounded-lg border border-gray-800 p-6 sm:p-8 text-center">
					<p className="text-gray-400 text-sm sm:text-base">{t('admin.comments.noComments')}</p>
				</div>
			) : (
				<div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
					<div className="divide-y divide-gray-800">
						{comments.map((comment) => (
							<div key={comment.id} className="p-3 sm:p-4 hover:bg-gray-800/50 transition-colors">
								<div className="flex gap-2 sm:gap-3">
									<Avatar
										avatarUrl={comment.user?.avatarUrl}
										username={comment.user?.username || 'Anonymous'}
										size="sm"
									/>
									<div className="flex-1 min-w-0">
										<div className="flex flex-wrap items-center gap-1 sm:gap-2 mb-1">
											<span className="font-semibold text-white text-xs sm:text-sm">
												{comment.user?.username || 'Anonymous'}
											</span>
											<span className="text-gray-400 text-xs">
												{formatDistanceToNow(new Date(comment.createdAt), {
													addSuffix: true,
													locale: ru,
												})}
											</span>
										</div>
										<p className="text-gray-300 text-xs sm:text-sm break-words mb-2">{comment.text}</p>
										<button
											onClick={() => handleDeleteComment(comment.id)}
											disabled={deletingCommentId === comment.id}
											className="text-red-400 hover:text-red-300 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
										>
											<TrashIcon className="w-4 h-4" />
											{deletingCommentId === comment.id ? t('common.loading') : t('common.delete')}
										</button>
									</div>
								</div>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}

