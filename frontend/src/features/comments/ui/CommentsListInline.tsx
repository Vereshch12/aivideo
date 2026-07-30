'use client';

import React, { useState, useEffect } from 'react';
import { Comment, commentsService } from '@/entities/comment';
import { formatDistanceToNow } from 'date-fns';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import toast from 'react-hot-toast';
import { Avatar } from '@/shared/ui/avatar';
import { useAnalytics } from '@/shared/analytics';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface CommentsListInlineProps {
	postId: string | number;
	onCommentAdded?: () => void;
}

const COMMENTS_PER_PAGE = 5;

export function CommentsListInline({ postId, onCommentAdded }: CommentsListInlineProps) {
	const { t } = useTranslation();
	const [comments, setComments] = useState<Comment[]>([]);
	const [displayedCount, setDisplayedCount] = useState(COMMENTS_PER_PAGE);
	const [isLoading, setIsLoading] = useState(false);
	const [newComment, setNewComment] = useState('');
	const [isSubmitting, setIsSubmitting] = useState(false);
	const { user } = useAuthStore();
	const { trackCustom } = useAnalytics();

	useEffect(() => {
		const loadComments = async () => {
			setIsLoading(true);
			try {
				const loadedComments = await commentsService.getComments(postId);
				setComments(loadedComments);
			} catch (error) {
				console.error('Error loading comments:', error);
				toast.error(t('comments.failedToLoad'));
			} finally {
				setIsLoading(false);
			}
		};

		if (postId) {
			loadComments();
		}
	}, [postId]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!newComment.trim() || isSubmitting) return;

		setIsSubmitting(true);
		try {
			const comment = await commentsService.addComment(postId, newComment.trim());
			setComments([comment, ...comments]);
			setNewComment('');
			
			// Трекинг создания комментария
			trackCustom('comment_create', 'engagement', {
				post_id: postId.toString(),
				comment_id: comment.id,
				comment_length: newComment.trim().length,
			});
			
			toast.success(t('comments.commentAdded'));
			onCommentAdded?.();
			// Сбрасываем счетчик показанных комментариев чтобы показать новый
			setDisplayedCount(COMMENTS_PER_PAGE);
		} catch (error: any) {
			console.error('Error adding comment:', error);
			toast.error(error.response?.data?.error || t('comments.failedToAdd'));
		} finally {
			setIsSubmitting(false);
		}
	};

	const handleDelete = async (commentId: string) => {
		if (!confirm(t('comments.deleteConfirm'))) return;

		try {
			await commentsService.deleteComment(commentId);
			setComments(comments.filter((c) => c.id !== commentId));
			toast.success(t('comments.commentDeleted'));
		} catch (error: any) {
			console.error('Error deleting comment:', error);
			toast.error(error.response?.data?.error || t('comments.failedToDelete'));
		}
	};

	const displayedComments = comments.slice(0, displayedCount);
	const hasMore = comments.length > displayedCount;

	return (
		<div className="space-y-4">
			{/* Comments List */}
			{isLoading ? (
				<div className="flex items-center justify-center py-4">
					<div className="animate-spin rounded-full h-6 w-6 border-b-2 border-[var(--foreground)]"></div>
				</div>
			) : displayedComments.length > 0 ? (
				<div className="space-y-3">
					{displayedComments.map((comment) => (
						<div key={comment.id} className="flex gap-3 min-w-0">
							<Avatar
								avatarUrl={comment.user?.avatarUrl}
								username={comment.user?.username || 'Anonymous'}
								size="sm"
							/>
							<div className="flex-1 min-w-0">
								<div className="flex items-center gap-2 mb-1">
									<span className="font-semibold text-[var(--foreground)] text-sm">
										{comment.user?.username || 'Anonymous'}
									</span>
									<span className="text-[var(--text-secondary)] text-xs">
										{formatDistanceToNow(new Date(comment.createdAt), {
											addSuffix: true,
										})}
									</span>
								</div>
								<p className="text-[var(--foreground)] text-sm break-words">{comment.text}</p>
								{user?.id === comment.userId && (
									<button
										onClick={() => handleDelete(comment.id)}
										className="text-red-500 text-xs mt-1 hover:text-red-700"
									>
										{t('common.delete')}
									</button>
								)}
							</div>
						</div>
					))}
					
					{/* Show More Button */}
					{hasMore && (
						<button
							onClick={() => setDisplayedCount(prev => Math.min(prev + COMMENTS_PER_PAGE, comments.length))}
							className="text-[var(--primary-500)] text-sm hover:underline w-full text-center py-2"
						>
							{t('comments.showMore')} ({comments.length - displayedCount} {t('comments.remaining')})
						</button>
					)}
				</div>
			) : (
				<div className="text-center py-4 text-[var(--text-secondary)] text-sm">
					<p>{t('comments.noCommentsYet')}</p>
				</div>
			)}

			{/* Comment Form */}
			<form onSubmit={handleSubmit} className="flex gap-2 pt-2 border-t border-[var(--border-color)]">
				<textarea
					value={newComment}
					onChange={(e) => setNewComment(e.target.value)}
					placeholder={t('comments.addComment')}
					className="flex-1 px-3 py-2 border border-[var(--border-color)] rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-[var(--primary-500)] focus:border-transparent text-[var(--foreground)] bg-[var(--background)] text-sm"
					rows={2}
					maxLength={1000}
					disabled={isSubmitting}
				/>
				<button
					type="submit"
					disabled={!newComment.trim() || isSubmitting}
					className="px-4 py-2 bg-[var(--primary-500)] text-white rounded-lg hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity text-sm"
				>
					{isSubmitting ? t('comments.submitting') : t('comments.postComment')}
				</button>
			</form>
		</div>
	);
}

