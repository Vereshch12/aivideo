import { Post } from '@/entities/post';
import { useEffect, useRef, useState } from 'react';
import { usePostStore } from './usePostStore';
import { analyticsService } from '@/shared/analytics/analyticsService';
import { mediaCache } from '@/shared/utils/mediaCache';

interface UsePostSwipeOptions {
	posts: Post[];
	currentPostIndex: number;
	nextPost: () => void;
	prevPost: () => void;
	setCurrentPost: (index: number) => void;
	feedType?: 'media' | 'prompts' | 'scenarios';
}

export function usePostSwipe({ posts, currentPostIndex, nextPost, prevPost, setCurrentPost, feedType = 'media' }: UsePostSwipeOptions) {
	const [isCommentsOpen, setIsCommentsOpen] = useState(false);
	const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
	const [isMuted, setIsMuted] = useState(true);
	const preloadVideoElementsRef = useRef<HTMLVideoElement[]>([]);

	// Закрываем комментарии при переключении публикаций
	useEffect(() => {
		setIsCommentsOpen(false);
		setCommentsPostId(null);
		
		// Сбрасываем флаг начальной загрузки после первого изменения поста
		if (isInitialLoadRef.current && currentPostIndex > 0) {
			isInitialLoadRef.current = false;
			lastTrackedPostIndexRef.current = currentPostIndex; // Устанавливаем текущий индекс как отслеженный
		}
		
		// Очищаем предзагруженные video элементы при смене поста
		preloadVideoElementsRef.current.forEach(video => {
			if (video.parentNode) {
				video.parentNode.removeChild(video);
			}
		});
		preloadVideoElementsRef.current = [];
		
		// При переключении поста СНАЧАЛА ставим ВСЕ видео на паузу и muted, затем запускаем только активное
		const currentPost = posts[currentPostIndex];
		if (currentPost && containerRef.current) {
			const currentPostId = currentPost.id.toString();
			const feedContainer = containerRef.current;

			// НЕМЕДЛЕННО ставим ВСЕ видео на паузу и muted при изменении индекса
			const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
			for (const video of allVideos) {
				// Определяем, является ли видео активным по индексу поста
				const videoPostId = video.getAttribute('data-post-id');
				const videoPostItem = video.closest('.feed-post-item');
				
				// Проверяем индекс поста в DOM
				let isVideoActive = false;
				if (videoPostItem && feedContainer) {
					const itemIndex = Array.from(feedContainer.children).indexOf(videoPostItem as Element);
					isVideoActive = itemIndex === currentPostIndex && videoPostId === currentPostId;
				} else {
					isVideoActive = videoPostId === currentPostId;
				}

				if (!isVideoActive) {
					// ВСЕ неактивные видео должны быть muted, на паузе и с currentTime = 0
					video.muted = true;
					video.pause();
					video.currentTime = 0;
					// Дополнительно останавливаем загрузку
					if (video.readyState > 0) {
						video.load();
					}
				}
			}

      // Проверяем и исправляем через короткое время (оптимизировано)
      // Используем requestAnimationFrame для более плавной работы и уменьшаем частоту проверок
      let checkCount = 0;
      const maxChecks = 3; // Уменьшено для оптимизации
      const checkDelay = 150; // Увеличено с 50 до 150мс для снижения нагрузки
      
      const checkVideos = () => {
        if (checkCount >= maxChecks) return;
        checkCount++;
        
        requestAnimationFrame(() => {
          const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
          for (const video of allVideos) {
            const isInSearchViewer = video.closest('[data-search-feed-viewer]');
            
            // Пропускаем видео из SearchFeedViewer - они управляются отдельно
            if (isInSearchViewer) {
              continue;
            }
            
            const videoPostId = video.getAttribute('data-post-id');
            const videoPostItem = video.closest('.feed-post-item');
            
            let isVideoActive = false;
            if (videoPostItem && feedContainer) {
              const itemIndex = Array.from(feedContainer.children).indexOf(videoPostItem as Element);
              isVideoActive = itemIndex === currentPostIndex && videoPostId === currentPostId;
            } else {
              isVideoActive = videoPostId === currentPostId;
            }

            if (!isVideoActive) {
              // Агрессивно останавливаем неактивные видео
              video.muted = true;
              video.pause();
              video.currentTime = 0;
            }
          }
          
          // Продолжаем проверки
          if (checkCount < maxChecks) {
            setTimeout(checkVideos, checkDelay);
          }
        });
      };
      
      // Начинаем проверки
      setTimeout(checkVideos, checkDelay);

			// Финальная проверка через большее время
			setTimeout(() => {
				const allVideosFinal = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
				for (const video of allVideosFinal) {
					const videoPostId = video.getAttribute('data-post-id');
					const videoPostItem = video.closest('.feed-post-item');
					
					let isVideoActive = false;
					if (videoPostItem && feedContainer) {
						const itemIndex = Array.from(feedContainer.children).indexOf(videoPostItem as Element);
						isVideoActive = itemIndex === currentPostIndex && videoPostId === currentPostId;
					} else {
						isVideoActive = videoPostId === currentPostId;
					}

					if (!isVideoActive) {
						video.muted = true;
						video.pause();
						video.currentTime = 0;
					}
				}
			}, 200);
		}
	}, [currentPostIndex, posts]);

	const scrollContainerRef = useRef<HTMLDivElement>(null);
	const wheelTimeoutRef = useRef<NodeJS.Timeout | null>(null);
	const isScrollingRef = useRef(false);
	const isProcessingScrollRef = useRef(false);
	const lastScrollTimeRef = useRef(0);
	const scrollDebounceRef = useRef<NodeJS.Timeout | null>(null);
	
	// Дебаунс для трекинга свайпов - отправляем только при реальном изменении поста
	const lastTrackedPostIndexRef = useRef<number>(-1);
	const swipeTrackTimeoutRef = useRef<NodeJS.Timeout | null>(null);
	const isInitialLoadRef = useRef<boolean>(true);
	const lastSwipeTimeRef = useRef<number>(0);
	const MIN_SWIPE_INTERVAL_MS = 5000; // Минимум 5 секунд между событиями - РАДИКАЛЬНОЕ УВЕЛИЧЕНИЕ
	const TRACKING_DISABLED = true; // ВРЕМЕННО ОТКЛЮЧАЕМ ТРЕКИНГ ПОЛНОСТЬЮ

	// Убираем всю логику автоматической прокрутки для промтов/сценариев - используем обычный скролл браузера

	// Обработка wheel для медиа-фида
	useEffect(() => {
		if (feedType !== 'media') return;

		const THRESHOLD = 100; // Уменьшено для более чувствительной прокрутки
		const RESET_DELAY = 200; // Уменьшено для более быстрой реакции
		const BLOCK_DURATION = 400; // Уменьшено для более плавной прокрутки

		const wheelDeltaRef = { current: 0 } as { current: number };
		const wheelResetTimeout = { current: null as number | null };
		const blockTimeout = { current: null as number | null };

		const handleKeyDown = (e: KeyboardEvent) => {
			// Игнорируем, если пользователь вводит текст
			if (
				e.target instanceof HTMLInputElement ||
				e.target instanceof HTMLTextAreaElement
			) {
				return;
			}

			// Проверяем isSinglePost через store
			const { isSinglePost } = usePostStore.getState();
			if (isSinglePost) {
				return; // Не обрабатываем клавиши если показываем только один пост
			}

			if (e.key === 'ArrowDown' || e.key === 'PageDown') {
				e.preventDefault();
				nextPost();
				// ТРЕКИНГ ОТКЛЮЧЕН ДЛЯ KEYBOARD NAVIGATION
			} else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
				// Проверяем isNavigatedViaLink через store
				const { isNavigatedViaLink, currentPostIndex } = usePostStore.getState();
				// Если переход был по ссылке и мы на первом посте - не позволяем листать вверх
				if (isNavigatedViaLink && currentPostIndex === 0) {
					return; // Не позволяем листать вверх при переходе по ссылке
				}
				e.preventDefault();
				prevPost();
				// ТРЕКИНГ ОТКЛЮЧЕН ДЛЯ KEYBOARD NAVIGATION
			}
		};

		const handleWheel = (e: WheelEvent) => {
			// Предотвращаем стандартный скролл только для медиа-фида
			e.preventDefault();

			// Игнорируем горизонтальный скролл
			if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
				return;
			}

			// Защита от слишком частых переключений
			if (isScrollingRef.current) {
				return;
			}

			wheelDeltaRef.current += e.deltaY;

			// Очищаем предыдущий таймаут
			if (wheelTimeoutRef.current) {
				clearTimeout(wheelTimeoutRef.current);
			}
			wheelResetTimeout.current = window.setTimeout(() => {
				wheelDeltaRef.current = 0;
				wheelResetTimeout.current = null;
			}, RESET_DELAY);

			if (Math.abs(wheelDeltaRef.current) < THRESHOLD) return;

			const directionDown = wheelDeltaRef.current > 0;
			wheelDeltaRef.current = 0;
			if (wheelResetTimeout.current) {
				clearTimeout(wheelResetTimeout.current);
				wheelResetTimeout.current = null;
			}

			isScrollingRef.current = true;
			if (blockTimeout.current) {
				clearTimeout(blockTimeout.current);
			}
			blockTimeout.current = window.setTimeout(() => {
				isScrollingRef.current = false;
				blockTimeout.current = null;
			}, BLOCK_DURATION);

			// вызываем переход (без трекинга для wheel - слишком частые события)
			// Трекинг только для touch swipe и keyboard navigation
			if (directionDown) {
				nextPost();
			} else {
				// Проверяем isNavigatedViaLink через store перед листанием вверх
				const { isNavigatedViaLink, currentPostIndex } = usePostStore.getState();
				// Если переход был по ссылке и мы на первом посте - не позволяем листать вверх
				if (isNavigatedViaLink && currentPostIndex === 0) {
					return; // Не позволяем листать вверх при переходе по ссылке
				}
				prevPost();
			}
		};

		const target = containerRef.current ?? window;
		// слушаем колёсико на контейнере (если доступен), иначе на window
		target.addEventListener('wheel', handleWheel as EventListener, {
			passive: false,
		});
		window.addEventListener('keydown', handleKeyDown);

		return () => {
			target.removeEventListener('wheel', handleWheel as EventListener);
			window.removeEventListener('keydown', handleKeyDown);
			if (wheelResetTimeout.current) clearTimeout(wheelResetTimeout.current);
			if (blockTimeout.current) clearTimeout(blockTimeout.current);
		};
	}, [feedType, nextPost, prevPost]);

	const openCommentsFor = (postId: string | null) => {
		setCommentsPostId(postId);
		setIsCommentsOpen(Boolean(postId));
	};

	const closeComments = () => {
		setIsCommentsOpen(false);
		setTimeout(() => setCommentsPostId(null), 300);
	};

	const touchStartY = useRef(0);
	const touchEndY = useRef(0);
	const touchStartTime = useRef(0);
	const isTouching = useRef(false);
	const lastSwipeTime = useRef(0);
	const dragOffset = useRef(0); // Смещение во время драга
	const isDragging = useRef(false);
	const containerHeight = useRef(0); // Высота контейнера для расчета процентов
	const SWIPE_THRESHOLD = 80; // Минимальное расстояние для свайпа
	const SWIPE_VELOCITY_THRESHOLD = 0.3; // Минимальная скорость для свайпа (px/ms)
	const MIN_SWIPE_INTERVAL = 300; // Минимальный интервал между свайпами (мс)
	const SNAP_THRESHOLD = 0.3; // Порог для снэпа (30% высоты экрана)

	// Состояние для drag offset (для реактивного обновления)
	const [dragOffsetState, setDragOffsetState] = useState(0);
	const [isDraggingState, setIsDraggingState] = useState(false);

	const touchStartX = useRef(0); // Добавляем для определения направления
	const swipeDirection = useRef<'vertical' | 'horizontal' | null>(null); // Направление свайпа

	const handleTouchStart = (e: React.TouchEvent) => {
		// Блокируем свайп если панель комментариев открыта
		if (isCommentsOpen) {
			return;
		}
		
		// Игнорируем если уже идет свайп
		const now = Date.now();
		if (now - lastSwipeTime.current < MIN_SWIPE_INTERVAL) {
			return;
		}

		// Проверяем, не начался ли pull-to-refresh (touch начинается близко к верху экрана)
		const touchY = e.touches[0].clientY;
		// Если touch начинается в верхних 100px и движется вниз, это может быть pull-to-refresh
		// В таком случае не обрабатываем свайп между постами
		const target = e.target as HTMLElement;
		const isNearTop = touchY < 150;
		
		if (isNearTop) {
			// Проверяем, есть ли pull-to-refresh индикатор (значит идет pull-to-refresh)
			const pullIndicator = document.querySelector('[class*="pull"]') || 
				document.querySelector('[style*="translateY"]');
			if (pullIndicator) {
				isTouching.current = false;
				return;
			}
		}

		isTouching.current = true;
		touchStartY.current = e.touches[0].clientY;
		touchStartX.current = e.touches[0].clientX;
		touchStartTime.current = now;
		touchEndY.current = touchStartY.current;
		dragOffset.current = 0;
		setDragOffsetState(0);
		swipeDirection.current = null; // Сбрасываем направление

		// Получаем высоту контейнера для расчета процентов
		if (containerRef.current) {
			containerHeight.current = containerRef.current.clientHeight || window.innerHeight;
		}

		// При начале свайпа принудительно загружаем видео следующего и предыдущего поста
		// Это обходит ограничения Safari на iOS
		const nextPostData = posts[currentPostIndex + 1];
		const prevPostData = posts[currentPostIndex - 1];
		
		// Очищаем старые предзагруженные элементы
		preloadVideoElementsRef.current.forEach(video => {
			if (video.parentNode) {
				video.parentNode.removeChild(video);
			}
		});
		preloadVideoElementsRef.current = [];
		
		// Загружаем видео следующего поста
		if (nextPostData?.media?.[0]?.url && nextPostData.media[0].type === 'video') {
			const videoUrl = nextPostData.media[0].url;
			// Проверяем кэш - если видео уже загружено, не загружаем снова
			const isAlreadyLoaded = typeof window !== 'undefined' && 
				(document.querySelector(`video[data-post-id="${nextPostData.id}"][data-media-index="0"]`) as HTMLVideoElement)?.readyState > 0;
			
			if (!isAlreadyLoaded) {
				// Находим или создаем video элемент для следующего поста
				const nextPostVideo = document.querySelector(`video[data-post-id="${nextPostData.id}"][data-media-index="0"]`) as HTMLVideoElement;
				if (nextPostVideo && nextPostVideo.readyState === 0) {
					// Принудительно вызываем load() при начале свайпа только если видео не загружено
					nextPostVideo.load();
				} else {
					// Проверяем кэш перед созданием нового элемента
					if (!mediaCache.isLoaded(videoUrl)) {
						// Создаем скрытый video элемент для предзагрузки
						const video = document.createElement('video');
				video.setAttribute('data-post-id', nextPostData.id);
				video.setAttribute('data-media-index', '0');
				video.preload = 'auto';
				video.muted = true;
				video.playsInline = true;
				video.style.position = 'absolute';
				video.style.visibility = 'hidden';
				video.style.width = '1px';
				video.style.height = '1px';
				video.style.opacity = '0';
				video.style.pointerEvents = 'none';
				video.style.top = '-9999px';
				
				// Для Safari используем хак с #t=0.001
				const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
				const videoUrlWithHack = isIOS && !videoUrl.includes('#t=') ? `${videoUrl}#t=0.001` : videoUrl;
				
				const source = document.createElement('source');
				source.src = videoUrlWithHack;
				source.type = 'video/mp4';
				video.appendChild(source);
				
						document.body.appendChild(video);
						video.load();
						preloadVideoElementsRef.current.push(video);
					}
				}
			}
		}
		
		// Загружаем видео предыдущего поста
		if (prevPostData?.media?.[0]?.url && prevPostData.media[0].type === 'video') {
			const videoUrl = prevPostData.media[0].url;
			// Проверяем кэш - если видео уже загружено, не загружаем снова
			const isAlreadyLoaded = typeof window !== 'undefined' && 
				(document.querySelector(`video[data-post-id="${prevPostData.id}"][data-media-index="0"]`) as HTMLVideoElement)?.readyState > 0;
			
			if (!isAlreadyLoaded) {
				const prevPostVideo = document.querySelector(`video[data-post-id="${prevPostData.id}"][data-media-index="0"]`) as HTMLVideoElement;
				if (prevPostVideo && prevPostVideo.readyState === 0) {
					prevPostVideo.load();
				} else {
					// Проверяем кэш перед созданием нового элемента
					if (!mediaCache.isLoaded(videoUrl)) {
						const video = document.createElement('video');
				video.setAttribute('data-post-id', prevPostData.id);
				video.setAttribute('data-media-index', '0');
				video.preload = 'auto';
				video.muted = true;
				video.playsInline = true;
				video.style.position = 'absolute';
				video.style.visibility = 'hidden';
				video.style.width = '1px';
				video.style.height = '1px';
				video.style.opacity = '0';
				video.style.pointerEvents = 'none';
				video.style.top = '-9999px';
				
				const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
				const videoUrlWithHack = isIOS && !videoUrl.includes('#t=') ? `${videoUrl}#t=0.001` : videoUrl;
				
				const source = document.createElement('source');
				source.src = videoUrlWithHack;
				source.type = 'video/mp4';
				video.appendChild(source);
				
						document.body.appendChild(video);
						video.load();
						preloadVideoElementsRef.current.push(video);
					}
				}
			}
		}
	};

	const handleTouchMove = (e: React.TouchEvent) => {
		// Блокируем свайп если панель комментариев открыта
		if (isCommentsOpen) {
			isTouching.current = false;
			return;
		}
		
		if (!isTouching.current) return;
		
		const currentY = e.touches[0].clientY;
		const currentX = e.touches[0].clientX;
		touchEndY.current = currentY;
		
		const deltaY = Math.abs(touchStartY.current - currentY);
		const deltaX = Math.abs(touchStartX.current - currentX);
		
		// Определяем направление свайпа только если еще не определено
		if (swipeDirection.current === null) {
			// Минимальное расстояние для определения направления
			const MIN_DELTA = 10;
			if (deltaY > MIN_DELTA || deltaX > MIN_DELTA) {
				if (deltaY > deltaX * 1.5) {
					// Вертикальное движение преобладает
					swipeDirection.current = 'vertical';
					isDragging.current = true;
					setIsDraggingState(true);
				} else if (deltaX > deltaY * 1.5) {
					// Горизонтальное движение преобладает - не обрабатываем здесь
					swipeDirection.current = 'horizontal';
					isTouching.current = false;
					return;
				}
			}
		}
		
		// Обрабатываем только вертикальный свайп
		if (swipeDirection.current !== 'vertical' || !isDragging.current) return;
		
		// Вычисляем смещение относительно начальной позиции
		// diff положительный когда палец движется вверх, отрицательный когда вниз
		let diff = touchStartY.current - currentY;
		
		// Инвертируем знак, чтобы пост следовал за пальцем
		// Когда палец движется вниз (diff < 0), пост должен двигаться вниз (положительный dragOffset)
		let dragOffsetValue = -diff;
		
		// Добавляем сопротивление при перетаскивании за границы
		// Если пытаемся свайпнуть вверх (diff > 0, dragOffsetValue < 0) и мы на первом посте
		if (dragOffsetValue < 0 && currentPostIndex === 0) {
			// Применяем сопротивление (уменьшаем смещение)
			dragOffsetValue = dragOffsetValue * 0.3;
		}
		// Если пытаемся свайпнуть вниз (diff < 0, dragOffsetValue > 0) и мы на последнем посте
		if (dragOffsetValue > 0 && currentPostIndex >= posts.length - 1) {
			// Применяем сопротивление (уменьшаем смещение)
			dragOffsetValue = dragOffsetValue * 0.3;
		}
		
		dragOffset.current = dragOffsetValue;
		setDragOffsetState(dragOffsetValue);
	};

	const handleTouchEnd = () => {
		// Блокируем свайп если панель комментариев открыта
		if (isCommentsOpen) {
			isTouching.current = false;
			return;
		}
		
		if (!isTouching.current) return;
		
		// Если свайп был горизонтальным, не обрабатываем
		if (swipeDirection.current === 'horizontal') {
			isTouching.current = false;
			isDragging.current = false;
			setIsDraggingState(false);
			dragOffset.current = 0;
			setDragOffsetState(0);
			swipeDirection.current = null;
			touchStartY.current = 0;
			touchEndY.current = 0;
			return;
		}

		// Обрабатываем только вертикальный свайп
		if (swipeDirection.current !== 'vertical') {
			isTouching.current = false;
			isDragging.current = false;
			setIsDraggingState(false);
			dragOffset.current = 0;
			setDragOffsetState(0);
			swipeDirection.current = null;
			touchStartY.current = 0;
			touchEndY.current = 0;
			return;
		}
		
		const now = Date.now();
		const diff = touchStartY.current - touchEndY.current;
		const timeDiff = now - touchStartTime.current;
		const velocity = Math.abs(diff) / Math.max(timeDiff, 1);

		// Вычисляем процент смещения от высоты экрана
		const dragPercent = Math.abs(dragOffset.current) / containerHeight.current;

		// Определяем, нужно ли переключать пост
		// Учитываем расстояние, скорость и процент смещения
		const shouldSwipe = 
			Math.abs(diff) > SWIPE_THRESHOLD || 
			(Math.abs(diff) > 30 && velocity > SWIPE_VELOCITY_THRESHOLD) ||
			dragPercent > SNAP_THRESHOLD;

		if (shouldSwipe) {
			// Проверяем isSinglePost перед свайпом
			const { isSinglePost } = usePostStore.getState();
			if (isSinglePost) {
				// Не обрабатываем свайп если показываем только один пост
				isTouching.current = false;
				isDragging.current = false;
				setIsDraggingState(false);
				dragOffset.current = 0;
				setDragOffsetState(0);
				swipeDirection.current = null;
				touchStartY.current = 0;
				touchEndY.current = 0;
				return;
			}

			// Защита от слишком частых свайпов
			if (now - lastSwipeTime.current < MIN_SWIPE_INTERVAL) {
				isTouching.current = false;
				isDragging.current = false;
				setIsDraggingState(false);
				dragOffset.current = 0;
				setDragOffsetState(0);
				swipeDirection.current = null;
				touchStartY.current = 0;
				touchEndY.current = 0;
				return;
			}

			lastSwipeTime.current = now;

			if (diff > 0) {
				// Swipe down - next post
				nextPost();
			} else {
				// Swipe up - previous post
				// Проверяем isNavigatedViaLink через store перед листанием вверх
				const { isNavigatedViaLink, currentPostIndex } = usePostStore.getState();
				// Если переход был по ссылке и мы на первом посте - не позволяем листать вверх
				if (isNavigatedViaLink && currentPostIndex === 0) {
					// Не позволяем листать вверх при переходе по ссылке
					isTouching.current = false;
					isDragging.current = false;
					setIsDraggingState(false);
					dragOffset.current = 0;
					setDragOffsetState(0);
					swipeDirection.current = null;
					touchStartY.current = 0;
					touchEndY.current = 0;
					return;
				}
				prevPost();
			}
		}

		// Сбрасываем drag offset с анимацией
		isDragging.current = false;
		setIsDraggingState(false);
		dragOffset.current = 0;
		setDragOffsetState(0);
		swipeDirection.current = null;
		isTouching.current = false;
		touchStartY.current = 0;
		touchEndY.current = 0;
	};

	const handleSwipe = (direction: 'up' | 'down') => {
		// Проверяем isSinglePost перед свайпом
		const { isSinglePost, isNavigatedViaLink, currentPostIndex } = usePostStore.getState();
		if (isSinglePost) {
			return; // Не обрабатываем свайп если показываем только один пост
		}

		// Проверяем минимальный интервал между свайпами
		const now = Date.now();
		if (now - lastSwipeTimeRef.current < MIN_SWIPE_INTERVAL_MS) {
			return; // Игнорируем слишком частые свайпы
		}
		lastSwipeTimeRef.current = now;

		// Не отправляем события при начальной загрузке
		if (isInitialLoadRef.current) {
			if (direction === 'down') {
				nextPost();
			} else {
				if (isNavigatedViaLink && currentPostIndex === 0) {
					return;
				}
				prevPost();
			}
			return;
		}

		if (direction === 'down') {
			nextPost();
		} else {
			// Проверяем isNavigatedViaLink перед листанием вверх
			// Если переход был по ссылке и мы на первом посте - не позволяем листать вверх
			if (isNavigatedViaLink && currentPostIndex === 0) {
				return; // Не позволяем листать вверх при переходе по ссылке
			}
			prevPost();
		}

		// ТРЕКИНГ ПОЛНОСТЬЮ ОТКЛЮЧЕН - слишком много запросов
		// Если нужно будет включить обратно, раскомментируйте код ниже и установите TRACKING_DISABLED = false
		if (TRACKING_DISABLED) {
			return;
		}

		// Трекинг свайпа в analytics - только после реального изменения поста
		// Очищаем предыдущий таймаут
		if (swipeTrackTimeoutRef.current) {
			clearTimeout(swipeTrackTimeoutRef.current);
		}

		// Отправляем событие только если индекс действительно изменился и через задержку
		// Увеличена задержка до 3 секунд для гарантии одного события на свайп
		swipeTrackTimeoutRef.current = setTimeout(() => {
			const newIndex = usePostStore.getState().currentPostIndex;
			// Строгая проверка: отправляем только если индекс действительно изменился
			// и прошло достаточно времени с последнего события
			if (newIndex !== lastTrackedPostIndexRef.current && 
				newIndex >= 0 && 
				newIndex < posts.length &&
				(Date.now() - lastSwipeTimeRef.current >= MIN_SWIPE_INTERVAL_MS - 1000)) { // Дополнительная проверка времени
				lastTrackedPostIndexRef.current = newIndex;
				const currentPost = posts[newIndex];
				if (currentPost) {
					analyticsService.track({
						event_type: 'post_view',
						event_category: 'view',
						post_id: currentPost.id.toString(),
						properties: {
							action: 'swipe',
							direction: direction,
							post_index: newIndex,
						},
					});
				}
			}
		}, 3000); // Увеличена задержка до 3 секунд - гарантируем одно событие на свайп
	};

	const containerRef = useRef<HTMLDivElement>(null);

	const toggleMute = () => {
		setIsMuted(prev => !prev);
	};

	// Очистка таймаутов при размонтировании
	useEffect(() => {
		return () => {
			if (swipeTrackTimeoutRef.current) {
				clearTimeout(swipeTrackTimeoutRef.current);
			}
		};
	}, []);

  return {
		isCommentsOpen,
		commentsPostId,
		isMuted,
		containerRef,
		scrollContainerRef,
		openCommentsFor,
		closeComments,
		handleTouchStart,
		handleTouchMove,
		handleTouchEnd,
		handleSwipe,
		toggleMute,
		dragOffset: dragOffsetState, // Возвращаем текущее смещение для применения в transform
		isDragging: isDraggingState,
	};
}
