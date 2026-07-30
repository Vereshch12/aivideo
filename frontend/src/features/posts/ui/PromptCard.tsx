'use client';

import Link from 'next/link';
import { Post } from '@/entities/post';
import { formatDistanceToNow } from 'date-fns';
import { ChatBubbleOvalLeftIcon, HeartIcon } from '@heroicons/react/24/outline';
import { CommentsListInline } from '@/features/comments';
import { commentsService } from '@/entities/comment';
import { useAuthStore } from '@/features/auth';
import { PostMenu } from './PostMenu';
import { DeletePostDialog } from './DeletePostDialog';
import { usePostLike, usePostShare, usePostDelete, usePostComments } from '@/features/posts';

interface PromptCardProps {
	post: Post;
	onLike?: (postId: string) => void;
	onCommentsToggle?: (isOpen: boolean) => void;
	isCommentsOpen?: boolean;
	onDelete?: (postId: string) => void;
}

export function PromptCard({ post, onLike, onCommentsToggle, isCommentsOpen: externalIsCommentsOpen, onDelete }: PromptCardProps) {
	const { user } = useAuthStore();
	const isOwnPost = user?.id === post.user?.id;

	const { isLiked, likeCount, isLikeUpdating, handleLike } = usePostLike({
		postId: post.id,
		initialIsLiked: Boolean(post.isLiked),
		initialLikeCount: post.likesCount ?? 0,
		onLikeChange: onLike,
		enableAnalytics: false,
		enableToast: false,
	});

	const { handleShare } = usePostShare({
		postId: post.id,
		enableAnalytics: false,
	});

	const { isCommentsOpen, commentCount, handleCommentsToggle, updateCommentCount } = usePostComments({
		postId: post.id,
		initialCommentCount: post.commentsCount ?? 0,
		externalIsCommentsOpen,
		onCommentsToggle,
	});

	const { showDeleteDialog, isDeleting, handleDeleteClick, handleConfirmDelete, handleCancelDelete } = usePostDelete({
		postId: post.id,
		onDelete,
	});

	const timeAgo = post.createdAt
		? formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })
		: '';

	return (
		<div className="w-full flex flex-col bg-[var(--card-bg)] border border-[var(--border-color)] rounded-xl p-3 md:p-4">
			<div className="flex-1 flex flex-col">
				{/* User info */}
				{post.user && (
					<Link 
						href={`/profile/${post.user.username}`}
						className="flex items-center gap-2 mb-2 hover:opacity-80 transition-opacity"
					>
						{post.user.avatarUrl ? (
							<img
								src={post.user.avatarUrl}
								alt={post.user.username}
								className="w-8 h-8 rounded-full object-cover"
							/>
						) : (
							<div className="w-8 h-8 rounded-full bg-[var(--primary-500)] flex items-center justify-center text-white text-sm font-semibold">
								{post.user.username.charAt(0).toUpperCase()}
							</div>
						)}
						<div className="flex-1">
							<p className="font-semibold text-sm text-[var(--foreground)]">{post.user.username}</p>
							{timeAgo && (
								<p className="text-xs text-[var(--text-secondary)]">{timeAgo}</p>
							)}
						</div>
					</Link>
				)}

				{/* Prompt content */}
				<div className="w-full space-y-2">
					<div className="bg-[var(--background)] border border-[var(--border-color)] rounded-lg p-3">
						<div className="flex items-start gap-2 mb-2">
							<svg
								className="w-4 h-4 text-[var(--primary-500)] flex-shrink-0 mt-0.5"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
								/>
							</svg>
							<h3 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wide">
								Prompt
							</h3>
						</div>
						<p className="text-[var(--foreground)] text-sm leading-relaxed whitespace-pre-wrap break-words select-text">
							{post.caption}
						</p>
					</div>

					{/* Actions */}
					<div className="flex items-center justify-between px-1">
						<div className="flex items-center gap-3">
							<button
								onClick={handleLike}
								disabled={isLikeUpdating}
								className={`flex items-center gap-1.5 text-[var(--foreground)] hover:text-[var(--primary-500)] transition-colors ${isLikeUpdating ? 'opacity-70' : ''}`}
							>
								<HeartIcon className={`w-5 h-5 ${isLiked ? 'fill-[var(--primary-500)] text-[var(--primary-500)]' : ''}`} />
								<span className="text-xs font-medium">{likeCount}</span>
							</button>
							
							<button
								onClick={handleCommentsToggle}
								className="flex items-center gap-1.5 text-[var(--foreground)] hover:text-[var(--primary-500)] transition-colors"
							>
								<ChatBubbleOvalLeftIcon className="w-5 h-5" />
								<span className="text-xs font-medium">{commentCount}</span>
							</button>

							<button
								onClick={handleShare}
								className="flex items-center gap-1.5 text-[var(--foreground)] hover:text-[var(--primary-500)] transition-colors"
								aria-label="Share"
							>
								<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path>
								</svg>
							</button>
						</div>
						{isOwnPost && (
							<PostMenu onDelete={handleDeleteClick} isOwnPost={true} />
						)}
					</div>
				</div>
			</div>

			{isCommentsOpen && (
				<div className="mt-4 pt-3">
					<CommentsListInline
						postId={post.id}
						onCommentAdded={() => {
							commentsService.getCommentCount(post.id).then(count => {
								updateCommentCount(count);
							}).catch(error => {
								console.error('Error loading comment count:', error);
							});
						}}
					/>
				</div>
			)}
			
			<DeletePostDialog
				isOpen={showDeleteDialog}
				onConfirm={handleConfirmDelete}
				onCancel={handleCancelDelete}
				isLoading={isDeleting}
			/>
		</div>
	);
}
