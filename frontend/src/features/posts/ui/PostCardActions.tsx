import React from 'react';
import {
	HeartIcon,
	ChatBubbleOvalLeftIcon,
} from '@heroicons/react/24/outline';
import { PostMenu } from './PostMenu';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { PostMedia } from '@/entities/post';

interface PostCardActionsProps {
	postId: string;
	isLiked: boolean;
	likeCount: number;
	isLikeUpdating: boolean;
	commentCount: number;
	isCommentsOpen: boolean;
	isOwnPost: boolean;
	currentMedia?: PostMedia;
	isMuted: boolean;
	isDesktop: boolean;
	onLike: () => void;
	onShare: () => void;
	onCommentsToggle: () => void;
	onToggleMute: (e?: React.MouseEvent) => void;
	onDelete: () => void;
}

export function PostCardActions({
	postId,
	isLiked,
	likeCount,
	isLikeUpdating,
	commentCount,
	isCommentsOpen,
	isOwnPost,
	currentMedia,
	isMuted,
	isDesktop,
	onLike,
	onShare,
	onCommentsToggle,
	onToggleMute,
	onDelete,
}: PostCardActionsProps) {
	const { t } = useTranslation();

	return (
		<div className="absolute bottom-4 right-4 xl:bottom-2 xl:right-auto xl:left-[calc(50%+225px+16px)] z-10">
			<div className="flex flex-col items-end space-y-4">
				<div
					className="relative flex flex-col items-center space-y-4 rounded-2xl p-3 md:bg-[var(--card-bg)] md:border md:border-[var(--border-color)] md:shadow-lg xl:bg-[var(--card-bg)] xl:border xl:border-[var(--border-color)] xl:shadow-lg overflow-hidden"
					style={!isDesktop ? {
						backgroundColor: 'transparent',
						border: '1px solid rgba(255, 255, 255, 0.15)',
						backdropFilter: 'blur(2px)',
						WebkitBackdropFilter: 'blur(2px)',
					} : {}}
				>
					<div className="relative z-10 flex flex-col items-center space-y-4">
						{isOwnPost && (
							<div className="mb-2">
								<PostMenu onDelete={onDelete} isOwnPost={true} />
							</div>
						)}
						<button
							onClick={onLike}
							disabled={isLikeUpdating}
							className={`flex flex-col items-center transition-all duration-200 active:scale-90 ${isLikeUpdating ? 'opacity-70' : ''}`}
							style={{
								color: isLiked 
									? 'rgba(139, 92, 246, 0.9)' 
									: 'var(--text-on-primary)',
							}}
							aria-label={isLiked ? t('posts.like') : t('posts.like')}
						>
							<div
								onMouseDown={(e) => {
									e.currentTarget.style.filter = 'drop-shadow(0 0 20px rgba(103, 0, 230, 0.8))';
								}}
								onMouseUp={(e) => {
									const target = e.currentTarget;
									setTimeout(() => {
										if (target) {
											target.style.filter = isLiked ? 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6))' : 'none';
										}
									}, 1000);
								}}
								onTouchStart={(e) => {
									e.currentTarget.style.filter = 'drop-shadow(0 0 20px rgba(103, 0, 230, 0.8))';
								}}
								onTouchEnd={(e) => {
									const target = e.currentTarget;
									setTimeout(() => {
										if (target) {
											target.style.filter = isLiked ? 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6))' : 'none';
										}
									}, 1000);
								}}
							>
								<HeartIcon 
									className={`w-8 h-8 ${isLiked ? 'fill-current' : ''}`}
									style={{
										filter: isLiked ? 'drop-shadow(0 0 8px rgba(139, 92, 246, 0.6))' : 'none',
										transition: 'filter 0.3s ease',
									}}
								/>
							</div>
							<span className="text-xs mt-1 font-bold">{likeCount}</span>
						</button>

						<button
							onClick={onShare}
							className="flex flex-col items-center text-[var(--text-on-primary)] md:text-[var(--foreground)]"
							aria-label={t('posts.share')}
						>
							<svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path>
							</svg>
						</button>

						<button
							onClick={onCommentsToggle}
							className="flex flex-col items-center text-[var(--text-on-primary)] md:text-[var(--foreground)] transition-all duration-200 active:scale-90"
							aria-label={t('posts.comment')}
						>
							<div
								onMouseDown={(e) => {
									e.currentTarget.style.filter = 'drop-shadow(0 0 20px rgba(103, 0, 230, 0.8))';
								}}
								onMouseUp={(e) => {
									const target = e.currentTarget;
									setTimeout(() => {
										if (target) {
											target.style.filter = 'none';
										}
									}, 1000);
								}}
								onTouchStart={(e) => {
									e.currentTarget.style.filter = 'drop-shadow(0 0 20px rgba(103, 0, 230, 0.8))';
								}}
								onTouchEnd={(e) => {
									const target = e.currentTarget;
									setTimeout(() => {
										if (target) {
											target.style.filter = 'none';
										}
									}, 1000);
								}}
							>
								<ChatBubbleOvalLeftIcon 
									className="w-8 h-8"
									style={{
										transition: 'filter 0.3s ease',
									}}
								/>
							</div>
							<span className="text-xs mt-1 font-bold">{commentCount}</span>
						</button>

						{currentMedia?.type === 'video' && (
							<button
								onClick={(e) => onToggleMute(e)}
								className="relative flex flex-col items-center text-[var(--text-on-primary)] md:text-[var(--foreground)] transition-all duration-200 active:scale-90"
								aria-label={isMuted ? t('common.close') : t('common.close')}
								onMouseDown={(e) => {
									e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
								}}
								onMouseUp={(e) => {
									const target = e.currentTarget;
									setTimeout(() => {
										if (target) {
											target.style.boxShadow = 'none';
										}
									}, 1000);
								}}
								onTouchStart={(e) => {
									e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
								}}
								onTouchEnd={(e) => {
									const target = e.currentTarget;
									setTimeout(() => {
										if (target) {
											target.style.boxShadow = 'none';
										}
									}, 1000);
								}}
							>
								<div className="relative">
									{isMuted ? (
										<>
											<svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
												<path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path>
											</svg>
											<svg className="w-10 h-10 absolute -top-1 -left-1 text-white drop-shadow-[0_0_3px_rgba(0,0,0,0.8)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
												<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
											</svg>
										</>
									) : (
										<svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path>
										</svg>
									)}
								</div>
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
