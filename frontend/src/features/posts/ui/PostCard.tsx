import React, { useState, useEffect, useRef } from 'react';
import { PostMedia } from '@/entities/post';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { HeartIcon } from '@heroicons/react/24/outline';
import { Post } from '@/entities/post';
import { usePostStore } from '../model/usePostStore';
import { Avatar } from '@/shared/ui/avatar';
import { useLazyMedia } from '@/shared/hooks/useLazyMedia';
import { useAnalytics } from '@/shared/analytics';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { useAuthStore } from '@/features/auth';
import { DeletePostDialog } from './DeletePostDialog';
import { usePostLike, usePostShare, usePostDelete, usePostComments } from '@/features/posts';
import { usePostCardGestures } from '../hooks/usePostCardGestures';
import { PostCardMedia } from './PostCardMedia';
import { PostCardHeader } from './PostCardHeader';
import { PostCardDescription } from './PostCardDescription';
import { PostCardActions } from './PostCardActions';
import { postMediaCache } from '@/shared/utils/postMediaCache';
import { preloadNextPostVideo } from '@/shared/utils/videoPreloader';
import { mediaCache } from '@/shared/utils/mediaCache';
import { usePerformanceOptimization } from '@/shared/hooks/usePerformanceOptimization';

interface PostCardProps {
  post: Post;
  index: number;
  onSwipe?: (direction: 'up' | 'down') => void;
  currentPostIndex: number;
  onCommentsToggle?: (isOpen: boolean) => void;
  isMuted?: boolean;              
  onToggleMute?: () => void;
  isFullscreen?: boolean;
  isCommentsOpen?: boolean;
  isDraggingVertical?: boolean;
  onDelete?: (postId: string) => void;
}

