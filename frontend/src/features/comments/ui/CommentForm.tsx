import React, { useRef, useEffect, useState } from 'react';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { commentsService } from '@/entities/comment';
import toast from 'react-hot-toast';
import { PaperAirplaneIcon } from '@heroicons/react/24/solid';

interface CommentFormProps {
	postId: string | number;
	newComment: string;
	setNewComment: (value: string) => void;
	isSubmitting: boolean;
	setIsSubmitting: (value: boolean) => void;
	onCommentAdded: (comment: any) => void;
	onCommentAddedCallback?: () => void;
	isOpen: boolean;
}

export function CommentForm({
	postId,
	newComment,
	setNewComment,
	isSubmitting,
	setIsSubmitting,
	onCommentAdded,
	onCommentAddedCallback,
	isOpen,
}: CommentFormProps) {
	const { t } = useTranslation();
	const { user } = useAuthStore();
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const [textareaHeight, setTextareaHeight] = useState(40);

	// Автоматически изменяем высоту textarea при вводе текста
	useEffect(() => {
		if (textareaRef.current) {
			textareaRef.current.style.height = 'auto';
			const scrollHeight = textareaRef.current.scrollHeight;
			const minHeight = 40;
			const maxHeight = 120;
			const newHeight = Math.min(Math.max(scrollHeight, minHeight), maxHeight);
			setTextareaHeight(newHeight);
			textareaRef.current.style.height = `${newHeight}px`;
		}
	}, [newComment]);

	useEffect(() => {
		if (isOpen && textareaRef.current) {
			setTimeout(() => {
				textareaRef.current?.focus();
			}, 100);
		}
	}, [isOpen]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!newComment.trim() || isSubmitting) return;

		if (!user) {
			toast.error(t('auth.signInToAccount'));
			if (typeof window !== 'undefined') {
				window.location.href = '/login';
			}
			return;
		}

		setIsSubmitting(true);
		try {
			const comment = await commentsService.addComment(postId, newComment.trim());
			onCommentAdded(comment);
			setNewComment('');
			onCommentAddedCallback?.();
		} catch (error: any) {
			console.error('Error adding comment:', error);
			toast.error(error.response?.data?.error || t('comments.post'));
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<form onSubmit={handleSubmit} className="flex gap-2 items-center" 
			onTouchStart={(e) => e.stopPropagation()}
			onTouchMove={(e) => e.stopPropagation()}
			onTouchEnd={(e) => e.stopPropagation()}
			onTouchCancel={(e) => e.stopPropagation()}
		>
			<textarea
				id="comment-textarea"
				ref={textareaRef}
				value={newComment}
				onChange={(e) => setNewComment(e.target.value)}
				placeholder={t('comments.addComment')}
				className="flex-1 px-3 py-2 rounded-2xl resize-none focus:outline-none text-white placeholder-white/50 text-sm leading-relaxed transition-all duration-200 scrollbar-hide"
				style={{
					height: `${Math.max(40, textareaHeight)}px`,
					minHeight: '40px',
					maxHeight: '120px',
					backgroundColor: 'transparent',
					border: '1px solid rgba(103, 0, 230, 0.4)',
					backdropFilter: 'blur(2px)',
					WebkitBackdropFilter: 'blur(2px)',
					boxShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.1)',
					overflowY: 'auto',
					scrollbarWidth: 'none',
					msOverflowStyle: 'none',
					touchAction: 'auto',
				}}
				onTouchStart={(e) => e.stopPropagation()}
				onTouchMove={(e) => e.stopPropagation()}
				onTouchEnd={(e) => e.stopPropagation()}
				onTouchCancel={(e) => e.stopPropagation()}
				onFocus={(e) => {
					e.target.style.borderColor = 'rgba(103, 0, 230, 0.6)';
					e.target.style.boxShadow = '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)';
				}}
				onBlur={(e) => {
					e.target.style.borderColor = 'rgba(103, 0, 230, 0.4)';
					e.target.style.boxShadow = '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)';
				}}
				rows={1}
				maxLength={1000}
				disabled={isSubmitting}
			/>
			<button
				type="submit"
				disabled={!newComment.trim() || isSubmitting}
				className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-2xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 active:scale-95 disabled:hover:scale-100"
				style={{
					touchAction: 'manipulation',
					backgroundColor: 'transparent',
					border: '1px solid rgba(103, 0, 230, 0.4)',
					backdropFilter: 'blur(2px)',
					WebkitBackdropFilter: 'blur(2px)',
					boxShadow: '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)',
				}}
				onMouseEnter={(e) => {
					if (!e.currentTarget.disabled) {
						e.currentTarget.style.borderColor = 'rgba(103, 0, 230, 0.6)';
						e.currentTarget.style.boxShadow = '0 4px 12px rgba(103, 0, 230, 0.3), inset 0 1px 2px rgba(103, 0, 230, 0.15)';
					}
				}}
				onMouseLeave={(e) => {
					e.currentTarget.style.borderColor = 'rgba(103, 0, 230, 0.4)';
					e.currentTarget.style.boxShadow = '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)';
				}}
			>
				<PaperAirplaneIcon className="w-5 h-5 text-white" />
			</button>
		</form>
	);
}
