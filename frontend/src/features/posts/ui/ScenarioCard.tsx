'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { Post } from '@/entities/post';
import { formatDistanceToNow } from 'date-fns';
import { ChatBubbleOvalLeftIcon, HeartIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { CommentsListInline } from '@/features/comments/ui/CommentsListInline';
import { commentsService } from '@/entities/comment';
import { useAuthStore } from '@/features/auth';
import { PostMenu } from './PostMenu';
import { DeletePostDialog } from './DeletePostDialog';
import { usePostLike, usePostShare, usePostDelete, usePostComments } from '@/features/posts';

interface ScenarioCardProps {
	post: Post;
	onLike?: (postId: string) => void;
	onCommentsToggle?: (isOpen: boolean) => void;
	isCommentsOpen?: boolean;
	onDelete?: (postId: string) => void;
}

export function ScenarioCard({ post, onLike, onCommentsToggle, isCommentsOpen: externalIsCommentsOpen, onDelete }: ScenarioCardProps) {
	const { user } = useAuthStore();
	const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
	const scenesScrollRef = useRef<HTMLDivElement>(null);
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

	// Parse scenario from description (убрали оригинальный промт)
	const parseScenario = () => {
		if (!post.description) return [];
		
		// Убираем часть с "Original prompt:" если есть
		let description = post.description;
		// Более точное удаление "Original prompt:" части
		description = description.replace(/^Original prompt:\s*.*?\n\n/i, '').trim();
		
		// Используем более надежный метод парсинга сцен
		const sceneRegex = /Scene \d+:\s*([\s\S]*?)(?=\n\nScene \d+:|$)/g;
		const scenes: string[] = [];
		let match;
		
		while ((match = sceneRegex.exec(description)) !== null) {
			const sceneText = match[1]?.trim();
			if (sceneText) {
				scenes.push(sceneText);
			}
		}
		
		// Если регулярное выражение не нашло сцены, пытаемся разделить по двойным переносам строк
		if (scenes.length === 0) {
			const fallbackScenes = description.split('\n\n').filter(s => s.trim() && !s.match(/^Scene \d+:\s*$/));
			return fallbackScenes.length > 0 ? fallbackScenes : [description];
		}
		
		return scenes;
	};

	const scenes = parseScenario();

	// Функция для прокрутки к нужной сцене (вызывается только при клике на стрелки)
	const isScrollingProgrammaticallyRef = useRef(false);
	
	const scrollToScene = (index: number) => {
		if (!scenesScrollRef.current || scenes.length === 0) return;
		
		isScrollingProgrammaticallyRef.current = true;
		const scrollContainer = scenesScrollRef.current;
		const sceneElement = scrollContainer.children[index] as HTMLElement;
		
		if (sceneElement) {
			const containerWidth = scrollContainer.clientWidth;
			const sceneOffset = sceneElement.offsetLeft;
			const sceneWidth = sceneElement.offsetWidth;
			const scrollPosition = sceneOffset - (containerWidth / 2) + (sceneWidth / 2);
			
			scrollContainer.scrollTo({
				left: scrollPosition,
				behavior: 'smooth'
			});
			
			setTimeout(() => {
				isScrollingProgrammaticallyRef.current = false;
			}, 500);
		} else {
			isScrollingProgrammaticallyRef.current = false;
		}
	};


	const handlePrevScene = () => {
		if (currentSceneIndex > 0) {
			const newIndex = currentSceneIndex - 1;
			setCurrentSceneIndex(newIndex);
			scrollToScene(newIndex);
		}
	};

	const handleNextScene = () => {
		if (currentSceneIndex < scenes.length - 1) {
			const newIndex = currentSceneIndex + 1;
			setCurrentSceneIndex(newIndex);
			scrollToScene(newIndex);
		}
	};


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

				{/* Scenario content */}
				<div className="w-full space-y-2">
					<div className="bg-[var(--background)] border border-[var(--border-color)] rounded-lg p-3">
						<div className="flex items-center justify-between mb-2">
							<div className="flex items-start gap-2">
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
										d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
									/>
								</svg>
								<h3 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wide">
									Scenario
								</h3>
							</div>
							
							{/* Индикатор текущей сцены - поднят выше, крупнее и белый */}
							{scenes.length > 1 && (
								<div className="flex gap-1.5 items-center">
									{scenes.map((_, idx) => (
										<div
											key={idx}
											className={`rounded-full transition-all ${
												idx === currentSceneIndex 
													? 'bg-white w-2 h-2' 
													: 'bg-white/40 w-1.5 h-1.5'
											}`}
										/>
									))}
								</div>
							)}
						</div>

						{/* Горизонтальный скролл сцен */}
						{scenes.length > 0 && (
							<div className="relative">
								{scenes.length > 1 && (
									<>
										{/* Стрелочки только на десктопе, в границах текста, но не перекрывают */}
										{currentSceneIndex > 0 && (
											<button
												onClick={handlePrevScene}
												className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 z-10 bg-[var(--card-bg)]/95 backdrop-blur-sm hover:bg-[var(--card-bg)] border border-[var(--border-color)] rounded-full p-1.5 transition-colors shadow-md"
												aria-label="Previous scene"
											>
												<ChevronLeftIcon className="w-4 h-4 text-[var(--foreground)]" />
											</button>
										)}
										{currentSceneIndex < scenes.length - 1 && (
											<button
												onClick={handleNextScene}
												className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 z-10 bg-[var(--card-bg)]/95 backdrop-blur-sm hover:bg-[var(--card-bg)] border border-[var(--border-color)] rounded-full p-1.5 transition-colors shadow-md"
												aria-label="Next scene"
											>
												<ChevronRightIcon className="w-4 h-4 text-[var(--foreground)]" />
											</button>
										)}
									</>
								)}

								{/* Горизонтальный скролл контейнер */}
								<div
									ref={scenesScrollRef}
									className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-2"
									style={{
										scrollbarWidth: 'none',
										msOverflowStyle: 'none',
									} as React.CSSProperties}
									onScroll={(e) => {
										if (isScrollingProgrammaticallyRef.current) return;
										
										const scrollLeft = e.currentTarget.scrollLeft;
										const scrollWidth = e.currentTarget.scrollWidth;
										const clientWidth = e.currentTarget.clientWidth;
										if (scrollWidth <= clientWidth) return;
										const scrollPercent = scrollLeft / (scrollWidth - clientWidth);
										const newIndex = Math.round(scrollPercent * (scenes.length - 1));
										if (newIndex !== currentSceneIndex && newIndex >= 0 && newIndex < scenes.length) {
											setCurrentSceneIndex(newIndex);
										}
									}}
								>
									{scenes.map((scene, index) => (
										<div
											key={index}
											className="flex-shrink-0 w-full snap-start"
										>
											<div className="p-2.5 bg-[var(--card-bg)] rounded-lg border border-[var(--border-color)]">
												<div className="flex items-start gap-2">
													<div className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--primary-500)] flex items-center justify-center text-white text-xs font-semibold">
														{index + 1}
													</div>
													<p className="text-[var(--foreground)] text-sm leading-relaxed flex-1 select-text pr-8 md:pr-12">
														{scene}
													</p>
												</div>
											</div>
										</div>
									))}
								</div>
							</div>
						)}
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

			{/* Comments Inline */}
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
			
			{/* Delete Dialog */}
			<DeletePostDialog
				isOpen={showDeleteDialog}
				onConfirm={handleConfirmDelete}
				onCancel={handleCancelDelete}
				isLoading={isDeleting}
			/>
		</div>
	);
}
