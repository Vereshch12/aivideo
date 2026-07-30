'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Post } from '@/entities/post';
import { PostCard } from '@/features/posts/ui/PostCard';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { CommentsPanel } from '@/features/comments';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useRouter } from 'next/navigation';

interface SearchFeedViewerProps {
  posts: Post[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onLoadMore?: () => Promise<void>;
  hasMore?: boolean;
  isLoadingMore?: boolean;
}

export function SearchFeedViewer({
  posts: initialPosts,
  initialIndex,
  isOpen,
  onClose,
  onLoadMore,
  hasMore = false,
  isLoadingMore = false,
}: SearchFeedViewerProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const { balance } = usePointsStore();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isMuted, setIsMuted] = useState(false); // ЖЕСТКО включаем звук при открытии SearchFeedViewer
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [isClosing, setIsClosing] = useState(false);
  const [isOpening, setIsOpening] = useState(true);
  const [demoBalance] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('demo_balance');
        if (stored !== null && stored !== '') {
          const parsed = parseFloat(stored);
          if (!isNaN(parsed) && isFinite(parsed)) {
            return parsed;
          }
        }
      } catch {}
    }
    return 50;
  });

  useEffect(() => {
    if (isOpen) {
      setIsOpening(true);
      // Reset opening animation after it completes
      const timer = setTimeout(() => {
        setIsOpening(false);
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setIsOpening(false);
    }
  }, [isOpen]);

  const displayBalance = isAuthenticated 
    ? (typeof balance === 'number' && Number.isFinite(balance) ? balance : 0)
    : (typeof demoBalance === 'number' && Number.isFinite(demoBalance) ? demoBalance : 50);

  const closeComments = () => {
    setIsCommentsOpen(false);
    setCommentsPostId(null);
  };

  const openCommentsFor = (postId: string | number) => {
    setCommentsPostId(String(postId));
    setIsCommentsOpen(true);
  };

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

  // Update posts when initialPosts change
  useEffect(() => {
    if (isOpen && initialPosts.length > 0) {
      setPosts(initialPosts);
    }
  }, [initialPosts, isOpen]);

  // Filter posts with valid media - must be before other hooks that use validPosts
  const validPosts = posts.filter(post => {
    if (!post.postType || post.postType === 'media') {
      return post.media && post.media.length > 0 && 
        post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
    }
    return true;
  });

  // Handle browser back/forward navigation
  useEffect(() => {
    if (!isOpen || isClosing || validPosts.length === 0) return;

    const handlePopState = (e: PopStateEvent) => {
      const path = window.location.pathname;
      const postIdMatch = path.match(/^\/feed\/(\d+)$/);
      
      if (postIdMatch) {
        const postId = postIdMatch[1];
        const postIndex = validPosts.findIndex(p => String(p.id) === postId);
        
        if (postIndex >= 0) {
          // Temporarily set ref to prevent URL update when syncing from popstate
          const savedLastPostId = lastPostIdRef.current;
          lastPostIdRef.current = postId;
          setCurrentIndex(postIndex);
          // Restore after state update
          setTimeout(() => {
            lastPostIdRef.current = savedLastPostId;
          }, 100);
        } else {
          // Post not found in current results - close viewer
          handleClose();
        }
      } else {
        // Navigated away from feed - close viewer
        handleClose();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isOpen, isClosing, validPosts]);

  // Reset index when initialIndex changes
  useEffect(() => {
    if (isOpen && validPosts.length > 0) {
      const validIndex = Math.min(initialIndex, validPosts.length - 1);
      setCurrentIndex(validIndex);
    }
  }, [initialIndex, isOpen, validPosts.length]);

  // При открытии SearchFeedViewer ЖЕСТКО отключаем звук всех видео из главной ленты
  // и включаем звук только для активного видео из SearchFeedViewer
  useEffect(() => {
    if (isOpen && validPosts.length > 0) {
      // Немедленно отключаем звук всех видео из главной ленты
      requestAnimationFrame(() => {
        const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
        for (const video of allVideos) {
          const isInSearchViewer = video.closest('[data-search-feed-viewer]');
          
          if (!isInSearchViewer) {
            // Видео из главной ленты - ЖЕСТКО отключаем звук и ставим на паузу
            video.muted = true;
            video.pause();
          }
        }
      });
      
      // Небольшая задержка чтобы DOM успел обновиться для SearchFeedViewer
      setTimeout(() => {
        const currentPost = validPosts[currentIndex];
        if (!currentPost) return;
        const currentPostId = currentPost.id.toString();
        
        const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
        for (const video of allVideos) {
          const isInSearchViewer = video.closest('[data-search-feed-viewer]');
          const videoPostId = video.getAttribute('data-post-id');
          
          if (!isInSearchViewer) {
            // Видео из главной ленты - ЖЕСТКО отключаем звук
            video.muted = true;
            video.pause();
          } else {
            // Видео из SearchFeedViewer
            if (videoPostId === currentPostId) {
              video.muted = false;
            } else {
              video.muted = true;
            }
          }
        }
      }, 100);
    }
  }, [isOpen, validPosts.length, currentIndex]);

  // При переключении поста СНАЧАЛА ставим ВСЕ видео на паузу и muted, затем запускаем только активное
  useEffect(() => {
    if (!isOpen || validPosts.length === 0) return;

    const currentPost = validPosts[currentIndex];
    if (!currentPost) return;
    const currentPostId = currentPost.id.toString();

    // Определяем активный пост по индексу в DOM
    const feedContainer = containerRef.current;
    if (!feedContainer) return;

    // НЕМЕДЛЕННО ставим ВСЕ видео на паузу и muted при изменении индекса
    const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
    for (const video of allVideos) {
      // Определяем, является ли видео активным
      const videoPostId = video.getAttribute('data-post-id');
      const videoPostItem = video.closest('.feed-post-item');
      
      // Проверяем видимость поста через его позицию в контейнере
      let isVideoActive = false;
      if (videoPostItem && feedContainer) {
        const containerRect = feedContainer.getBoundingClientRect();
        const itemRect = videoPostItem.getBoundingClientRect();
        // Проверяем, находится ли пост в видимой области (с учетом трансформации)
        const expectedTransform = -currentIndex * 100;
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
      } else {
        // Активное видео - ВКЛЮЧАЕМ ЗВУК ЖЕСТКО
        video.muted = false;
      }
    }

    // Проверяем и исправляем через короткое время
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
          
          // Пропускаем видео из главной ленты - они управляются отдельно
          if (!isInSearchViewer) {
            continue;
          }
          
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
          } else {
            // Активное видео - ВКЛЮЧАЕМ ЗВУК ЖЕСТКО
            video.muted = false;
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

    // Финальная проверка через большее время (оптимизировано)
    setTimeout(() => {
      requestAnimationFrame(() => {
        const allVideosFinal = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
        for (const video of allVideosFinal) {
          const isInSearchViewer = video.closest('[data-search-feed-viewer]');
          
          // Пропускаем видео из главной ленты
          if (!isInSearchViewer) {
            continue;
          }
          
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
          } else {
            // Активное видео - ВКЛЮЧАЕМ ЗВУК ЖЕСТКО
            video.muted = false;
          }
        }
      });
    }, 300); // Увеличено с 200 до 300мс для оптимизации

    return () => {
      // Очистка не требуется - проверки останавливаются автоматически
    };
  }, [currentIndex, validPosts, isOpen]);

  // Sync URL with current post (like in main feed) - use history API to avoid page reload
  const lastPostIdRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const isUpdatingRef = useRef(false);

  useEffect(() => {
    if (!isOpen || isClosing || validPosts.length === 0 || currentIndex < 0 || currentIndex >= validPosts.length) {
      return;
    }

    const currentPost = validPosts[currentIndex];
    if (!currentPost || !currentPost.id) return;

    // Prevent update if same post or already updating
    if (lastPostIdRef.current === currentPost.id || isUpdatingRef.current) {
      return;
    }

    const newPath = `/feed/${currentPost.id}`;
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    
    // Update URL only if different - use pushState to create history entries
    if (currentPath !== newPath) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = requestAnimationFrame(() => {
        if (typeof window === 'undefined' || !window.history) {
          return;
        }

        isUpdatingRef.current = true;
        lastPostIdRef.current = currentPost.id;

        try {
          // Use pushState to create new history entry (allows back/forward navigation)
          // Check if we should use pushState (new post) or replaceState (same page navigation)
          const shouldPush = lastPostIdRef.current !== null; // Push if we had a previous post
          
          if (shouldPush) {
            window.history.pushState(
              {
                ...window.history.state,
                as: newPath,
                url: newPath,
                searchFeedPostId: currentPost.id,
                __NEXT_DATA__: window.history.state?.__NEXT_DATA__,
              },
              '',
              newPath
            );
          } else {
            // First post - use replaceState
            window.history.replaceState(
              {
                ...window.history.state,
                as: newPath,
                url: newPath,
                searchFeedPostId: currentPost.id,
                __NEXT_DATA__: window.history.state?.__NEXT_DATA__,
              },
              '',
              newPath
            );
          }
        } catch (error) {
          // Ignore history errors
        }

        setTimeout(() => {
          isUpdatingRef.current = false;
        }, 50);

        rafRef.current = null;
      });
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [currentIndex, validPosts, isOpen, isClosing]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isCommentsOpen) return;

    const now = Date.now();
    if (now - lastSwipeTime.current < MIN_SWIPE_INTERVAL) {
      return;
    }

    isDragging.current = false;
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
    touchStartTime.current = now;
    touchEndY.current = touchStartY.current;
    dragOffset.current = 0;
    setDragOffsetState(0);
    swipeDirection.current = null;

    if (containerRef.current) {
      containerHeight.current = containerRef.current.clientHeight || window.innerHeight;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isCommentsOpen) return;

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    touchEndY.current = currentY;

    const deltaY = Math.abs(touchStartY.current - currentY);
    const deltaX = Math.abs(touchStartX.current - currentX);

    if (swipeDirection.current === null) {
      const MIN_DELTA = 10;
      if (deltaY > MIN_DELTA || deltaX > MIN_DELTA) {
        if (deltaY > deltaX * 1.5) {
          swipeDirection.current = 'vertical';
          isDragging.current = true;
        } else {
          swipeDirection.current = 'horizontal';
          return;
        }
      }
    }

    if (swipeDirection.current !== 'vertical' || !isDragging.current) return;

    let diff = touchStartY.current - currentY;
    let dragOffsetValue = -diff;

    if (dragOffsetValue < 0 && currentIndex === 0) {
      dragOffsetValue = dragOffsetValue * 0.3;
    }
    if (dragOffsetValue > 0 && currentIndex >= validPosts.length - 1) {
      dragOffsetValue = dragOffsetValue * 0.3;
    }

    dragOffset.current = dragOffsetValue;
    setDragOffsetState(dragOffsetValue);
  };

  const touchStartTime = useRef(0);

  const handleTouchEnd = () => {
    if (isCommentsOpen || !isDragging.current) return;

    const deltaY = touchStartY.current - touchEndY.current;
    const deltaTime = Date.now() - touchStartTime.current;
    const velocity = Math.abs(deltaY) / deltaTime;
    const progress = Math.abs(dragOffset.current) / containerHeight.current;

    if (progress > SNAP_THRESHOLD || velocity > SWIPE_VELOCITY_THRESHOLD) {
      if (deltaY > 0 && currentIndex < validPosts.length - 1) {
        // Swipe up - next post
        setCurrentIndex(currentIndex + 1);
      } else if (deltaY < 0 && currentIndex > 0) {
        // Swipe down - prev post
        setCurrentIndex(currentIndex - 1);
      }
    }

    dragOffset.current = 0;
    setDragOffsetState(0);
    isDragging.current = false;
    lastSwipeTime.current = Date.now();

    // Load more if near the end
    if (currentIndex >= validPosts.length - 2 && hasMore && !isLoadingMore && onLoadMore) {
      onLoadMore();
    }
  };

  const handleSwipe = (direction: 'up' | 'down') => {
    if (direction === 'up' && currentIndex < validPosts.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else if (direction === 'down' && currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  };

  const handleDelete = () => {
    // Handle delete if needed
  };

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      onClose();
      setIsClosing(false);
    }, 300);
  };

  if (!isOpen && !isClosing) return null;

  if (validPosts.length === 0) {
    return null;
  }

  return (
    <div
      data-search-feed-viewer
      data-is-open={isOpen && !isClosing ? 'true' : 'false'}
      className={`fixed inset-0 z-[70] bg-black overflow-x-hidden md:overflow-x-visible md:overflow-y-hidden ${
        isClosing ? 'opacity-0' : ''
      } ${
        isOpening ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
      }`}
       style={{
         transition: isOpening || isClosing 
           ? 'opacity 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94), transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)'
           : 'none',
         touchAction: 'pan-y',
         WebkitOverflowScrolling: 'touch',
         transform: 'translateZ(0)',
         WebkitTransform: 'translateZ(0)',
       }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      data-no-pull-refresh
    >
      {/* Back button - same size as profile button */}
      <div className="fixed top-4 left-4 z-[100]">
        <button
          onClick={handleClose}
          className="group"
        >
          <div 
            className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              backdropFilter: 'blur(2px)',
              WebkitBackdropFilter: 'blur(2px)',
              boxShadow: 'none',
            }}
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
            <ArrowLeftIcon className="w-4 h-4 text-white" />
          </div>
        </button>
      </div>

      {/* Points balance button */}
      <button
        onClick={(e) => {
          e.preventDefault();
          if (isAuthenticated) {
            router.push('/points');
          } else {
            router.push('/login?reason=points');
          }
        }}
        className="fixed top-4 right-4 xl:hidden z-[100] group"
      >
        <div 
          className="relative flex items-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={{
            backgroundColor: 'transparent',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            backdropFilter: 'blur(2px)',
            WebkitBackdropFilter: 'blur(2px)',
            boxShadow: 'none',
            height: '32px',
            minHeight: '32px',
            maxHeight: '32px',
          }}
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
          <svg 
            className="w-4 h-4 text-yellow-400 flex-shrink-0" 
            fill="currentColor" 
            viewBox="0 0 24 24"
          >
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z"/>
          </svg>
          <span className="text-sm font-semibold text-white tabular-nums">
            {formatBalance(displayBalance, 2)}
          </span>
        </div>
      </button>

      {/* Posts container */}
      <div className="relative w-full md:w-[450px] md:absolute md:left-1/2 md:-translate-x-1/2 overflow-hidden md:overflow-visible feed-container xl:bg-transparent">
        <div
          ref={containerRef}
          data-video-container
       style={{
         transform: `translate3d(0, calc(-${currentIndex * 100}% + ${dragOffsetState}px), 0)`,
         transition: isDragging.current ? 'none' : 'transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
         willChange: isDragging.current ? 'transform' : 'auto',
         backfaceVisibility: 'hidden',
         WebkitBackfaceVisibility: 'hidden',
         WebkitTransform: `translate3d(0, calc(-${currentIndex * 100}% + ${dragOffsetState}px), 0)`,
         height: '100%',
         width: '100%',
       }}
        >
          {validPosts.map((post, index) => {
            const hasValidMedia = post.media && post.media.length > 0 && 
              post.media.some(m => !!m.url && m.url && m.url.trim().length > 0);
            if (!hasValidMedia) return null;

            return (
              <div key={post.id} className="relative w-full feed-post-item">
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
          })}
        </div>

        {/* Tablet CommentsPanel */}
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

      {/* Mobile CommentsPanel */}
      {commentsPostId && (
        <CommentsPanel
          postId={commentsPostId}
          isOpen={isCommentsOpen && !!commentsPostId}
          onClose={closeComments}
        />
      )}

      {/* Loading indicator */}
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
