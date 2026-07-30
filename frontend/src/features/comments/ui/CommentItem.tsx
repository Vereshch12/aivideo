import React, { useState, useRef, useCallback } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Avatar } from '@/shared/ui/avatar';
import { Comment } from '@/entities/comment';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { TrashIcon } from '@heroicons/react/24/outline';
import { DeleteCommentDialog } from './DeleteCommentDialog';

interface CommentItemProps {
	comment: Comment;
	onDelete: (commentId: string) => void;
	variant?: 'mobile' | 'desktop';
	isNewlyAdded?: boolean;
}

export function CommentItem({ comment, onDelete, variant = 'mobile', isNewlyAdded = false }: CommentItemProps) {
	const { user } = useAuthStore();
	const { t } = useTranslation();
	const isOwnComment = user?.id === comment.userId;
	
	const [swipeOffset, setSwipeOffset] = useState(0);
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);
	const touchStartXRef = useRef<number | null>(null);
	const touchStartYRef = useRef<number | null>(null);
	const isSwipeActiveRef = useRef(false);
	const containerRef = useRef<HTMLDivElement>(null);

	const SWIPE_THRESHOLD = 50; // Минимальная дистанция для активации удаления
	const MAX_SWIPE = 80; // Максимальная дистанция свайпа

	const handleTouchStart = useCallback((e: React.TouchEvent) => {
		if (!isOwnComment || variant === 'desktop') return;
		
		const touch = e.touches[0];
		if (!touch) return;

		touchStartXRef.current = touch.clientX;
		touchStartYRef.current = touch.clientY;
		isSwipeActiveRef.current = false;
	}, [isOwnComment, variant]);

	const handleTouchMove = useCallback((e: React.TouchEvent) => {
		if (!isOwnComment || variant === 'desktop' || touchStartXRef.current === null) return;

		const touch = e.touches[0];
		if (!touch) return;

		const deltaX = touchStartXRef.current - touch.clientX;
		const deltaY = Math.abs((touchStartYRef.current || 0) - touch.clientY);

		// Если вертикальный свайп больше горизонтального более чем в 1.5 раза - не обрабатываем (помогаем даже при небольшом горизонтальном свайпе)
		if (deltaY > Math.abs(deltaX) * 1.5) return;

		// Помогаем пользователю - даже при небольшом свайпе влево сразу вытаскиваем кнопку
		if (deltaX > 10) {
			// При небольшом свайпе влево (больше 10px) помогаем пользователю
			const assistedOffset = Math.min(deltaX * 1.2, MAX_SWIPE); // Немного увеличиваем для помощи
			isSwipeActiveRef.current = true;
			setSwipeOffset(assistedOffset);
		} else if (deltaX < 0 && swipeOffset > 0) {
			// Свайп вправо - возвращаем назад
			setSwipeOffset((prev) => Math.max(0, prev + deltaX * 0.8)); // Немного замедляем возврат
		}
	}, [isOwnComment, variant, swipeOffset]);

	const handleTouchEnd = useCallback(() => {
		if (!isOwnComment || variant === 'desktop' || touchStartXRef.current === null) {
			touchStartXRef.current = null;
			touchStartYRef.current = null;
			return;
		}

		// Фиксируем кнопку если свайпнули достаточно, иначе возвращаем
		if (swipeOffset >= SWIPE_THRESHOLD) {
			// Фиксируем кнопку удаления
			setSwipeOffset(MAX_SWIPE);
		} else {
			// Возвращаем комментарий обратно
			setSwipeOffset(0);
		}

		touchStartXRef.current = null;
		touchStartYRef.current = null;
		isSwipeActiveRef.current = false;
	}, [isOwnComment, variant, swipeOffset]);

	const handleDeleteConfirm = useCallback(() => {
		setShowDeleteDialog(false);
		setSwipeOffset(0);
		onDelete(comment.id);
	}, [comment.id, onDelete]);

	const handleDeleteCancel = useCallback(() => {
		setShowDeleteDialog(false);
		setSwipeOffset(0);
	}, []);

	if (variant === 'desktop') {
		return (
			<div className="flex gap-3 min-w-0">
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
						<span className="text-[var(--foreground)] text-xs">
							{formatDistanceToNow(new Date(comment.createdAt), {
								addSuffix: true,
							})}
						</span>
					</div>
					<p className="text-[var(--foreground)] text-sm break-words">{comment.text}</p>
					{user?.id === comment.userId && (
						<button
							onClick={() => onDelete(comment.id)}
							className="text-red-500 text-xs mt-1 hover:text-red-700"
						>
							{t('common.delete')}
						</button>
					)}
				</div>
			</div>
		);
	}

	return (
		<>
			<div 
				ref={containerRef}
				className="relative overflow-hidden border-b border-white/5 last:border-b-0"
				style={{
					touchAction: isOwnComment ? 'pan-x pan-y' : 'auto', // Разрешаем вертикальную прокрутку
				}}
				onTouchStart={(e) => {
					if (isOwnComment && variant === 'mobile') {
						handleTouchStart(e);
					}
				}}
				onTouchMove={(e) => {
					if (isOwnComment && variant === 'mobile' && touchStartXRef.current !== null) {
						// Проверяем направление свайпа перед обработкой
						const touch = e.touches[0];
						if (touch && touchStartYRef.current !== null) {
							const deltaX = Math.abs((touchStartXRef.current || 0) - touch.clientX);
							const deltaY = Math.abs(touchStartYRef.current - touch.clientY);
							// Если вертикальный свайп больше горизонтального в 1.5 раза - не обрабатываем
							if (deltaY > deltaX * 1.5) {
								// Разрешаем вертикальную прокрутку - не останавливаем событие
								touchStartXRef.current = null;
								touchStartYRef.current = null;
								return; // Разрешаем вертикальную прокрутку
							}
						}
						// Только для горизонтального свайпа останавливаем распространение
						e.stopPropagation();
						handleTouchMove(e);
					}
				}}
				onTouchEnd={(e) => {
					if (isOwnComment && variant === 'mobile') {
						handleTouchEnd();
					}
				}}
				onTouchCancel={(e) => {
					if (isOwnComment && variant === 'mobile') {
						handleTouchEnd();
					}
				}}
			>
				{/* Красная кнопка удаления (показывается при свайпе) */}
				{isOwnComment && (
					<div 
						className="absolute right-0 top-0 bottom-0 flex items-center justify-center z-10"
						style={{
							width: '80px',
							backgroundColor: swipeOffset > 0 ? 'rgba(220, 38, 38, 0.9)' : 'transparent',
							opacity: swipeOffset > 0 ? 1 : 0,
							transform: `translateX(${swipeOffset > 0 ? 0 : 80}px)`,
							transition: swipeOffset === 0 || swipeOffset === MAX_SWIPE 
								? 'opacity 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94), transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94), background-color 0.3s ease' 
								: 'none',
							pointerEvents: swipeOffset >= SWIPE_THRESHOLD ? 'auto' : 'none',
							borderRadius: '0 12px 12px 0',
						}}
						onClick={(e) => {
							e.stopPropagation();
							if (swipeOffset >= SWIPE_THRESHOLD) {
								setShowDeleteDialog(true);
							}
						}}
					>
						{swipeOffset > 0 && (
							<TrashIcon 
								className="w-6 h-6 text-white"
								style={{
									opacity: Math.min(swipeOffset / SWIPE_THRESHOLD, 1),
									transition: swipeOffset === 0 || swipeOffset === MAX_SWIPE ? 'opacity 0.3s ease' : 'none',
								}}
							/>
						)}
					</div>
				)}

			{/* Сам комментарий (сдвигается при свайпе) */}
			<div 
				className="flex gap-3 min-w-0 py-3 relative"
				style={{
					transform: `translateX(-${swipeOffset}px)`,
					transition: swipeOffset === 0 || (touchStartXRef.current === null && swipeOffset === 0) 
						? 'transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94), box-shadow 0.5s ease' 
						: 'none',
					backgroundColor: swipeOffset > 0 ? 'rgba(220, 38, 38, 0.05)' : 'transparent',
					transitionProperty: swipeOffset === 0 ? 'transform, background-color, box-shadow' : 'background-color',
					boxShadow: isNewlyAdded 
						? '0 0 20px rgba(103, 0, 230, 0.6), inset 0 0 20px rgba(103, 0, 230, 0.1)' 
						: 'none',
				}}
				onClick={(e) => {
					// Если комментарий свайпнут и клик не на кнопке удаления - возвращаем назад
					if (swipeOffset >= SWIPE_THRESHOLD && isOwnComment) {
						e.stopPropagation();
						setSwipeOffset(0);
					}
				}}
			>
					<Avatar
						avatarUrl={comment.user?.avatarUrl}
						username={comment.user?.username || 'Anonymous'}
						size="sm"
					/>
					<div className="flex-1 min-w-0">
						<div className="flex items-center gap-2 mb-1.5">
							<span className="font-semibold text-white text-sm">
								{comment.user?.username || 'Anonymous'}
							</span>
							<span className="text-white/50 text-xs">
								{formatDistanceToNow(new Date(comment.createdAt), {
									addSuffix: true,
								})}
							</span>
						</div>
						<p className="text-white/90 text-sm break-words leading-relaxed">{comment.text}</p>
					</div>
				</div>
			</div>

			{/* Диалог подтверждения удаления */}
			<DeleteCommentDialog
				isOpen={showDeleteDialog}
				onConfirm={handleDeleteConfirm}
				onCancel={handleDeleteCancel}
			/>
		</>
	);
}
