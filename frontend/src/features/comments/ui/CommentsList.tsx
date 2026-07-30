import React from 'react';
import { Comment } from '@/entities/comment';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { CommentItem } from './CommentItem';

interface CommentsListProps {
	comments: Comment[];
	isLoading: boolean;
	onDelete: (commentId: string) => void;
	variant?: 'mobile' | 'desktop';
	isDragging?: boolean;
	isDraggingRef?: React.MutableRefObject<boolean>;
	listRef?: React.RefObject<HTMLDivElement>;
	newlyAddedCommentId?: string | null;
}

export function CommentsList({
	comments,
	isLoading,
	onDelete,
	variant = 'mobile',
	isDragging,
	isDraggingRef,
	listRef,
	newlyAddedCommentId,
}: CommentsListProps) {
	const { t } = useTranslation();

	if (isLoading) {
		return (
			<div className="flex items-center justify-center py-8">
				<div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${
					variant === 'desktop' ? 'border-primary-600' : 'border-white/30'
				}`}></div>
			</div>
		);
	}

	if (comments.length === 0) {
		return (
			<div className={`text-center py-8 ${
				variant === 'desktop' ? 'text-[var(--foreground)]' : 'text-white/70'
			}`}>
				<p>{t('comments.noComments')}</p>
			</div>
		);
	}

	const touchHandlers = variant === 'mobile' ? {
		onTouchStart: (e: React.TouchEvent) => {
			if (!isDraggingRef?.current) {
				e.stopPropagation();
			}
		},
		onTouchMove: (e: React.TouchEvent) => {
			if (!isDragging) {
				e.stopPropagation();
			}
		},
		onTouchEnd: (e: React.TouchEvent) => {
			if (!isDragging) {
				e.stopPropagation();
			}
		},
	} : {};

	return (
		<>
			<style>{`
				.comments-list-scroll::-webkit-scrollbar {
					display: none;
				}
				.comments-list-scroll {
					-ms-overflow-style: none;
					scrollbar-width: none;
				}
			`}</style>
			<div
				ref={listRef}
				className={`relative z-10 flex-1 overflow-y-auto px-4 pb-4 comments-list-scroll ${
					variant === 'desktop' ? 'p-4 space-y-4' : ''
				}`}
				style={{
					WebkitOverflowScrolling: 'touch',
					overscrollBehavior: 'contain',
					touchAction: isDragging ? 'none' : 'pan-y',
					overflowY: 'scroll',
					scrollBehavior: 'smooth',
					contain: 'layout style paint',
				}}
				{...touchHandlers}
			>
				<div className={variant === 'desktop' ? '' : 'space-y-0'}>
					{comments.map((comment) => (
						<CommentItem
							key={comment.id}
							comment={comment}
							onDelete={onDelete}
							variant={variant}
							isNewlyAdded={comment.id === newlyAddedCommentId}
						/>
					))}
				</div>
			</div>
		</>
	);
}
