'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Post } from '@/entities/post';
import { PostCard } from './PostCard';
import { PromptCard } from './PromptCard';
import { ScenarioCard } from './ScenarioCard';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '@/shared/ui/button/button';
import { CommentsPanel } from '@/features/comments';
import { usersService } from '@/entities/user';
import { cleanupOldPosts } from '@/shared/utils/postsCleanup';
import { postMediaCache } from '@/shared/utils/postMediaCache';
import { useProfileUrlSync } from '../hooks/useProfileUrlSync';

interface ProfileFeedViewerProps {
  posts: Post[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
  username: string;
  onPostChange?: (index: number) => void;
}

export function ProfileFeedViewer({
  posts: initialPosts,
  initialIndex,
  isOpen,
  onClose,
  username,
  onPostChange
}: ProfileFeedViewerProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isMuted, setIsMuted] = useState(true);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);

  const closeComments = () => {
    setIsCommentsOpen(false);
    setCommentsPostId(null);
  };
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialPosts.length >= 20); // Предполагаем, что есть еще, если загрузили 20+
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);
  const touchStartX = useRef(0);
  const touchEndY = useRef(0);
  const lastSwipeTime = useRef(0);
  const MIN_SWIPE_INTERVAL = 300;
  const dragOffset = useRef(0);
  const isDragging = useRef(false);
  const containerHeight = useRef(0);
  const swipeDirection = useRef<'vertical' | 'horizontal' | null>(null);
  const [dragOffsetState, setDragOffsetState] = useState(0);
  const SWIPE_THRESHOLD = 80;
  const SWIPE_VELOCITY_THRESHOLD = 0.3;
  const SNAP_THRESHOLD = 0.3;

  // Добавляем refs для wheel скролла
  const wheelTimeoutRef = useRef<number | null>(null);
  const isScrollingRef = useRef(false);
  const currentIndexRef = useRef(currentIndex);
  const postsLengthRef = useRef(posts.length);

  // Обновляем refs при изменении значений
  useEffect(() => {
    currentIndexRef.current = currentIndex;
    postsLengthRef.current = posts.length;
  }, [currentIndex, posts.length]);

  // Функция для строгой фильтрации постов без медиа
  const filterPostsWithMedia = (postsToFilter: Post[]): Post[] => {
    return postsToFilter.filter(post => {
      // Для media постов требуем наличие медиа с валидным URL
      if (!post.postType || post.postType === 'media') {
        const hasValidMedia = post.media && post.media.length > 0 && 
          post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
        if (!hasValidMedia) {
          console.warn('⚠️ Filtering out post without valid media:', { postId: post.id, postType: post.postType });
        }
        return hasValidMedia;
      }
      // Для prompt и scenario медиа не требуется
      return true;
    });
  };

  useEffect(() => {
    if (isOpen) {
      // Убеждаемся что посты переданы и не пустые
      if (initialPosts && initialPosts.length > 0) {
        // Посты уже отфильтрованы в page.tsx, но делаем дополнительную проверку для безопасности
        const filteredPosts = filterPostsWithMedia(initialPosts);
        
        if (filteredPosts.length === 0) {
          // Нет постов с медиа, пытаемся загрузить
          loadInitialPosts();
          return;
        }
        
        // Используем переданный initialIndex - посты уже отфильтрованы в page.tsx
        // Но проверяем что индекс валиден после фильтрации
        let validIndex = Math.max(0, Math.min(initialIndex, filteredPosts.length - 1));
        
        // Важно: если посты были отфильтрованы в ProfileFeedViewer и порядок изменился,
        // нужно найти правильный индекс нужного поста
        // Определяем ID нужного поста из URL
        const currentPathname = typeof window !== 'undefined' ? window.location.pathname : '';
        const postIdMatch = currentPathname.match(/\/profile\/[^/]+\/(\d+)/);
        if (postIdMatch && postIdMatch[1]) {
          const targetPostId = postIdMatch[1];
          const correctIndex = filteredPosts.findIndex(p => String(p.id) === targetPostId);
          if (correctIndex >= 0) {
            validIndex = correctIndex;
          }
        }
        
        // Очищаем старые посты если превышен лимит
        // cleanupOldPosts сохраняет правильный индекс поста
        const { posts: cleanedPosts, newIndex } = cleanupOldPosts(filteredPosts, validIndex);
        
        // Дополнительная проверка: убеждаемся что нужный пост все еще на правильной позиции
        let finalIndex = Math.max(0, Math.min(newIndex, cleanedPosts.length - 1));
        if (postIdMatch && postIdMatch[1]) {
          const targetPostId = postIdMatch[1];
          const correctIndexAfterCleanup = cleanedPosts.findIndex(p => String(p.id) === targetPostId);
          if (correctIndexAfterCleanup >= 0 && correctIndexAfterCleanup !== finalIndex) {
            // Если индекс не совпадает - используем правильный
            finalIndex = correctIndexAfterCleanup;
          }
        }
        
        setCurrentIndex(finalIndex);
        setPosts(cleanedPosts);
        setHasMore(cleanedPosts.length >= 8); // Проверяем есть ли еще посты
        
        // URL будет обновлен через useProfileUrlSync на основе finalIndex
      } else {
        // Если постов нет, пытаемся загрузить
        loadInitialPosts();
      }
      setIsCommentsOpen(false);
      setCommentsPostId(null);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, initialIndex, username, initialPosts]);

  const loadInitialPosts = async () => {
    try {
      // Загружаем посты для возможности листания подряд медиа пользователя
      const response = await usersService.getProfilePosts(username, 8, undefined, 'media');
      if (response.success && response.posts && response.posts.length > 0) {
        // Строго фильтруем посты без медиа (для media типа) - дополнительная проверка
        const filteredPosts = filterPostsWithMedia(response.posts);
        
        if (filteredPosts.length === 0) {
          return; // Нет постов с медиа
        }
        
        const postIndex = initialPosts && initialPosts.length > 0
          ? filteredPosts.findIndex(p => p.id === initialPosts[0]?.id)
          : 0;
        
        // Очищаем старые посты если превышен лимит
        const finalIndex = postIndex >= 0 ? postIndex : 0;
        const { posts: cleanedPosts, newIndex } = cleanupOldPosts(filteredPosts, finalIndex);
        
        // Убеждаемся, что индекс валиден после очистки
        const validIndex = Math.max(0, Math.min(newIndex, cleanedPosts.length - 1));
        
        setPosts(cleanedPosts);
        setCurrentIndex(validIndex);
        setHasMore(response.hasMore ?? false); // Проверяем есть ли еще посты
        
        // НЕ обновляем URL здесь - это сделает useProfileUrlSync на основе validIndex
      }
    } catch (error) {
      console.error('ProfileFeedViewer: Error loading initial posts:', error);
    }
  };

  // Ленивая загрузка: загружаем следующую порцию когда приближаемся к концу
  useEffect(() => {
    if (!isOpen || posts.length === 0) return;

    const remainingPosts = posts.length - currentIndex - 1;
    if (remainingPosts <= 3 && hasMore && !isLoadingMore) {
      loadMorePosts();
    }
  }, [currentIndex, posts.length, hasMore, isLoadingMore, isOpen]);

  // Очищаем медиа для постов, которые далеко от текущего (экономия памяти)
  useEffect(() => {
    if (!isOpen || posts.length === 0) return;
    
    // Очищаем медиа для постов вне диапазона текущего ± 2 поста
    const postIds = posts.map(p => p.id);
    postMediaCache.cleanupPostsFarFromCurrent(postIds, 2);
  }, [currentIndex, posts, isOpen]);

  // Синхронизируем URL при изменении поста в профиле
  useProfileUrlSync(posts, currentIndex, username, isOpen);

  const loadMorePosts = async () => {
    if (isLoadingMore || !hasMore) return;

    setIsLoadingMore(true);
    try {
      // Используем cursor-based пагинацию
      const lastPost = posts[posts.length - 1];
      const cursor = lastPost ? parseInt(String(lastPost.id)) : undefined;
      
      // Загружаем следующую порцию по 8 постов для возможности листания подряд
      const response = await usersService.getProfilePosts(username, 8, cursor, 'media');
      
      if (response.success && response.posts) {
        // Строго фильтруем посты без медиа (для media типа) - дополнительная проверка
        const filteredPosts = filterPostsWithMedia(response.posts);
        
        if (filteredPosts.length > 0) {
          // Добавляем новые посты к существующим
          const newPosts = [...posts, ...filteredPosts];
          
          // Дополнительно фильтруем весь список перед очисткой
          const allFiltered = filterPostsWithMedia(newPosts);
          
          // Очищаем старые посты если превышен лимит
          const { posts: cleanedPosts, newIndex } = cleanupOldPosts(allFiltered, currentIndex);
          
          setPosts(cleanedPosts);
          setCurrentIndex(newIndex);
          setHasMore(response.hasMore ?? false);
        } else {
          setHasMore(false);
        }
      } else {
        setHasMore(false);
      }
    } catch (error) {
      console.error('Error loading more posts:', error);
      setHasMore(false);
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Закрываем комментарии при переключении постов
  useEffect(() => {
    setIsCommentsOpen(false);
    setCommentsPostId(null);
  }, [currentIndex]);

  // При переключении поста СНАЧАЛА ставим ВСЕ видео на паузу и muted, затем запускаем только активное
  useEffect(() => {
    if (posts.length === 0 || !containerRef.current) return;

    const currentPost = posts[currentIndex];
    if (!currentPost) return;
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
        isVideoActive = itemIndex === currentIndex && videoPostId === currentPostId;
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

    // Проверяем и исправляем через короткое время с интервалом
    const checkInterval = setInterval(() => {
      if (!feedContainer) {
        clearInterval(checkInterval);
        return;
      }
      
      const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
      for (const video of allVideos) {
        const videoPostId = video.getAttribute('data-post-id');
        const videoPostItem = video.closest('.feed-post-item');
        
        let isVideoActive = false;
        if (videoPostItem && feedContainer) {
          const itemIndex = Array.from(feedContainer.children).indexOf(videoPostItem as Element);
          isVideoActive = itemIndex === currentIndex && videoPostId === currentPostId;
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
    }, 50);

    // Останавливаем проверку через 500мс
    setTimeout(() => {
      clearInterval(checkInterval);
    }, 500);

    // Финальная проверка через большее время
    setTimeout(() => {
      if (!feedContainer) return;
      
      const allVideosFinal = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
      for (const video of allVideosFinal) {
        const videoPostId = video.getAttribute('data-post-id');
        const videoPostItem = video.closest('.feed-post-item');
        
        let isVideoActive = false;
        if (videoPostItem && feedContainer) {
          const itemIndex = Array.from(feedContainer.children).indexOf(videoPostItem as Element);
          isVideoActive = itemIndex === currentIndex && videoPostId === currentPostId;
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

    return () => {
      clearInterval(checkInterval);
    };
  }, [currentIndex, posts]);

  useEffect(() => {
    onPostChange?.(currentIndex);
  }, [currentIndex, onPostChange]);

  const handleSwipe = (direction: 'up' | 'down') => {
    const now = Date.now();
    if (now - lastSwipeTime.current < MIN_SWIPE_INTERVAL) {
      return;
    }
    lastSwipeTime.current = now;

    if (direction === 'down') {
      if (currentIndex < posts.length - 1) {
        const newIndex = currentIndex + 1;
        
        // Очищаем старые посты после переключения (если нужно)
        const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(posts, newIndex);
        
        setPosts(cleanedPosts);
        setCurrentIndex(adjustedIndex);
      }
    } else {
      if (currentIndex > 0) {
        const newIndex = currentIndex - 1;
        
        // Очищаем старые посты после переключения (если нужно)
        const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(posts, newIndex);
        
        setPosts(cleanedPosts);
        setCurrentIndex(adjustedIndex);
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const now = Date.now();
    if (now - lastSwipeTime.current < MIN_SWIPE_INTERVAL) {
      return;
    }

    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
    dragOffset.current = 0;
    setDragOffsetState(0);
    swipeDirection.current = null;

    // Получаем высоту контейнера
    if (containerRef.current) {
      containerHeight.current = containerRef.current.clientHeight || window.innerHeight;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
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
        } else if (deltaX > deltaY * 1.5) {
          // Горизонтальное движение преобладает - не обрабатываем здесь
          swipeDirection.current = 'horizontal';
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
    if (dragOffsetValue < 0 && currentIndex === 0) {
      dragOffsetValue = dragOffsetValue * 0.3;
    }
    // Если пытаемся свайпнуть вниз (diff < 0, dragOffsetValue > 0) и мы на последнем посте
    if (dragOffsetValue > 0 && currentIndex >= posts.length - 1) {
      dragOffsetValue = dragOffsetValue * 0.3;
    }
    
    dragOffset.current = dragOffsetValue;
    setDragOffsetState(dragOffsetValue);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    // Если свайп был горизонтальным, не обрабатываем
    if (swipeDirection.current === 'horizontal') {
      isDragging.current = false;
      dragOffset.current = 0;
      setDragOffsetState(0);
      swipeDirection.current = null;
      touchStartY.current = 0;
      touchEndY.current = 0;
      return;
    }

    // Обрабатываем только вертикальный свайп
    if (swipeDirection.current !== 'vertical' || !isDragging.current) {
      isDragging.current = false;
      dragOffset.current = 0;
      setDragOffsetState(0);
      swipeDirection.current = null;
      touchStartY.current = 0;
      touchEndY.current = 0;
      return;
    }

    const now = Date.now();
    const diff = touchStartY.current - touchEndY.current;
    const timeDiff = now - (lastSwipeTime.current || now);
    const velocity = Math.abs(diff) / Math.max(timeDiff, 1);

    // Вычисляем процент смещения от высоты экрана
    const dragPercent = Math.abs(dragOffset.current) / containerHeight.current;

    // Определяем, нужно ли переключать пост
    const shouldSwipe = 
      Math.abs(diff) > SWIPE_THRESHOLD || 
      (Math.abs(diff) > 30 && velocity > SWIPE_VELOCITY_THRESHOLD) ||
      dragPercent > SNAP_THRESHOLD;

    if (shouldSwipe && Math.abs(diff) > 50) {
      if (diff > 0) {
        handleSwipe('down');
      } else {
        handleSwipe('up');
      }
      lastSwipeTime.current = now;
    }

    // Сбрасываем drag offset с анимацией
    isDragging.current = false;
    dragOffset.current = 0;
    setDragOffsetState(0);
    swipeDirection.current = null;
    touchStartY.current = 0;
    touchEndY.current = 0;
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      handleSwipe('down');
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      handleSwipe('up');
    }
  };

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, currentIndex, posts.length]);

  // Добавляем обработку wheel события для скролла в модалке (как в usePostSwipe)
  useEffect(() => {
    if (!isOpen) return; // Только когда модалка открыта

    const THRESHOLD = 100;
    const RESET_DELAY = 200;
    const BLOCK_DURATION = 400;

    const wheelDeltaRef = { current: 0 } as { current: number };
    const wheelResetTimeout = { current: null as number | null };
    const blockTimeout = { current: null as number | null };

    const handleWheel = (e: WheelEvent) => {
      // Предотвращаем стандартный скролл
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
      wheelTimeoutRef.current = window.setTimeout(() => {
        wheelDeltaRef.current = 0;
      }, RESET_DELAY);

      if (Math.abs(wheelDeltaRef.current) < THRESHOLD) return;

      const directionDown = wheelDeltaRef.current > 0;
      wheelDeltaRef.current = 0;
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
        wheelTimeoutRef.current = null;
      }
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

      // Переключаем посты используя refs для актуальных значений
      if (directionDown) {
        if (currentIndexRef.current < postsLengthRef.current - 1) {
          const newIndex = currentIndexRef.current + 1;
          // Очищаем старые посты после переключения (если нужно)
          setPosts(currentPosts => {
            const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(currentPosts, newIndex);
            setCurrentIndex(adjustedIndex);
            return cleanedPosts;
          });
        }
      } else {
        if (currentIndexRef.current > 0) {
          const newIndex = currentIndexRef.current - 1;
          // Очищаем старые посты после переключения (если нужно)
          setPosts(currentPosts => {
            const { posts: cleanedPosts, newIndex: adjustedIndex } = cleanupOldPosts(currentPosts, newIndex);
            setCurrentIndex(adjustedIndex);
            return cleanedPosts;
          });
        }
      }
    };

    const target = containerRef.current ?? window;
    target.addEventListener('wheel', handleWheel as EventListener, {
      passive: false,
    });

    return () => {
      target.removeEventListener('wheel', handleWheel as EventListener);
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
        wheelTimeoutRef.current = null;
      }
      if (wheelResetTimeout.current) {
        clearTimeout(wheelResetTimeout.current);
        wheelResetTimeout.current = null;
      }
      if (blockTimeout.current) {
        clearTimeout(blockTimeout.current);
        blockTimeout.current = null;
      }
    };
  }, [isOpen]); // Только isOpen в зависимостях!

  if (!isOpen) {
    return null;
  }

  // Если постов нет, показываем сообщение
  if (posts.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
        <div className="text-center p-6">
          <p className="text-white text-lg mb-4">No posts available</p>
          <Button
            variant="secondary"
            onClick={onClose}
            className="bg-black/50 backdrop-blur-sm border border-white/20 text-white hover:bg-black/70"
          >
            Close
          </Button>
        </div>
      </div>
    );
  }

  // Функции для открытия/закрытия комментариев как в feed
  const openCommentsFor = (postId: string) => {
    setIsCommentsOpen(true);
    setCommentsPostId(postId);
  };

  const handleDelete = (postId: string) => {
    // Удаляем пост из списка
    const postIndex = posts.findIndex(p => p.id === postId);
    if (postIndex === -1) return;

    const newPosts = posts.filter(p => p.id !== postId);
    let newIndex = currentIndex;

    // Если удалили текущий пост, переходим на предыдущий или следующий
    if (postIndex === currentIndex) {
      if (newPosts.length === 0) {
        // Если постов не осталось, закрываем вьювер
        onClose();
        return;
      } else if (postIndex > 0) {
        newIndex = postIndex - 1;
      } else {
        newIndex = 0;
      }
    } else if (postIndex < currentIndex) {
      // Если удалили пост перед текущим, уменьшаем индекс
      newIndex = currentIndex - 1;
    }

    setPosts(newPosts);
    setCurrentIndex(newIndex);
    onPostChange?.(newIndex);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--background)] overflow-x-hidden md:overflow-x-visible md:overflow-y-hidden pb-16 md:pb-0 feed-page-container xl:bg-transparent md:left-32"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        touchAction: 'pan-y',
        WebkitOverflowScrolling: 'touch',
        position: 'fixed', // Переопределяем CSS !important
      }}
      data-no-pull-refresh
    >
      {/* Кнопка закрытия - справа от sidebar на десктопе */}
      <div className="fixed top-4 left-4 md:left-[280px] z-[100]">
        <Button
          variant="secondary"
          onClick={onClose}
          className="bg-black/50 backdrop-blur-sm border border-white/20 text-white hover:bg-black/70"
        >
          <XMarkIcon className="w-5 h-5" />
        </Button>
      </div>

      {/* Контейнер с постами - центрирован относительно всего экрана */}
      <div
        className={`relative w-full md:w-[450px] md:absolute md:left-1/2 md:-translate-x-1/2 overflow-hidden md:overflow-visible transition-all duration-300 feed-container ${isCommentsOpen ? 'xl:-translate-x-[240px]' : ''} xl:bg-transparent`}
      >
        <div
          ref={containerRef}
          data-video-container
          style={{
            transform: `translateY(calc(-${currentIndex * 100}% + ${dragOffsetState}px))`,
            transition: isDragging.current ? 'none' : 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
            willChange: isDragging.current ? 'transform' : 'auto',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            height: '100%',
            width: '100%',
          }}
        >
          {/* Основные публикации - рендерим все для правильной структуры DOM и transform */}
          {/* СТРОГАЯ ФИЛЬТРАЦИЯ: Не рендерим посты без медиа вообще */}
          {posts
            .filter(post => {
              // Строгая проверка перед рендерингом - не рендерим посты без медиа
              if (!post.postType || post.postType === 'media') {
                const hasValidMedia = post.media && post.media.length > 0 && 
                  post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
                if (!hasValidMedia) {
                  console.error('❌ CRITICAL: Post without media passed to ProfileFeedViewer render (should be filtered earlier):', { postId: post.id });
                  return false; // НЕ РЕНДЕРИМ
                }
              }
              return true;
            })
            .map((post, index) => {
              const postType = post.postType || 'media';
              
              // Для промтов и сценариев используем соответствующие компоненты
              if (postType === 'prompt') {
                return (
                  <div key={post.id} className="relative w-full feed-post-item flex items-center justify-center p-4">
                    <PromptCard 
                      post={post} 
                      onLike={async (postId) => {
                        // Обновление лайков происходит через PromptCard
                      }}
                      onCommentsToggle={(isOpen) => {
                        if (isOpen) {
                          openCommentsFor(post.id);
                        } else {
                          closeComments();
                        }
                      }}
                      isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
                      onDelete={handleDelete}
                    />
                  </div>
                );
              }
              
              if (postType === 'scenario') {
                return (
                  <div key={post.id} className="relative w-full feed-post-item flex items-center justify-center p-4">
                    <ScenarioCard 
                      post={post} 
                      onLike={async (postId) => {
                        // Обновление лайков происходит через ScenarioCard
                      }}
                      onCommentsToggle={(isOpen) => {
                        if (isOpen) {
                          openCommentsFor(post.id);
                        } else {
                          closeComments();
                        }
                      }}
                      isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
                      onDelete={handleDelete}
                    />
                  </div>
                );
              }
              
              // Для медиа-постов проверяем наличие медиа
              const hasValidMedia = post.media && post.media.length > 0 && 
                post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
              if (!hasValidMedia) {
                console.error('❌ CRITICAL: PostCard should not be rendered for post without media:', { postId: post.id });
                return null; // Возвращаем null вместо PostCard
              }
              
              return (
            <div
              key={post.id}
              className="relative w-full feed-post-item"
            >
              <PostCard
                post={post}
                index={index}
                onSwipe={handleSwipe}
                currentPostIndex={currentIndex}
                onToggleMute={() => setIsMuted(!isMuted)}
                isMuted={isMuted}
                isDraggingVertical={isDragging.current}
                onCommentsToggle={async (isOpen) => {
                  if (isOpen) {
                    openCommentsFor(post.id);
                  } else {
                    closeComments();
                  }
                }}
                isCommentsOpen={isCommentsOpen && commentsPostId === post.id}
                onDelete={handleDelete}
              />
            </div>
            );
            })
            .filter(item => item !== null)}
        </div>
        
        {/* Tablet CommentsPanel - ВНУТРИ feed-container для правильного позиционирования относительно видео - как в feed */}
        {commentsPostId && (
          <div className="hidden md:flex xl:hidden absolute inset-0 z-50 items-end justify-center pointer-events-none">
            <div className="relative w-full h-full">
              <CommentsPanel
                postId={commentsPostId}
                isOpen={isCommentsOpen && !!commentsPostId}
                onClose={closeComments}
              />
            </div>
          </div>
        )}
      </div>

      {/* Comments Panel - на уровне feed-page-container для mobile и desktop - как в feed */}
      {commentsPostId && (
        <CommentsPanel
          postId={commentsPostId}
          isOpen={isCommentsOpen && !!commentsPostId}
          onClose={closeComments}
        />
      )}

      {/* Индикатор загрузки */}
      {isLoadingMore && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50">
          <div className="bg-black/50 backdrop-blur-sm rounded-full px-4 py-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
          </div>
        </div>
      )}
    </div>
  );
}

