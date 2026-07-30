import { PostMedia } from '@/entities/post';
import { PostVideoPlayer } from './PostVideoPlayer';
import { mediaCache } from '@/shared/utils/mediaCache';
import { useMediaCarousel } from '../hooks/useMediaCarousel';

interface PostMediaCarouselProps {
	media: PostMedia[];
	currentIndex: number;
	postId: string;
	isMuted: boolean;
	autoPlay: boolean;
	dragOffset?: number;
	isDragging?: boolean;
	isDraggingAny?: boolean;
	onMuteChange?: (muted: boolean) => void;
}

export function PostMediaCarousel({
	media,
	currentIndex,
	postId,
	isMuted,
	autoPlay,
	dragOffset = 0,
	isDragging = false,
	isDraggingAny = false,
	onMuteChange,
}: PostMediaCarouselProps) {
	const {
		containerRef,
		loadedMediaIndices,
		setMediaRef,
	} = useMediaCarousel({
		media,
		currentIndex,
		postId,
		dragOffset,
		isDragging,
	});

	if (!media || media.length === 0) {
		return (
			<div className="w-full h-full bg-black flex items-center justify-center">
				<p className="text-white">No media available</p>
			</div>
		);
	}

	return (
		<div
			ref={containerRef}
			className="relative w-full h-full post-media-carousel"
			style={{
				position: 'relative',
				width: '100%',
				height: '100%',
				overflow: 'hidden',
			}}
		>
		{media.map((mediaItem, index) => {
			const isLoaded = loadedMediaIndices.has(index);
			const isActive = index === currentIndex;
			const isNext = index === currentIndex + 1;
			const isPrev = index === currentIndex - 1;
			// Рендерим медиа для текущего, следующего и предыдущего индекса
			// Это позволяет видеть следующее медиа во время свайпа
			const shouldRender = isActive || isNext || isPrev;

			if (!shouldRender) {
				return null;
			}

			// Если медиа еще не загружено, показываем индикатор загрузки или черный фон
			// Важно: даже незагруженные медиа должны быть видны во время свайпа
			if (!isLoaded) {
				return (
					<div
						key={`${postId}-media-loading-${index}`}
						ref={(el) => setMediaRef(index, el)}
						className="absolute inset-0 w-full h-full flex items-center justify-center bg-black post-media-item"
						style={{
							willChange: 'transform, opacity',
							zIndex: isActive ? 10 : (isNext || isPrev ? 6 : 5),
							// Убеждаемся, что элемент видим даже если медиа не загружено
							display: 'flex',
							visibility: 'visible',
						}}
					>
						<div className="flex items-center justify-center">
							<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white opacity-50"></div>
						</div>
					</div>
				);
			}

			return (
				<div
					key={`${postId}-media-container-${index}`}
					ref={(el) => setMediaRef(index, el)}
					className="absolute inset-0 w-full h-full flex items-center justify-center post-media-item"
					style={{
						willChange: 'transform, opacity',
					}}
				>
					{mediaItem.type === 'video' ? (
						<PostVideoPlayer
							key={`${postId}-video-${mediaItem.id || index}`}
							media={mediaItem}
							muted={isMuted}
							autoPlay={isActive && autoPlay}
							isDragging={isDraggingAny}
							onMuteChange={onMuteChange}
						/>
					) : (
						<img
							src={mediaItem.url || ''}
							alt={`Media ${index + 1}`}
							className="w-full h-full object-contain"
							loading="eager"
							style={{
								aspectRatio: mediaItem.width && mediaItem.height
									? `${mediaItem.width} / ${mediaItem.height}`
									: '9/16',
								minHeight: '100%',
								maxHeight: '100%',
							}}
							onLoad={() => {
								if (mediaItem.url) {
									mediaCache.markAsLoaded(mediaItem.url);
								}
							}}
						/>
					)}
				</div>
			);
		})}
		</div>
	);
}
