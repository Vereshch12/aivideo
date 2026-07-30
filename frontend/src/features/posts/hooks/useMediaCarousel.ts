import { useRef, useEffect, useState, useCallback } from 'react';
import { PostMedia } from '@/entities/post';
import { postMediaCache } from '@/shared/utils/postMediaCache';
import { mediaCache } from '@/shared/utils/mediaCache';
import { preloadNextPostVideo } from '@/shared/utils/videoPreloader';

interface UseMediaCarouselOptions {
	media: PostMedia[];
	currentIndex: number;
	postId: string;
	dragOffset?: number;
	isDragging?: boolean;
}

export function useMediaCarousel({
	media,
	currentIndex,
	postId,
	dragOffset = 0,
	isDragging = false,
}: UseMediaCarouselOptions) {
	const containerRef = useRef<HTMLDivElement>(null);
	const mediaRefs = useRef<Map<number, HTMLDivElement>>(new Map());
	
	const [loadedMediaIndices, setLoadedMediaIndices] = useState<Set<number>>(() => {
		return postMediaCache.getLoadedIndices(postId);
	});

	useEffect(() => {
		if (media.length === 0) return;
		
		// Инициализируем пост - загружаем текущее и соседние медиа (±1)
		postMediaCache.initializePost(postId, media.length, 1);
		
		// Не очищаем медиа здесь - это делается в следующем useEffect
		// чтобы не мешать предзагрузке соседних медиа
		const cachedIndices = postMediaCache.getLoadedIndices(postId);
		setLoadedMediaIndices(new Set(cachedIndices));
	}, [postId, media.length]);

	useEffect(() => {
		if (media.length === 0) return;

		// Для текущего поста загружаем текущее медиа и предзагружаем соседние (±1)
		// Это обеспечивает плавную прокрутку в горизонтальной карусели
		if (currentIndex < media.length) {
			// Получаем кэш поста - если поста нет, создаем его через initializePost
			let cachedIndices = postMediaCache.getLoadedIndices(postId);
			if (cachedIndices.size === 0) {
				// Пост еще не инициализирован - инициализируем его
				postMediaCache.initializePost(postId, media.length, 1);
				cachedIndices = postMediaCache.getLoadedIndices(postId);
			}
			
			// Предзагружаем текущее и соседние медиа (±1) ЗАРАНЕЕ
			// Это гарантирует, что медиа готовы к отображению до смены индекса
			const indicesToKeep: number[] = [currentIndex];
			
			// Предыдущее медиа
			if (currentIndex > 0) {
				indicesToKeep.push(currentIndex - 1);
			}
			
			// Следующее медиа
			if (currentIndex < media.length - 1) {
				indicesToKeep.push(currentIndex + 1);
			}
			
			// СНАЧАЛА добавляем индексы в кэш СРАЗУ, чтобы компонент знал что медиа нужно отобразить
			// ПОТОМ предзагружаем медиа
			indicesToKeep.forEach(index => {
				// Добавляем индекс в кэш СРАЗУ, чтобы компонент начал рендерить элемент
				// (даже если медиа еще не загружено, будет показан индикатор загрузки)
				if (!cachedIndices.has(index)) {
					cachedIndices.add(index);
				}
				
				const mediaItem = media[index];
				if (mediaItem?.url) {
					// Если медиа уже загружено, сразу обновляем состояние
					if (mediaCache.isLoaded(mediaItem.url)) {
						// Медиа уже загружено - обновляем состояние сразу
						const updatedIndices = postMediaCache.getLoadedIndices(postId);
						setLoadedMediaIndices(new Set(updatedIndices));
					} else {
						// Предзагружаем медиа
						if (mediaItem.type === 'video') {
							// Предзагружаем видео СРАЗУ
							preloadNextPostVideo(mediaItem.url);
						} else if (mediaItem.type === 'image') {
							// Предзагружаем изображение
							const img = new Image();
							img.src = mediaItem.url;
							img.onload = () => {
								if (mediaItem.url) {
									mediaCache.markAsLoaded(mediaItem.url);
									// Обновляем состояние после загрузки
									const updatedIndices = postMediaCache.getLoadedIndices(postId);
									setLoadedMediaIndices(new Set(updatedIndices));
								}
							};
							img.onerror = () => {
								// В случае ошибки загрузки все равно помечаем как загруженное,
								// чтобы не показывать индикатор загрузки бесконечно
								if (mediaItem.url) {
									mediaCache.markAsLoaded(mediaItem.url);
									const updatedIndices = postMediaCache.getLoadedIndices(postId);
									setLoadedMediaIndices(new Set(updatedIndices));
								}
							};
						}
					}
				}
			});
			
			// Теперь очищаем медиа которые далеко от текущего (больше ±1)
			const indicesToRemove: number[] = [];
			cachedIndices.forEach(cachedIndex => {
				if (Math.abs(cachedIndex - currentIndex) > 1) {
					indicesToRemove.push(cachedIndex);
				}
			});
			indicesToRemove.forEach(idx => cachedIndices.delete(idx));
			
			// Обновляем состояние загруженных индексов СРАЗУ после добавления в кэш
			// чтобы компонент начал рендерить соседние медиа
			const updatedIndices = postMediaCache.getLoadedIndices(postId);
			setLoadedMediaIndices(new Set(updatedIndices));
		}
		
		// Дополнительное обновление через RAF для гарантии
		const rafId = requestAnimationFrame(() => {
			const cachedIndices = postMediaCache.getLoadedIndices(postId);
			setLoadedMediaIndices(new Set(cachedIndices));
		});

		return () => {
			cancelAnimationFrame(rafId);
		};
	}, [currentIndex, media, postId]);

	useEffect(() => {
		let animationFrameId: number;
		
		if (containerRef.current) {
			if (isDragging) {
				containerRef.current.classList.add('is-dragging');
			} else {
				containerRef.current.classList.remove('is-dragging');
			}
		}

		const updatePositions = () => {
			const containerWidth = containerRef.current?.clientWidth || window.innerWidth;
			mediaRefs.current.forEach((element, index) => {
				if (element) {
					const offset = index - currentIndex;
					const baseTranslateX = offset * 100;
					const dragOffsetPercent = containerWidth > 0 ? (-dragOffset / containerWidth) * 100 : 0;
					const totalTranslateX = baseTranslateX + dragOffsetPercent;
					
					element.style.transform = `translate3d(${totalTranslateX}%, 0, 0)`;
					
					if (Math.abs(offset) <= 1) {
						// Медиа в видимой зоне - показываем сразу
						element.style.display = 'flex';
						element.style.visibility = 'visible';
						
						// Во время свайпа делаем соседние медиа видимыми в зависимости от позиции
						const dragProgress = containerWidth > 0 ? Math.abs(dragOffset) / containerWidth : 0;
						const isDraggingMedia = isDragging && Math.abs(dragOffset) > 0;
						
						// Определяем, должно ли это медиа быть видимым во время свайпа
						// dragOffset отрицательный при свайпе вправо (показываем следующее медиа)
						// dragOffset положительный при свайпе влево (показываем предыдущее медиа)
						const isNextMedia = offset === 1; // Следующее медиа
						const isPrevMedia = offset === -1; // Предыдущее медиа
						
						// Определяем, является ли это медиа целевым для текущего направления свайпа
						const isTargetMedia = isDraggingMedia && (
							(dragOffset < 0 && isNextMedia) || // Свайп вправо - показываем следующее
							(dragOffset > 0 && isPrevMedia)    // Свайп влево - показываем предыдущее
						);
						
						// Если это активное медиа
						if (index === currentIndex) {
							// Для активного медиа - уменьшаем opacity во время свайпа, но не до 0
							element.style.transition = isDragging 
								? 'none' 
								: 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
							// Во время свайпа делаем текущее медиа немного прозрачным
							element.style.opacity = isDraggingMedia ? String(Math.max(0.2, 1 - dragProgress)) : '1';
						} else {
							// Для соседних медиа - показываем их во время свайпа
							if (isTargetMedia) {
								// Во время свайпа делаем целевое соседнее медиа видимым
								// Чем дальше свайп, тем больше opacity соседнего медиа
								// Минимальная видимость даже при малом свайпе, чтобы пользователь видел что переключается
								const minOpacity = 0.5; // Увеличиваем минимальную видимость для лучшей видимости
								const targetOpacity = Math.max(minOpacity, Math.min(dragProgress * 0.7 + 0.3, 1));
								element.style.transition = 'none';
								element.style.opacity = String(targetOpacity);
								// Убеждаемся, что элемент видим
								element.style.display = 'flex';
								element.style.visibility = 'visible';
							} else if (isDraggingMedia && (isNextMedia || isPrevMedia)) {
								// Если это соседнее медиа, но не целевое (свайп в другую сторону)
								// Показываем его с минимальной opacity, чтобы было видно что есть еще медиа
								element.style.transition = 'none';
								element.style.opacity = '0.2';
								element.style.display = 'flex';
								element.style.visibility = 'visible';
							} else {
								// Когда не свайпаем - скрываем соседние медиа
								element.style.transition = isDragging 
									? 'none' 
									: 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.4s ease-out';
								element.style.opacity = '0';
								// Но оставляем элемент в DOM для быстрого показа при свайпе
								element.style.display = 'flex';
								element.style.visibility = 'visible';
							}
						}
						
						element.style.zIndex = index === currentIndex ? '10' : (isTargetMedia ? '9' : (isDraggingMedia && (isNextMedia || isPrevMedia) ? '6' : '5'));
						element.style.pointerEvents = index === currentIndex ? 'auto' : 'none';
					} else {
						element.style.display = 'none';
						element.style.opacity = '0';
						element.style.zIndex = '0';
						element.style.pointerEvents = 'none';
						element.style.visibility = 'hidden';
						
						const video = element.querySelector('video');
						if (video && !video.paused) {
							video.pause();
						}
					}
				}
			});
		};

		animationFrameId = requestAnimationFrame(updatePositions);

		return () => {
			if (animationFrameId) {
				cancelAnimationFrame(animationFrameId);
			}
		};
	}, [currentIndex, postId, dragOffset, isDragging]);

	const setMediaRef = useCallback((index: number, el: HTMLDivElement | null) => {
		if (el) {
			mediaRefs.current.set(index, el);
			const offset = index - currentIndex;
			const baseTranslateX = offset * 100;
			el.style.transform = `translate3d(${baseTranslateX}%, 0, 0)`;
			// Убираем transition при инициализации, чтобы установить начальное состояние без анимации
			el.style.transition = 'none';
			if (Math.abs(offset) > 1) {
				el.style.display = 'none';
				el.style.opacity = '0';
				el.style.zIndex = '0';
				el.style.visibility = 'hidden';
			} else {
				el.style.display = 'flex';
				// Устанавливаем opacity сразу при создании элемента без transition, чтобы избежать моргания
				el.style.opacity = index === currentIndex ? '1' : '0';
				el.style.zIndex = index === currentIndex ? '10' : '5';
				el.style.visibility = 'visible';
				// Восстанавливаем transition после установки начального состояния
				requestAnimationFrame(() => {
					if (mediaRefs.current.get(index) === el) {
						el.style.transition = index === currentIndex 
							? 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94)'
							: 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.4s ease-out';
					}
				});
			}
		} else {
			mediaRefs.current.delete(index);
		}
	}, [currentIndex]);

	return {
		containerRef,
		loadedMediaIndices,
		setMediaRef,
	};
}