export function PostCard({ post, index, onSwipe, currentPostIndex, onCommentsToggle, isMuted = true, onToggleMute, isFullscreen = false, isCommentsOpen = false, isDraggingVertical = false, onDelete }: PostCardProps) {
  const { trackClick, trackCustom } = useAnalytics();
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuthStore();
  const { backdropBlur, backdropSaturate } = usePerformanceOptimization();
  const [hasRecordedView, setHasRecordedView] = useState(false);
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0);
  
  const isOwnPost = user?.id === post.user?.id;

  // Определяем, десктоп ли это
  useEffect(() => {
    const checkDesktop = () => {
      setIsDesktop(window.innerWidth >= 1280);
    };
    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

  useEffect(() => {
    setCurrentMediaIndex(0);
    videoWatchStartTime.current = null;
    videoWatchDuration.current = 0;
    hasRecordedDemoView.current = false;
    if (watchTimeCheckInterval.current) {
      clearInterval(watchTimeCheckInterval.current);
      watchTimeCheckInterval.current = null;
    }
  }, [post.id]);
  const { recordView } = usePostStore();

  const { isLiked, likeCount, isLikeUpdating, handleLike } = usePostLike({
    postId: post.id,
    initialIsLiked: Boolean(post.isLiked),
    initialLikeCount: post.likesCount ?? 0,
    enableAnalytics: true,
    enableToast: false,
  });

  const { handleShare } = usePostShare({
    postId: post.id,
    enableAnalytics: true,
  });

  const { commentCount, updateCommentCount } = usePostComments({
    postId: post.id,
    initialCommentCount: post.commentsCount ?? 0,
    externalIsCommentsOpen: isCommentsOpen,
    onCommentsToggle: onCommentsToggle,
  });

  const { showDeleteDialog, isDeleting, handleDeleteClick, handleConfirmDelete, handleCancelDelete } = usePostDelete({
    postId: post.id,
    onDelete,
  });

  useEffect(() => {
    updateCommentCount(post.commentsCount ?? 0);
  }, [post.commentsCount, updateCommentCount]);

  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [showDoubleTapHeart, setShowDoubleTapHeart] = useState(false);
  const [showMobileInfo, setShowMobileInfo] = useState(false);
  const [isClosingInfo, setIsClosingInfo] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [videoAnimationClass, setVideoAnimationClass] = useState<string>('');
  const cardRef = useRef<HTMLDivElement>(null);
  
  
  // Для отслеживания просмотра видео неавторизованными пользователями
  const videoWatchStartTime = useRef<number | null>(null);
  const videoWatchDuration = useRef<number>(0);
  const hasRecordedDemoView = useRef<boolean>(false);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const watchTimeCheckInterval = useRef<NodeJS.Timeout | null>(null);

  // СТРОГАЯ ЗАЩИТА: Не рендерим PostCard для постов без медиа
  // Это критическая проверка - такой пост НЕ должен попасть сюда вообще
  if (!post.media || post.media.length === 0) {
    console.error('❌ CRITICAL ERROR: PostCard rendered for post without media!', { 
      postId: post.id, 
      postType: post.postType,
    });
    return null;
  }
  
  if ((!post.postType || post.postType === 'media')) {
    const hasValidMedia = post.media.some(m => !!m.url && m.url.trim().length > 0);
    if (!hasValidMedia) {
      console.error('❌ CRITICAL ERROR: PostCard rendered for media post without valid media URLs!', { 
        postId: post.id,
        postType: post.postType,
        mediaCount: post.media.length,
      });
      return null;
    }
  }
  
  const currentMedia = post.media[currentMediaIndex];
  const hasMultipleMedia = post.media.length > 1;
  
  if (!currentMedia) {
    console.error('❌ PostCard: Current media is missing!', { 
      postId: post.id, 
      currentMediaIndex, 
      mediaCount: post.media.length,
      allMedia: post.media.map((m, i) => ({ index: i, type: m.type, url: m.url?.substring(0, 30) })),
    });
    return (
      <div className="relative w-full h-full bg-black flex items-center justify-center" style={{ aspectRatio: '9/16', minHeight: '100%' }}>
        <div className="text-center p-4" style={{ minHeight: '80px' }}>
          <p className="text-white mb-2">Media not found</p>
          <p className="text-white text-sm opacity-75">Index: {currentMediaIndex} / {post.media.length}</p>
        </div>
      </div>
    );
  }

  // Загружаем только первое медиа (индекс 0) для текущего поста и 2 постов вперед/назад
  // Все остальное очищаем из кэша
  const isActive = index === currentPostIndex;
  const isNextPost = index === currentPostIndex + 1;
  const isPrevPost = index === currentPostIndex - 1;
  const isNext2Post = index === currentPostIndex + 2;
  const isPrev2Post = index === currentPostIndex - 2;
  // Загружаем медиа для активного поста и 2 постов в каждую сторону
  const shouldLoadMedia = isActive || isNextPost || isPrevPost || isNext2Post || isPrev2Post;

  // Очищаем лишние медиа для предыдущего и следующего поста (оставляем только индекс 0)
  // Предзагружаем первое медиа через комбинированный метод для обхода ограничений Safari
  const preloadCleanupRef = useRef<(() => void) | null>(null);
  const cardElementRef = useRef<HTMLDivElement | null>(null);
  
  // Предзагружаем видео для соседних постов (2 в каждую сторону)
  useEffect(() => {
    if (!shouldLoadMedia) {
      // Очищаем предзагрузку если пост больше не нужен
      if (preloadCleanupRef.current) {
        preloadCleanupRef.current();
        preloadCleanupRef.current = null;
      }
      return;
    }
    
    // Предзагружаем для соседних постов (не для активного)
    const isNeighborPost = isNextPost || isPrevPost || isNext2Post || isPrev2Post;
    
    if (isNeighborPost) {
      // Для соседних постов загружаем только индекс 0
      postMediaCache.keepOnlyIndex(post.id, 0);
      
      // Предзагружаем первое медиа сразу
      const firstMedia = post.media?.[0];
      if (firstMedia?.url && firstMedia.type === 'video') {
        // Проверяем кэш перед предзагрузкой
        if (!mediaCache.isLoaded(firstMedia.url)) {
          // Очищаем предыдущую предзагрузку
          if (preloadCleanupRef.current) {
            preloadCleanupRef.current();
          }
          
          // Начинаем новую предзагрузку
          preloadCleanupRef.current = preloadNextPostVideo(firstMedia.url);
        }
      }
    }
    
    return () => {
      if (preloadCleanupRef.current) {
        preloadCleanupRef.current();
        preloadCleanupRef.current = null;
      }
    };
  }, [post.id, post.media, isNextPost, isPrevPost, isNext2Post, isPrev2Post, shouldLoadMedia]);

  // Используем ленивую загрузку для медиа только если пост не активен и не следующий
  // НО отключаем её полностью - не загружаем медиа для далеких постов вообще
  const { elementRef: mediaRef } = useLazyMedia({
    enabled: false,
    rootMargin: '200px',
    threshold: 0.1,
  });

  const {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onWheel,
    handleDoubleTap,
    dragOffsetX: dragOffsetXState,
    isDraggingMedia: isDraggingMediaState,
    resetDragState,
  } = usePostCardGestures({
    hasMultipleMedia: post.media.length > 1,
    currentMediaIndex,
    mediaCount: post.media.length,
    onMediaIndexChange: setCurrentMediaIndex,
    onLike: handleLike,
    isLikeUpdating,
    onShowDoubleTapHeart: setShowDoubleTapHeart,
    cardRef,
  });

  // Проверяем наличие медиа (логируем только если проблема)
  useEffect(() => {
    if (!post.media || post.media.length === 0) {
      console.warn('⚠️ PostCard: Post has no media', { postId: post.id });
    }
  }, [post.id, post.media]);

  // Записываем просмотр, когда публикация становится активной (для авторизованных)
  // Используем более длинный debounce чтобы избежать слишком частых запросов
  const lastViewRecordTime = useRef<number>(0);
  const MIN_VIEW_RECORD_INTERVAL = 3000; // Минимум 3 секунды между записями просмотра

  useEffect(() => {
    // Для авторизованных пользователей - обычная логика
    if (isAuthenticated) {
      if (index !== currentPostIndex || hasRecordedView) {
        return;
      }

      const timeoutId = setTimeout(async () => {
        if (index !== currentPostIndex || hasRecordedView) {
          return;
        }

        const now = Date.now();
        if (now - lastViewRecordTime.current < MIN_VIEW_RECORD_INTERVAL) {
          return;
        }

        try {
          lastViewRecordTime.current = now;
          const response = await recordView(post.id);
          setHasRecordedView(true);
          
          if (response && response.pointsEarned && response.pointsEarned > 0) {
            const event = new CustomEvent('authenticatedPostViewed', {
              detail: { postId: post.id, points: response.pointsEarned }
            });
            window.dispatchEvent(event);
          }
        } catch (error: any) {
          if (error?.response?.status !== 429 && error?.response?.status !== 401) {
            console.error('Error recording view:', error);
          }
        }
      }, 2000);

      return () => {
        clearTimeout(timeoutId);
      };
    }
  }, [index, currentPostIndex, hasRecordedView, recordView, post.id, isAuthenticated]);

  // Отслеживание реального просмотра видео для неавторизованных пользователей
  useEffect(() => {
    // Только для неавторизованных и только для активного поста с видео
    if (isAuthenticated || index !== currentPostIndex || hasRecordedDemoView.current) {
      return;
    }

    // Проверяем, был ли пост уже просмотрен в этой сессии
    const getViewedPosts = (): Set<string> => {
      if (typeof window === 'undefined') return new Set();
      try {
        const stored = sessionStorage.getItem('demo_viewed_posts');
        return stored ? new Set(JSON.parse(stored)) : new Set();
      } catch {
        return new Set();
      }
    };

    const saveViewedPost = (postId: string) => {
      if (typeof window === 'undefined') return;
      try {
        const viewed = getViewedPosts();
        viewed.add(postId);
        sessionStorage.setItem('demo_viewed_posts', JSON.stringify(Array.from(viewed)));
      } catch {
      }
    };

    const viewedPosts = getViewedPosts();
    if (viewedPosts.has(post.id)) {
      hasRecordedDemoView.current = true;
      return;
    }

    const currentMediaItem = post.media[currentMediaIndex];
    if (!currentMediaItem || currentMediaItem.type !== 'video') {
      return;
    }

    const findVideoElement = (): HTMLVideoElement | null => {
      if (typeof document === 'undefined') return null;
      const allVideos = Array.from(document.querySelectorAll('video'));
      for (const video of allVideos) {
        const rect = video.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          if (!video.paused && !video.ended) {
            return video;
          }
        }
      }
      return null;
    };

    const startWatching = () => {
      if (watchTimeCheckInterval.current) {
        clearInterval(watchTimeCheckInterval.current);
      }

      watchTimeCheckInterval.current = setInterval(() => {
        const video = findVideoElement();
        if (!video) return;

        const isPlaying = !video.paused && !video.ended && video.readyState >= 2;
        
        if (isPlaying) {
          if (videoWatchStartTime.current === null) {
            videoWatchStartTime.current = Date.now();
          }

          const now = Date.now();
          if (videoWatchStartTime.current) {
            videoWatchDuration.current = Math.min(
              (now - videoWatchStartTime.current) / 1000,
              videoWatchDuration.current + 0.5
            );
          }

          if (videoWatchDuration.current >= 2 && !hasRecordedDemoView.current) {
            hasRecordedDemoView.current = true;
            saveViewedPost(post.id);

            const event = new CustomEvent('demoPostViewed', {
              detail: { postId: post.id, points: 0.01 }
            });
            window.dispatchEvent(event);

            if (watchTimeCheckInterval.current) {
              clearInterval(watchTimeCheckInterval.current);
              watchTimeCheckInterval.current = null;
            }
          }
        }
      }, 500);
    };

    const timeoutId = setTimeout(() => {
      startWatching();
    }, 1000);

    return () => {
      clearTimeout(timeoutId);
      if (watchTimeCheckInterval.current) {
        clearInterval(watchTimeCheckInterval.current);
        watchTimeCheckInterval.current = null;
      }
    };
  }, [index, currentPostIndex, post.id, post.media, currentMediaIndex, isAuthenticated]);


  const prevCommentsOpenRef = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (prevCommentsOpenRef.current === undefined) {
      prevCommentsOpenRef.current = isCommentsOpen;
      return;
    }
    
    if (isCommentsOpen && !prevCommentsOpenRef.current) {
      setVideoAnimationClass('video-shrink-animate');
    } else if (!isCommentsOpen && prevCommentsOpenRef.current) {
      setVideoAnimationClass('video-expand-animate');
      const timer = setTimeout(() => {
        setVideoAnimationClass('');
      }, 400);
      prevCommentsOpenRef.current = isCommentsOpen;
      return () => clearTimeout(timer);
    }
    
    prevCommentsOpenRef.current = isCommentsOpen;
  }, [isCommentsOpen]);




  const toggleMute = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onToggleMute?.();
  };


  const nextMedia = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (currentMediaIndex < post.media.length - 1) {
      setCurrentMediaIndex(currentMediaIndex + 1);
    }
  };

  const prevMedia = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (currentMediaIndex > 0) {
      setCurrentMediaIndex(currentMediaIndex - 1);
    }
  };



  return (
    <div 
      ref={cardRef}
      className="relative w-full h-full bg-black overflow-hidden md:overflow-visible"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onWheel={onWheel}
      style={{ 
        touchAction: hasMultipleMedia ? 'pan-x' : 'none',
        height: '100%',
        minHeight: '100%',
        width: '100%',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        flex: '1 1 100%',
      }}
    >
      {/* CSS для анимации видео при открытии/закрытии комментариев (только для мобильных и планшетов) */}
      <style>{`
        @keyframes videoShrinkUp {
          0% {
            transform: translate3d(0, 0, 0) scale(1);
            border-radius: 0;
          }
          100% {
            transform: translate3d(0, -35%, 0) scale(0.45);
            border-radius: 24px;
          }
        }
        @keyframes videoExpandDown {
          0% {
            transform: translate3d(0, -35%, 0) scale(0.45);
            border-radius: 24px;
          }
          100% {
            transform: translate3d(0, 0, 0) scale(1);
            border-radius: 0;
          }
        }
        @media (min-width: 768px) and (max-width: 1279px) {
          .video-shrink-animate {
            animation: videoShrinkUp 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
            will-change: transform;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
          }
          .video-expand-animate {
            animation: videoExpandDown 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
            will-change: transform;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
          }
        }
        @media (max-width: 767px) {
          .video-shrink-animate {
            animation: videoShrinkUp 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
            will-change: transform;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
          }
          .video-expand-animate {
            animation: videoExpandDown 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
            will-change: transform;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
          }
        }
      `}</style>
      
      <PostCardMedia
        media={post.media}
        currentMediaIndex={currentMediaIndex}
        postId={post.id}
        isMuted={isMuted}
        autoPlay={index === currentPostIndex}
        dragOffset={dragOffsetXState}
        isDragging={isDraggingMediaState}
        isDraggingVertical={isDraggingVertical}
        shouldLoadMedia={shouldLoadMedia}
        videoAnimationClass={videoAnimationClass}
        showDoubleTapHeart={showDoubleTapHeart}
        onDoubleTap={handleDoubleTap}
        onPrevMedia={prevMedia}
        onNextMedia={nextMedia}
        mediaRef={mediaRef}
        onMuteChange={(muted) => {
          if (!muted && isMuted && onToggleMute) {
            // Пользователь включил звук (через кнопки телефона) - вызываем toggle
            onToggleMute();
          }
        }}
      />
      {/* Кнопка "Show info" - левый нижний угол экрана */}
      {!showMobileInfo && (
        <div className="absolute bottom-4 left-4 z-10 md:hidden">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMobileInfo(true);
            }}
             className="flex items-center justify-center px-3 h-8 rounded-2xl text-white transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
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
            
            {/* Иконка информации - по центру */}
            <svg 
              className="w-4 h-4 relative z-10" 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </button>
        </div>
      )}

      {/* Блок с информацией - красиво разворачивается в стиле Liquid Glass */}
      {showMobileInfo && (
        <>
          {/* CSS для анимации открытия и закрытия */}
          <style>{`
            @keyframes slideUpFadeIn {
              0% {
                opacity: 0;
                transform: translateY(20px) scale(0.95);
              }
              100% {
                opacity: 1;
                transform: translateY(0) scale(1);
              }
            }
            @keyframes slideDownFadeOut {
              0% {
                opacity: 1;
                transform: translateY(0) scale(1);
              }
              100% {
                opacity: 0;
                transform: translateY(20px) scale(0.95);
              }
            }
            .info-panel-animate {
              animation: slideUpFadeIn 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
            }
            .info-panel-animate-out {
              animation: slideDownFadeOut 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
            }
          `}</style>
          
          {/* Полупрозрачный фон для затемнения видео */}
          <div 
            className="absolute inset-0 z-40 md:hidden bg-black/40 backdrop-blur-sm transition-opacity duration-300"
            onClick={(e) => {
              e.stopPropagation();
              setIsClosingInfo(true);
              setTimeout(() => {
                setShowMobileInfo(false);
                setIsClosingInfo(false);
              }, 300);
            }}
          />
          
          <div 
            className={`absolute bottom-4 left-4 right-4 z-50 md:hidden ${isClosingInfo ? 'info-panel-animate-out' : 'info-panel-animate'}`}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onTouchCancel={(e) => e.stopPropagation()}
            style={{ touchAction: 'auto' }}
          >
            
            <div 
              className="relative w-full space-y-3 p-4 rounded-2xl max-h-[60vh] overflow-y-auto info-panel-scroll"
               style={{
                 backgroundColor: 'rgba(0, 0, 0, 0.013)',
                 backdropFilter: `blur(${backdropBlur}) saturate(${backdropSaturate})`,
                 WebkitBackdropFilter: `blur(${backdropBlur}) saturate(${backdropSaturate})`,
                 contain: 'layout style paint',
                WebkitOverflowScrolling: 'touch',
                overscrollBehavior: 'contain',
                touchAction: 'pan-y',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
              }}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              onTouchCancel={(e) => e.stopPropagation()}
            >
              <style>{`
                .info-panel-scroll::-webkit-scrollbar {
                  display: none;
                }
                .info-panel-scroll {
                  -ms-overflow-style: none;
                  scrollbar-width: none;
                }
              `}</style>
              {/* Фиолетовый оттенок в фоне (liquid glass эффект) */}
              <div 
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: 'radial-gradient(circle at 50% 20%, rgba(103, 0, 230, 0.13) 0%, rgba(103, 0, 230, 0.03) 40%, transparent 70%)',
                }}
              />
              {/* Liquid glass эффект - верхний слой с наложением */}
              <div 
                className="absolute inset-0 rounded-2xl pointer-events-none"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  mixBlendMode: 'overlay',
                }}
              />
              
              <div className="relative z-10 space-y-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsClosingInfo(true);
                    setTimeout(() => {
                      setShowMobileInfo(false);
                      setIsClosingInfo(false);
                    }, 300);
                  }}
                  className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors z-20"
                  aria-label="Close"
                >
                  <svg 
                    className="w-5 h-5 text-white" 
                    fill="none" 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
                
                {(post.user?.username) ? (
                  <Link 
                    href={`/profile/${post.user.username}`} 
                    className="flex items-center hover:opacity-80 transition-opacity"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Avatar
                      avatarUrl={post.user.avatarUrl}
                      username={post.user.username}
                      size="md"
                      className="mr-3"
                    />
                    <div>
                      <p className="text-white font-bold text-base">{post.user.username}</p>
                    </div>
                  </Link>
                ) : (
                  <div className="flex items-center">
                    <Avatar
                      avatarUrl={post.user?.avatarUrl}
                      username={post.user?.username || 'anonymous_creator'}
                      size="md"
                      className="mr-3"
                    />
                    <div>
                      <p className="text-white font-bold text-base">{post.user?.username || 'anonymous_creator'}</p>
                    </div>
                  </div>
                )}
                
                {post.caption && (
                  <h3 className="text-white font-bold text-lg leading-tight pr-8">{post.caption}</h3>
                )}
                
                {post.description && (
                  <div>
                    {!isDescriptionExpanded ? (
                      <>
                        <p 
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsDescriptionExpanded(true);
                          }}
                          className="text-gray-200 line-clamp-4 cursor-pointer hover:text-white transition-colors text-sm leading-relaxed"
                        >
                          {post.description}
                        </p>
                        {post.description.length > 150 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsDescriptionExpanded(true);
                            }}
                            className="text-primary-400 text-xs font-semibold hover:text-primary-300 hover:underline mt-1"
                          >
                            {t('posts.showMore')}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="text-gray-200 whitespace-pre-wrap break-words text-sm leading-relaxed">
                          {post.description}
                        </p>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsDescriptionExpanded(false);
                          }}
                          className="text-primary-400 text-xs font-semibold hover:text-primary-300 hover:underline mt-1"
                        >
                          {t('posts.showLess')}
                        </button>
                      </>
                    )}
                  </div>
                )}
                
                <div className="flex items-center text-gray-300 text-xs pt-1">
                  <span>{formatDistanceToNow(new Date(post.createdAt || new Date()), { addSuffix: true })}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <div className={`absolute bottom-0 left-0 right-0 p-4 pb-3 z-10 pr-20 xl:absolute ${isCommentsOpen ? 'xl:bottom-0 xl:left-0 xl:right-0 xl:w-auto xl:p-2 xl:pb-3' : 'xl:bottom-2 xl:right-auto xl:w-72 xl:-left-72 xl:pr-2 xl:pb-1'} ${showMobileInfo ? 'md:hidden' : ''}`}>
        <div className={`${isCommentsOpen ? '' : 'xl:bg-[var(--card-bg)] xl:border xl:border-[var(--border-color)] xl:rounded-2xl xl:p-4 xl:backdrop-blur-sm xl:max-h-[90vh] xl:overflow-y-auto'}`}>
          <div className="hidden md:block xl:block">
            <PostCardHeader post={post} isCommentsOpen={isCommentsOpen} />
            <PostCardDescription
              caption={post.caption}
              description={post.description}
              isCommentsOpen={isCommentsOpen}
              createdAt={post.createdAt ? post.createdAt : undefined}
            />
          </div>
        </div>
      </div>
      <PostCardActions
        postId={post.id}
        isLiked={isLiked}
        likeCount={likeCount}
        isLikeUpdating={isLikeUpdating}
        commentCount={commentCount}
        isCommentsOpen={isCommentsOpen}
        isOwnPost={isOwnPost}
        currentMedia={currentMedia}
        isMuted={isMuted}
        isDesktop={isDesktop}
        onLike={handleLike}
        onShare={handleShare}
        onCommentsToggle={() => {
          if (isCommentsOpen) {
            trackClick(`comments_close_${post.id}`, 'Close Comments', 'button', { post_id: post.id });
            onCommentsToggle?.(false);
          } else {
            trackClick(`comments_open_${post.id}`, 'Open Comments', 'button', { post_id: post.id });
            onCommentsToggle?.(true);
          }
        }}
        onToggleMute={toggleMute}
        onDelete={handleDeleteClick}
      />

      <DeletePostDialog
        isOpen={showDeleteDialog}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
        isLoading={isDeleting}
      />

      {post.description && isDescriptionExpanded && (
        <div 
          onClick={() => setIsDescriptionExpanded(false)}
          className="absolute inset-0 bg-black/90 z-40 p-4 cursor-pointer overflow-y-auto md:hidden"
          style={{ 
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain'
          }}
        >
          <div className="min-h-full flex flex-col justify-end pb-20">
            <p className="text-white text-base leading-relaxed whitespace-pre-wrap break-words">{post.description}</p>
            <p className="text-gray-400 text-xs mt-3 flex-shrink-0">{t('common.close')}</p>
          </div>
        </div>
      )}
    </div>
  );
}



