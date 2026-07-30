import React, { useEffect, useState } from 'react';
import { PostMedia } from '@/entities/post';
import { HeartIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { PostMediaCarousel } from './PostMediaCarousel';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface PostCardMediaProps {
	media: PostMedia[];
	currentMediaIndex: number;
	postId: string;
	isMuted: boolean;
	autoPlay: boolean;
	dragOffset: number;
	isDragging: boolean;
	isDraggingVertical: boolean;
	shouldLoadMedia: boolean;
	videoAnimationClass: string;
	showDoubleTapHeart: boolean;
	onDoubleTap: () => void;
	onPrevMedia: (e?: React.MouseEvent) => void;
	onNextMedia: (e?: React.MouseEvent) => void;
	mediaRef: React.RefObject<HTMLElement | null> | React.MutableRefObject<HTMLElement | null>;
	onMuteChange?: (muted: boolean) => void;
}

function PostCardPlaceholder({ media, caption }: { media: PostMedia; caption?: string }) {
	return (
		<div className="relative w-full h-full bg-black flex items-center justify-center" style={{ aspectRatio: '9/16', minHeight: '100%' }}>
			<div className="text-center p-4" style={{ minHeight: '80px' }}>
				<p className="text-white mb-2">Media not found</p>
				{caption && <p className="text-white text-sm opacity-75">{caption}</p>}
			</div>
		</div>
	);
}

export function PostCardMedia({
	media,
	currentMediaIndex,
	postId,
	isMuted,
	autoPlay,
	dragOffset,
	isDragging,
	isDraggingVertical,
	shouldLoadMedia,
	videoAnimationClass,
	showDoubleTapHeart,
	onDoubleTap,
	onPrevMedia,
	onNextMedia,
	mediaRef,
	onMuteChange,
}: PostCardMediaProps) {
	const { t } = useTranslation();
	const hasMultipleMedia = media.length > 1;
	const currentMedia = media[currentMediaIndex];
	const [closeProgress, setCloseProgress] = useState(0);

	// Читаем CSS переменную для динамического изменения размера видео при drag плашки комментариев
	useEffect(() => {
		const updateCloseProgress = () => {
			if (typeof window !== 'undefined') {
				const progress = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--comments-close-progress') || '0');
				setCloseProgress(progress);
			}
		};

		// Обновляем при изменении CSS переменной
		const interval = setInterval(updateCloseProgress, 16); // ~60fps
		updateCloseProgress();

		return () => clearInterval(interval);
	}, []);

	if (!currentMedia) {
		return (
			<div className="relative w-full h-full bg-black flex items-center justify-center" style={{ aspectRatio: '9/16', minHeight: '100%' }}>
				<div className="text-center p-4" style={{ minHeight: '80px' }}>
					<p className="text-white mb-2">Media not found</p>
					<p className="text-white text-sm opacity-75">Index: {currentMediaIndex} / {media.length}</p>
				</div>
			</div>
		);
	}

	// Вычисляем scale и translateY на основе прогресса закрытия плашки комментариев
	// При закрытии из half (closeProgress 0-1): scale меняется с 0.45 до 1, translateY с -35% до 0
	const baseScale = 0.45;
	const targetScale = 1;
	const baseTranslateY = -35;
	const targetTranslateY = 0;
	
	const currentScale = baseScale + (targetScale - baseScale) * (1 - closeProgress);
	const currentTranslateY = baseTranslateY + (targetTranslateY - baseTranslateY) * (1 - closeProgress);
	const currentBorderRadius = closeProgress * 24; // От 24px до 0px

	const dynamicTransform = closeProgress > 0 && !videoAnimationClass
		? `translate3d(0, ${currentTranslateY}%, 0) scale(${currentScale})`
		: undefined;

	// Отключаем transition во время drag комментариев для плавного следования за пальцем
	const isDraggingComments = isDraggingVertical && closeProgress > 0 && closeProgress < 1;
	const shouldUseTransition = !isDraggingComments && (videoAnimationClass || closeProgress === 0 || closeProgress === 1);

	return (
		<>
			<div
				ref={mediaRef as React.RefObject<HTMLDivElement>}
				className={`absolute inset-0 bg-black flex items-center justify-center overflow-hidden z-0 ${videoAnimationClass}`}
				style={{
					width: '100%',
					height: '100%',
					transformOrigin: 'center center',
					transform: dynamicTransform,
					WebkitTransform: dynamicTransform,
					borderRadius: closeProgress > 0 && !videoAnimationClass ? `${currentBorderRadius}px` : undefined,
					transition: shouldUseTransition
						? (videoAnimationClass ? 'none' : 'transform 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94), border-radius 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)')
						: 'none', // Во время drag не используем transition - видео следит за пальцем в реальном времени
					willChange: isDraggingComments ? 'transform' : 'auto',
					backfaceVisibility: 'hidden',
					WebkitBackfaceVisibility: 'hidden',
				}}
				onClick={onDoubleTap}
			>
				{showDoubleTapHeart && (
					<div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
						<div className="animate-[heartBeat_0.8s_ease-out]">
							<HeartIcon className="w-24 h-24 text-[var(--primary-500)] fill-current drop-shadow-lg" />
						</div>
					</div>
				)}
				{shouldLoadMedia ? (
					<PostMediaCarousel
						media={media}
						currentIndex={currentMediaIndex}
						postId={postId}
						isMuted={isMuted}
						autoPlay={autoPlay}
						dragOffset={dragOffset}
						isDragging={isDragging}
						isDraggingAny={isDragging || isDraggingVertical}
						onMuteChange={onMuteChange}
					/>
				) : (
					<PostCardPlaceholder media={currentMedia} caption={undefined} />
				)}
			</div>

			{hasMultipleMedia && (
				<>
					{currentMediaIndex > 0 && (
						<button
							onClick={onPrevMedia}
							className="hidden md:flex absolute -left-14 top-1/2 -translate-y-1/2 z-20 bg-[var(--card-bg)] hover:bg-[var(--border-color)] border border-[var(--border-color)] rounded-full p-2 transition-colors items-center justify-center"
							aria-label={t('posts.previousMedia')}
						>
							<ChevronLeftIcon className="w-6 h-6 text-[var(--foreground)]" />
						</button>
					)}
					{currentMediaIndex < media.length - 1 && (
						<button
							onClick={onNextMedia}
							className="hidden md:flex absolute -right-14 top-1/2 -translate-y-1/2 z-20 bg-[var(--card-bg)] hover:bg-[var(--border-color)] border border-[var(--border-color)] rounded-full p-2 transition-colors items-center justify-center"
							aria-label={t('posts.nextMedia')}
						>
							<ChevronRightIcon className="w-6 h-6 text-[var(--foreground)]" />
						</button>
					)}
					<div className="absolute top-16 md:top-4 left-1/2 -translate-x-1/2 z-20 flex gap-1">
						{media.map((_, idx) => (
							<div
								key={idx}
								className={`h-1 rounded-full transition-all ${
									idx === currentMediaIndex ? 'bg-white w-8' : 'bg-white/50 w-1'
								}`}
							/>
						))}
					</div>
				</>
			)}
		</>
	);
}
