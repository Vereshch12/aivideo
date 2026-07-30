'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Comment, commentsService } from '@/entities/comment';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@/shared/hooks/useTranslation';
import toast from 'react-hot-toast';
import { useAnalytics } from '@/shared/analytics';
import { useCommentsPanelGestures } from '../hooks/useCommentsPanelGestures';
import { CommentForm } from './CommentForm';
import { CommentsList } from './CommentsList';
import { usePostStore } from '@/features/posts/model/usePostStore';
import { usePerformanceOptimization } from '@/shared/hooks/usePerformanceOptimization';

interface CommentsPanelProps {
	postId: string | number;
	isOpen: boolean;
	onClose: () => void;
	onCommentAdded?: () => void;
	onPanelHeightChange?: (height: 'half' | 'full') => void;
	updateCommentCount?: (count: number) => void;
}

export function CommentsPanel({ postId, isOpen, onClose, onCommentAdded, onPanelHeightChange, updateCommentCount }: CommentsPanelProps) {
	const { updatePost } = usePostStore();
	const { backdropBlur, backdropSaturate, useWillChange } = usePerformanceOptimization();
	const [allComments, setAllComments] = useState<Comment[]>([]);
	const [displayedComments, setDisplayedComments] = useState<Comment[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [isLoadingMore, setIsLoadingMore] = useState(false);
	const [newComment, setNewComment] = useState('');
	const [isSubmitting, setIsSubmitting] = useState(false);
	const { trackCustom } = useAnalytics();
	const { t } = useTranslation();
	const panelRef = useRef<HTMLDivElement>(null);
	const dragHandleRef = useRef<HTMLDivElement>(null);
	const commentsListRef = useRef<HTMLDivElement>(null);
	const panelHeightPreserveRef = useRef<'half' | 'full'>('half');
	
	const [panelHeight, setPanelHeight] = useState<'half' | 'full'>('half');
	const COMMENTS_PER_PAGE = 20;
	const [currentPage, setCurrentPage] = useState(1);
	const isLoadingCommentsRef = useRef(false);
	const loadedPostIdRef = useRef<string | number | null>(null);
	
	// Синхронизируем ref с state
	useEffect(() => {
		panelHeightPreserveRef.current = panelHeight;
	}, [panelHeight]);
	
	const {
		dragY,
		isDragging,
		isClosing,
		handleTouchStart,
		handleTouchMove,
		handleTouchEnd,
		handleClose,
		isDraggingRef,
	} = useCommentsPanelGestures({
		panelHeight,
		setPanelHeight,
		isOpen,
		onPanelHeightChange,
		onClose,
	});

	const loadComments = async () => {
		if (isLoadingCommentsRef.current) return; // Предотвращаем дублирующиеся запросы
		
		isLoadingCommentsRef.current = true;
		setIsLoading(true);
		setCurrentPage(1);
		try {
			const loadedComments = await commentsService.getComments(postId);
			setAllComments(loadedComments);
			// Показываем первые 20 комментариев
			setDisplayedComments(loadedComments.slice(0, COMMENTS_PER_PAGE));
		} catch (error) {
			console.error('Error loading comments:', error);
			toast.error(t('comments.loading'));
		} finally {
			setIsLoading(false);
			isLoadingCommentsRef.current = false;
		}
	};

	useEffect(() => {
		// Загружаем комментарии только если плашка открыта, есть postId и это новый postId
		if (isOpen && postId && loadedPostIdRef.current !== postId) {
			loadedPostIdRef.current = postId;
			loadComments();
		} else if (!isOpen) {
			// Сбрасываем состояние при закрытии
			setAllComments([]);
			setDisplayedComments([]);
			setCurrentPage(1);
			loadedPostIdRef.current = null;
			isLoadingCommentsRef.current = false;
		}
	}, [isOpen, postId]);

	// Обработчик прокрутки для подгрузки комментариев (только для мобильных)
	useEffect(() => {
		if (!isOpen) return;

		const listElement = commentsListRef.current;
		if (!listElement) return;

		const handleScroll = () => {
			const { scrollTop, scrollHeight, clientHeight } = listElement;
			// Подгружаем когда прокрутили до 80% от конца
			if (scrollTop + clientHeight >= scrollHeight * 0.8) {
				const nextPage = currentPage + 1;
				const totalToShow = nextPage * COMMENTS_PER_PAGE;
				const hasMore = totalToShow < allComments.length;

				if (hasMore && !isLoadingMore) {
					setIsLoadingMore(true);
					// Показываем следующие комментарии
					setDisplayedComments(allComments.slice(0, totalToShow));
					setCurrentPage(nextPage);
					setIsLoadingMore(false);
				}
			}
		};

		listElement.addEventListener('scroll', handleScroll);
		return () => listElement.removeEventListener('scroll', handleScroll);
	}, [isOpen, currentPage, allComments, isLoadingMore]);

	// Убрали паузу видео при открытии комментариев - видео должно продолжать играть

	// Устанавливаем CSS переменную для динамического изменения размера видео при drag
	// Оптимизировано: используем throttled requestAnimationFrame для снижения нагрузки
	useEffect(() => {
		let rafId: number | null = null;
		let lastProgress = '0';
		let rafScheduled = false;
		
		const updateCSSVariable = () => {
			rafScheduled = false;
			let progress = '0';
			
			if (isOpen && panelHeight === 'half' && dragY !== null && dragY > 0 && isDragging) {
				// При закрытии из half (dragY > 0) вычисляем прогресс закрытия (0-1)
				const windowHeight = window.innerHeight;
				const maxDrag = windowHeight * 0.3;
				progress = String(Math.min(Math.max(dragY / maxDrag, 0), 1));
			} else if (isClosing && panelHeight === 'half') {
				// При закрытии через handleClose устанавливаем прогресс на 1
				progress = '1';
			}
			
			// Обновляем только если значение изменилось (оптимизация)
			if (progress !== lastProgress) {
				document.documentElement.style.setProperty('--comments-close-progress', progress);
				lastProgress = progress;
			}
		};
		
		if (isDragging && dragY !== null) {
			// Throttle RAF - не планируем новый если уже запланирован (оптимизация производительности)
			if (!rafScheduled) {
				rafScheduled = true;
				const scheduleUpdate = () => {
					updateCSSVariable();
					if (isDragging && dragY !== null) {
						rafId = requestAnimationFrame(scheduleUpdate);
					} else {
						rafScheduled = false;
					}
				};
				rafId = requestAnimationFrame(scheduleUpdate);
			}
		} else {
			// Когда не drag'им, обновляем сразу
			rafScheduled = false;
			updateCSSVariable();
		}
		
		return () => {
			if (rafId !== null) {
				cancelAnimationFrame(rafId);
			}
			if (!isOpen) {
				document.documentElement.style.setProperty('--comments-close-progress', '0');
			}
		};
	}, [isOpen, panelHeight, dragY, isDragging, isClosing]);

	useEffect(() => {
		const prev = document.body.style.overflow;
		if (isOpen) {
			document.body.style.overflow = 'hidden';
		} else {
			document.body.style.overflow = prev;
		}
		return () => {
			document.body.style.overflow = prev;
		};
	}, [isOpen]);

	const [newlyAddedCommentId, setNewlyAddedCommentId] = useState<string | null>(null);
	const shouldScrollToBottomRef = useRef(false);

	// useEffect для прокрутки к концу при добавлении нового комментария
	// Оптимизировано: используем один requestAnimationFrame вместо множественных вызовов
	useEffect(() => {
		if (shouldScrollToBottomRef.current && commentsListRef.current) {
			const scrollElement = commentsListRef.current;
			
			// Используем requestAnimationFrame для синхронизации с рендером
			const scrollToBottom = () => {
				if (scrollElement && scrollElement.scrollHeight > scrollElement.clientHeight) {
					scrollElement.scrollTop = scrollElement.scrollHeight;
				}
			};
			
			// Два RAF достаточно для надежной прокрутки после рендера
			requestAnimationFrame(() => {
				requestAnimationFrame(scrollToBottom);
			});
			
			shouldScrollToBottomRef.current = false;
		}
	}, [displayedComments]);

	const handleCommentAdded = (comment: Comment) => {
		// Сохраняем текущую высоту панели из ref, чтобы гарантировать что она не изменится
		const currentPanelHeight = panelHeightPreserveRef.current;
		
		// Обновляем счетчик комментариев СРАЗУ
		const updatedAllComments = [...allComments, comment];
		setAllComments(updatedAllComments);
		const newCommentCount = updatedAllComments.length;
		
		// Обновляем счетчик комментариев в PostCard через updateCommentCount
		if (updateCommentCount) {
			updateCommentCount(newCommentCount);
		}
		
		// Также обновляем счетчик в store для синхронизации с другими компонентами
		updatePost(String(postId), { commentsCount: newCommentCount });
		
		// Показываем все комментарии включая новый
		const finalToShow = updatedAllComments.length;
		setDisplayedComments(updatedAllComments.slice(0, finalToShow));
		setCurrentPage(Math.ceil(finalToShow / COMMENTS_PER_PAGE));
		
		// Устанавливаем ID нового комментария для подсветки
		setNewlyAddedCommentId(comment.id);
		
		// Восстанавливаем высоту панели если она изменилась
		if (panelHeight !== currentPanelHeight) {
			setPanelHeight(currentPanelHeight);
		}
		
		// Устанавливаем флаг для прокрутки через useEffect
		shouldScrollToBottomRef.current = true;
		
		// Убираем подсветку через 2 секунды
		setTimeout(() => setNewlyAddedCommentId(null), 2000);
		
		trackCustom('comment_create', 'engagement', {
			post_id: postId,
			comment_id: comment.id,
			comment_length: comment.text.length,
		});
		onCommentAdded?.();
	};

	const handleDelete = async (commentId: string) => {
		try {
			await commentsService.deleteComment(commentId);
			const updatedAll = allComments.filter((c) => c.id !== commentId);
			setAllComments(updatedAll);
			// Обновляем отображаемые комментарии
			setDisplayedComments(updatedAll.slice(0, displayedComments.length > updatedAll.length ? updatedAll.length : displayedComments.length));
			// Обновляем счетчик комментариев
			const newCommentCount = updatedAll.length;
			if (updateCommentCount) {
				updateCommentCount(newCommentCount);
			}
			updatePost(String(postId), { commentsCount: newCommentCount });
		} catch (error: any) {
			console.error('Error deleting comment:', error);
			toast.error(error.response?.data?.error || 'Failed to delete comment');
		}
	};

	return (
		<>
			<style>{`
				@keyframes slideUpComments {
					0% {
						opacity: 0;
						transform: translateY(100%);
					}
					100% {
						opacity: 1;
						transform: translateY(0);
					}
				}
				.comments-panel-animate {
					animation: slideUpComments 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
				}
			`}</style>

			{isOpen && (
				<div className="fixed inset-0 z-50 md:hidden">
					<div
						className="absolute inset-0 bg-black/40 transition-opacity duration-300"
						onClick={handleClose}
					/>

					<div
						ref={panelRef}
						className="absolute left-0 right-0 w-full flex flex-col shadow-2xl overflow-hidden"
						style={{
							top: 'auto',
							// При разворачивании из half в full (dragY < 0) НЕ используем translateY - только изменение высоты
							// При сворачивании из half в закрытое (dragY > 0) ВСЯ плашка двигается через изменение bottom
							// При сворачивании из full в half (dragY > 0) ВСЯ плашка двигается через изменение bottom
							bottom: (isDragging && dragY !== null && dragY > 0)
								? `${-dragY}px`
								: 0,
							height: isClosing 
								? '0'
								: panelHeight === 'half' 
								? (dragY !== null && dragY < 0 
									? `calc(50vh - ${dragY}px)` // При dragY < 0 (тянем вверх) увеличиваем высоту
									: dragY !== null && dragY > 0
									? `calc(50vh - ${dragY}px)` // При dragY > 0 (тянем вниз) уменьшаем высоту и двигаем через bottom
									: '50vh')
								: (dragY !== null && dragY > 0
									? `calc(100vh - 96px - env(safe-area-inset-top, 44px) - ${dragY}px)` // При dragY > 0 (тянем вниз из full) уменьшаем высоту
									: dragY !== null && dragY < 0
									? `calc(100vh - 96px - env(safe-area-inset-top, 44px) - ${dragY}px)` // При dragY < 0 (тянем вверх) уменьшаем высоту обратно
									: 'calc(100vh - 96px - env(safe-area-inset-top, 44px))'),
							maxHeight: 'calc(100vh - 96px - env(safe-area-inset-top, 44px))',
							paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
							backgroundColor: 'rgba(0, 0, 0, 0.013)',
							border: '1px solid rgba(255, 255, 255, 0.03)',
							backdropFilter: `blur(${backdropBlur}) saturate(${backdropSaturate})`,
							WebkitBackdropFilter: `blur(${backdropBlur}) saturate(${backdropSaturate})`,
							boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), inset 0 0 0 1px rgba(255, 255, 255, 0.02)',
							transform: 'translateY(0)',
							transformOrigin: 'bottom center',
							transition: isDragging ? 'none' : 'height 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94), bottom 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94), transform 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
							willChange: useWillChange && isDragging ? 'transform, height' : 'auto',
							contain: 'layout style paint',
							borderRadius: '24px 24px 0 0',
							touchAction: isDragging ? 'none' : 'auto',
						}}
						onClick={(e) => e.stopPropagation()}
						onWheel={(e) => e.stopPropagation()}
						onTouchStart={(e) => {
							// Блокируем свайп постов через панель комментариев
							e.stopPropagation();
						}}
						onTouchMove={(e) => {
							// Блокируем свайп постов через панель комментариев
							// Но разрешаем взаимодействие с комментариями
							const target = e.target as HTMLElement;
							if (!target.closest('.comments-list-scroll') && !target.closest('textarea') && !target.closest('button') && !target.closest('[class*="drag"]')) {
								e.stopPropagation();
							}
						}}
						onTouchEnd={(e) => {
							// Блокируем свайп постов через панель комментариев
							// Но разрешаем взаимодействие с комментариями
							const target = e.target as HTMLElement;
							if (!target.closest('.comments-list-scroll') && !target.closest('textarea') && !target.closest('button') && !target.closest('[class*="drag"]')) {
								e.stopPropagation();
							}
						}}
					>
						<div 
							ref={dragHandleRef}
							className="relative z-20 cursor-grab active:cursor-grabbing"
							style={{ 
								touchAction: 'none',
								userSelect: 'none',
								WebkitUserSelect: 'none',
								WebkitTouchCallout: 'none',
								paddingTop: '12px',
								paddingBottom: '12px',
							}}
							onTouchStart={(e) => {
								handleTouchStart(e);
								e.stopPropagation();
							}}
							onTouchMove={(e) => {
								if (isDragging) {
									handleTouchMove(e);
								}
								e.stopPropagation();
							}}
							onTouchEnd={(e) => {
								handleTouchEnd(e);
								e.stopPropagation();
							}}
							onTouchCancel={(e) => {
								handleTouchEnd(e);
								e.stopPropagation();
							}}
						>
							<div className="flex items-center justify-center mb-3">
								<div 
									className="w-12 h-1.5 rounded-full bg-white/30"
									style={{ touchAction: 'none', pointerEvents: 'none' }}
								/>
							</div>
							
							<div 
								className="flex items-center justify-between px-4 pb-4 border-b border-white/10"
								style={{ touchAction: 'none' }}
							>
								<h2 className="text-xl font-bold text-white">{t('comments.title')}</h2>
								<button
									onClick={handleClose}
									className="p-2 hover:bg-white/10 rounded-full transition-colors"
									aria-label="Close"
									style={{ touchAction: 'auto' }}
									onTouchStart={(e) => {
										e.stopPropagation();
									}}
								>
									<XMarkIcon className="w-6 h-6 text-white" />
								</button>
							</div>
						</div>
						
						<div 
							className="absolute inset-0 rounded-t-3xl pointer-events-none"
							style={{
								background: 'rgba(255, 255, 255, 0.08)',
								mixBlendMode: 'overlay',
							}}
						/>

						<div className="flex-1 flex flex-col min-h-0 overflow-hidden">
							<CommentsList
								comments={displayedComments}
								isLoading={isLoading}
								onDelete={handleDelete}
								variant="mobile"
								isDragging={isDragging}
								isDraggingRef={isDraggingRef}
								listRef={commentsListRef}
								newlyAddedCommentId={newlyAddedCommentId}
							/>
						</div>

						<div className="relative z-10 border-t border-white/10 py-3 flex-shrink-0 mt-auto px-4">
							<CommentForm
								postId={postId}
								newComment={newComment}
								setNewComment={setNewComment}
								isSubmitting={isSubmitting}
								setIsSubmitting={setIsSubmitting}
								onCommentAdded={handleCommentAdded}
								onCommentAddedCallback={onCommentAdded}
								isOpen={isOpen}
							/>
						</div>
					</div>
				</div>
			)}

			{isOpen && (
				<div className="hidden md:flex xl:hidden absolute inset-0 z-50 items-end justify-center pointer-events-auto">
					<div
						className="absolute inset-0 bg-black/40 transition-opacity duration-300"
						onClick={handleClose}
					/>

					<div
						ref={panelRef}
						className="relative w-[450px] flex flex-col shadow-2xl overflow-hidden"
						style={{
							height: panelHeight === 'half' 
								? (dragY !== null && dragY < 0 
									? `calc(50vh - ${Math.abs(dragY)}px)` 
									: dragY !== null && dragY > 0
									? `calc(50vh + ${dragY}px)`
									: '50vh')
								: (dragY !== null && dragY > 0
									? `calc(100vh + ${dragY}px)`
									: dragY !== null && dragY < 0
									? `calc(100vh - ${Math.abs(dragY)}px)`
									: '100vh'),
							backgroundColor: 'rgba(0, 0, 0, 0.013)',
							border: '1px solid rgba(255, 255, 255, 0.03)',
							backdropFilter: `blur(${backdropBlur}) saturate(${backdropSaturate})`,
							WebkitBackdropFilter: `blur(${backdropBlur}) saturate(${backdropSaturate})`,
							boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), inset 0 0 0 1px rgba(255, 255, 255, 0.02)',
							transform: dragY !== null ? `translateY(${dragY}px)` : 'translateY(0)',
							transition: isDragging ? 'none' : 'height 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94), transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
							contain: 'layout style paint',
							borderRadius: '24px 24px 0 0',
							touchAction: isDraggingRef.current ? 'none' : 'auto',
						}}
						onClick={(e) => e.stopPropagation()}
						onWheel={(e) => e.stopPropagation()}
					>
						<div 
							ref={dragHandleRef}
							className="relative z-20 cursor-grab active:cursor-grabbing"
							style={{ 
								touchAction: 'none',
								userSelect: 'none',
								WebkitUserSelect: 'none',
								WebkitTouchCallout: 'none',
								paddingTop: '12px',
								paddingBottom: '12px',
							}}
							onTouchStart={(e) => {
								handleTouchStart(e);
								e.stopPropagation();
							}}
							onTouchMove={(e) => {
								if (isDragging) {
									handleTouchMove(e);
								}
								e.stopPropagation();
							}}
							onTouchEnd={(e) => {
								handleTouchEnd(e);
								e.stopPropagation();
							}}
							onTouchCancel={(e) => {
								handleTouchEnd(e);
								e.stopPropagation();
							}}
						>
							<div className="flex items-center justify-center mb-3">
								<div 
									className="w-12 h-1.5 rounded-full bg-white/30"
									style={{ touchAction: 'none', pointerEvents: 'none' }}
								/>
							</div>
							
							<div 
								className="flex items-center justify-between px-4 pb-4 border-b border-white/10"
								style={{ touchAction: 'none' }}
							>
								<h2 className="text-xl font-bold text-white">{t('comments.title')}</h2>
								<button
									onClick={handleClose}
									className="p-2 hover:bg-white/10 rounded-full transition-colors"
									aria-label="Close"
									style={{ touchAction: 'auto' }}
									onTouchStart={(e) => {
										e.stopPropagation();
									}}
								>
									<XMarkIcon className="w-6 h-6 text-white" />
								</button>
							</div>
						</div>
						
						<div 
							className="absolute inset-0 pointer-events-none"
							style={{
								background: 'rgba(255, 255, 255, 0.08)',
								mixBlendMode: 'overlay',
								borderRadius: '24px',
							}}
						/>

						<CommentsList
							comments={displayedComments}
							isLoading={isLoading}
							onDelete={handleDelete}
							variant="mobile"
							isDragging={isDragging}
							isDraggingRef={isDraggingRef}
							listRef={commentsListRef}
							newlyAddedCommentId={newlyAddedCommentId}
						/>

						<div className="relative z-10 border-t border-white/10 px-4 py-3">
							<CommentForm
								postId={postId}
								newComment={newComment}
								setNewComment={setNewComment}
								isSubmitting={isSubmitting}
								setIsSubmitting={setIsSubmitting}
								onCommentAdded={handleCommentAdded}
								onCommentAddedCallback={onCommentAdded}
								isOpen={isOpen}
							/>
						</div>
					</div>
				</div>
			)}

			<div
				className={`hidden xl:flex fixed top-0 right-0 z-[100] transform transition-all duration-500 ease-in-out
					${isOpen ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'}
					w-[400px]
				`}
				style={{
					height: 'calc(var(--vh, 1vh) * 100)',
				}}
				aria-hidden={!isOpen}
			>
				<div
					ref={panelRef}
					className="h-full flex flex-col min-h-0 bg-[var(--background)] shadow-2xl border-l w-full"
					onClick={(e) => e.stopPropagation()}
					onWheel={(e) => e.stopPropagation()}
					onTouchStart={(e) => e.stopPropagation()}
					onTouchMove={(e) => e.stopPropagation()}
					role="dialog"
					aria-modal="true"
				>
					<div className="flex items-center justify-between p-4 border-b">
						<h2 className="text-xl font-bold text-[var(--foreground)]">{t('comments.title')}</h2>
						<button
							onClick={handleClose}
							className="p-2 hover:bg-gray-100 rounded-full transition-colors"
							aria-label="Close"
						>
							<XMarkIcon className="w-6 h-6 text-gray-600" />
						</button>
					</div>

					<CommentsList
						comments={displayedComments}
						isLoading={isLoading}
						onDelete={handleDelete}
						variant="desktop"
						listRef={commentsListRef}
						newlyAddedCommentId={newlyAddedCommentId}
					/>

					<div className="border-t p-4 bg-[var(--card-bg)]">
						<CommentForm
							postId={postId}
							newComment={newComment}
							setNewComment={setNewComment}
							isSubmitting={isSubmitting}
							setIsSubmitting={setIsSubmitting}
							onCommentAdded={handleCommentAdded}
							onCommentAddedCallback={onCommentAdded}
							isOpen={isOpen}
						/>
					</div>
				</div>
			</div>
		</>
	);
}
