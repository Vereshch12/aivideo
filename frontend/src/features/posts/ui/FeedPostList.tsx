import React from 'react';
import { Post } from '@/entities/post';
import { PostCard } from './PostCard';
import { PromptCard } from './PromptCard';
import { ScenarioCard } from './ScenarioCard';
import { FeedType } from '../types';
import { InfiniteScrollTrigger } from '@/shared/ui/InfiniteScrollTrigger';

interface FeedPostListProps {
	posts: Post[];
	currentPostIndex: number;
	isSinglePost: boolean;
	feedType: FeedType;
	isMediaFeed: boolean;
	containerRef?: React.RefObject<HTMLDivElement>;
	scrollContainerRef?: React.RefObject<HTMLDivElement>;
	dragOffset: number;
	isDragging: boolean;
	swipeDirection: 'left' | 'right' | null;
	onLike: (postId: string) => void;
	onDelete: (postId: string) => void;
	onCommentsToggle: (postId: string | number, isOpen: boolean) => void;
	isCommentsOpen: boolean;
	commentsPostId: string | null;
	onSwipe?: (direction: 'up' | 'down') => void;
	onToggleMute?: () => void;
	isMuted?: boolean;
	hasMore?: boolean;
	isLoadingMore?: boolean;
	onLoadMore?: () => void;
}

export function FeedPostList({
	posts,
	currentPostIndex,
	isSinglePost,
	feedType,
	isMediaFeed,
	containerRef,
	scrollContainerRef,
	dragOffset,
	isDragging,
	swipeDirection,
	onLike,
	onDelete,
	onCommentsToggle,
	isCommentsOpen,
	commentsPostId,
	onSwipe,
	onToggleMute,
	isMuted,
	hasMore,
	isLoadingMore,
	onLoadMore,
}: FeedPostListProps) {
	const filteredPosts = isSinglePost ? posts.filter((p, idx) => idx === currentPostIndex) : posts;

	if (isMediaFeed) {
		return (
			<div
				ref={containerRef}
				data-video-container
				style={{
					transform: `translateY(calc(-${currentPostIndex * 100}% + ${dragOffset}px))`,
					transition: isDragging ? 'none' : 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
					willChange: isDragging ? 'transform' : 'auto',
					backfaceVisibility: 'hidden',
					WebkitBackfaceVisibility: 'hidden',
					height: '100%',
					width: '100%',
					position: 'relative',
					boxSizing: 'border-box',
				}}
			>
				{filteredPosts.map((post, index) => {
					const realIndex = isSinglePost ? currentPostIndex : index;
					const postType = post.postType || 'media';
					
					if (postType !== 'media') {
						return (
							<div key={post.id} className="relative w-full feed-post-item flex items-center justify-center p-4">
								{postType === 'prompt' ? (
									<PromptCard 
										post={post} 
										onLike={onLike}
										onCommentsToggle={(isOpen) => onCommentsToggle(post.id, isOpen)}
										isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
										onDelete={onDelete}
									/>
								) : (
									<ScenarioCard 
										post={post} 
										onLike={onLike}
										onCommentsToggle={(isOpen) => onCommentsToggle(post.id, isOpen)}
										isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
										onDelete={onDelete}
									/>
								)}
							</div>
						);
					}
					
					return (
						<div key={post.id} className="relative w-full feed-post-item">
							<PostCard
								post={post}
								index={isSinglePost ? 0 : realIndex}
								onSwipe={onSwipe}
								currentPostIndex={isSinglePost ? 0 : currentPostIndex}
								onToggleMute={onToggleMute}
								isMuted={isMuted}
								isDraggingVertical={isDragging}
								onCommentsToggle={(isOpen) => onCommentsToggle(post.id, isOpen)}
								isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
								onDelete={onDelete}
							/>
						</div>
					);
				})}
			</div>
		);
	}

	return (
		<div
			ref={scrollContainerRef}
			className="h-full md:h-[calc(100vh-4rem)] overflow-y-auto feed-scroll-container"
			style={{
				scrollBehavior: 'smooth',
				WebkitOverflowScrolling: 'touch',
			}}
		>
			<div
				key={feedType}
				className={`${feedType === 'prompts' ? 'space-y-2' : 'space-y-2'} pb-8 animate-tab-content`}
				style={{
					animation: swipeDirection === 'right' 
						? 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)' 
						: swipeDirection === 'left'
						? 'slideInFromLeft 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)'
						: 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)',
				}}
			>
				{filteredPosts.map((post, index) => {
					const realIndex = isSinglePost ? currentPostIndex : index;
					return (
						<div
							key={post.id}
							data-post-index={index}
							className={`w-full min-h-0 flex-shrink-0`}
						>
							{feedType === 'prompts' ? (
								<PromptCard 
									post={post} 
									onLike={onLike}
									onCommentsToggle={(isOpen) => onCommentsToggle(post.id, isOpen)}
									isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
									onDelete={onDelete}
								/>
							) : (
								<ScenarioCard 
									post={post} 
									onLike={onLike}
									onCommentsToggle={(isOpen) => onCommentsToggle(post.id, isOpen)}
									isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
									onDelete={onDelete}
								/>
							)}
						</div>
					);
				})}
				{!isSinglePost && hasMore !== undefined && isLoadingMore !== undefined && onLoadMore && (
					<InfiniteScrollTrigger
						hasMore={hasMore}
						isLoadingMore={isLoadingMore}
						onLoadMore={onLoadMore}
					/>
				)}
			</div>
		</div>
	);
}
