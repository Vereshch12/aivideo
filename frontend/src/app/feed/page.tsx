'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePostStore } from '@/features/posts';
import { useAuthStore } from '@/features/auth';
import { usePostSwipe, useUrlSync, useFeedInitialization, useWelcomeBonus, useFeedHandlers } from '@/features/posts';
import { FeedLoadingState } from '@/features/posts/ui/FeedLoadingState';
import { FeedEmptyState } from '@/features/posts/ui/FeedEmptyState';
import { FeedErrorState } from '@/features/posts/ui/FeedErrorState';
import { FeedPostList } from '@/features/posts/ui/FeedPostList';
import { CommentsPanel } from '@/features/comments';
import { postMediaCache } from '@/shared/utils/postMediaCache';
import { usePullToRefresh } from '@/shared/hooks/usePullToRefresh';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { WelcomeBonusDialog } from '@/features/auth/ui/WelcomeBonusDialog';
import { MobileSearch } from '@/features/search/ui/MobileSearch';
import { useSearch } from '@/features/search/context/SearchContext';

export default function FeedPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const { isAuthenticated, loading: authLoading, user } = useAuthStore();
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const { isSearchOpen } = useSearch();

  const {
    posts,
    currentPostIndex,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    loadFeed,
    loadNextPost,
    loadMoreFeed,
    nextPost,
    prevPost,
    setCurrentPost,
    feedType,
    setFeedType,
    isSinglePost,
    fromProfileUsername,
  } = usePostStore();

  useFeedInitialization({
    authLoading,
    feedType,
    setFeedType,
  });

  const { showWelcomeBonusDialog, welcomeBonusData, closeWelcomeBonus } = useWelcomeBonus(isAuthenticated);

  // Загружаем следующий пост заранее для плавной прокрутки
  const loadNextPostTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastLoadNextPostTimeRef = useRef<number>(0);
  const DEBOUNCE_DELAY = 1000; // 1 секунда

  useEffect(() => {
    // Не загружаем следующий пост если показываем только один пост (прямая ссылка)
    if (isSinglePost) return;
    
    // Загружаем следующий пост заранее - когда осталось 3-4 поста (вместо 2)
    // Это обеспечивает плавную прокрутку без задержек
    if (currentPostIndex >= posts.length - 4 && hasMore && !isLoadingMore) {
      // Очищаем предыдущий таймаут
      if (loadNextPostTimeoutRef.current) {
        clearTimeout(loadNextPostTimeoutRef.current);
      }

      // Проверяем, прошла ли уже 1 секунда с последнего вызова
      const now = Date.now();
      const timeSinceLastCall = now - lastLoadNextPostTimeRef.current;

      if (timeSinceLastCall >= DEBOUNCE_DELAY) {
        // Если прошло достаточно времени, вызываем сразу
        lastLoadNextPostTimeRef.current = now;
        loadNextPost();
      } else {
        // Иначе устанавливаем таймаут
        loadNextPostTimeoutRef.current = setTimeout(() => {
          lastLoadNextPostTimeRef.current = Date.now();
          loadNextPost();
        }, DEBOUNCE_DELAY - timeSinceLastCall);
      }
    }

    // Очистка таймаута при размонтировании
    return () => {
      if (loadNextPostTimeoutRef.current) {
        clearTimeout(loadNextPostTimeoutRef.current);
      }
    };
  }, [currentPostIndex, posts.length, hasMore, isLoadingMore, loadNextPost, isSinglePost]);

  // Очищаем медиа для постов, которые далеко от текущего (экономия памяти)
  // И предзагружаем 2 поста вперед и назад
  useEffect(() => {
    if (posts.length === 0 || isSinglePost) return;
    
    const postIds = posts.map(p => p.id);
    
    // Очищаем медиа для постов вне диапазона текущего ± 2 поста
    postMediaCache.cleanupPostsFarFromCurrent(postIds, currentPostIndex, 2);
    
    // Предзагружаем 2 поста вперед и назад
    const postsToPreload = postMediaCache.getPostsToPreload(postIds, currentPostIndex, 2);
    
    // Инициализируем предзагрузку для соседних постов
    postsToPreload.forEach(postId => {
      const post = posts.find(p => p.id === postId);
      if (post?.media?.[0]?.url && post.media[0].type === 'video') {
        // Инициализируем пост в кэше - это запустит предзагрузку первого медиа
        postMediaCache.initializePost(postId, post.media.length, 1);
      }
    });
    
    // Автоматически очищаем старые посты при прокрутке (через store)
    // Это делается автоматически в usePostStore при переключении постов
  }, [currentPostIndex, posts, isSinglePost]);

  // Синхронизируем URL при изменении поста (только через History API, без router)
  useUrlSync(posts, currentPostIndex, true);

  // Pull-to-refresh для мобильных устройств
  const { isRefreshing, pullDistance, pullProgress } = usePullToRefresh({
    onRefresh: async () => {
      // Сбрасываем feed и загружаем заново с самыми актуальными постами
      await loadFeed(true).then(() => {
        const posts = usePostStore.getState().posts;
        // ВСЕГДА переходим на первый пост (самый актуальный) при обновлении
        if (posts.length > 0) {
          const firstPost = posts[0];
          usePostStore.getState().setCurrentPost(0);
          if (typeof window !== 'undefined') {
            // Обновляем URL без перерисовки через History API
            window.history.replaceState(
              { ...window.history.state, as: `/feed/${firstPost.id}`, url: `/feed/${firstPost.id}` },
              '',
              `/feed/${firstPost.id}`
            );
          }
        }
      });
    },
    enabled: true,
    threshold: 80,
    resistance: 0.5,
  });

  const {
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
    dragOffset,
    isDragging,
  } = usePostSwipe({
    posts,
    currentPostIndex,
    nextPost,
    prevPost,
    setCurrentPost,
    feedType,
  });

  const { handleLike, handleDelete } = useFeedHandlers({ posts });

  if (authLoading) {
    return <FeedLoadingState />;
  }

  if (isLoading && posts.length === 0) {
    return <FeedLoadingState message={t('feed.loadingPost')} />;
  }

  if (fromProfileUsername && posts.length === 0 && !isLoading) {
    return (
      <FeedEmptyState
        feedType={feedType}
        fromProfileUsername={fromProfileUsername}
        onBackToProfile={() => router.push(`/profile/${fromProfileUsername}`)}
      />
    );
  }

  if (error && posts.length === 0) {
    return <FeedErrorState error={error} />;
  }

  if (posts.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="text-center p-6">
          <p className="text-white text-lg mb-4">Post not found</p>
          <button
            onClick={() => router.push('/feed')}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            Go to Feed
          </button>
        </div>
      </div>
    );
  }

  const currentPost = posts[currentPostIndex];
  // Определяем isMediaFeed на основе текущего поста, если feedType еще не обновился
  // Это важно для случаев, когда загружается пост по прямой ссылке
  const actualFeedType = currentPost?.postType 
    ? (currentPost.postType === 'prompt' ? 'prompts' : currentPost.postType === 'scenario' ? 'scenarios' : 'media')
    : feedType;
  const isMediaFeed = actualFeedType === 'media';

  return (
    <div
      className="relative bg-[var(--background)] overflow-x-hidden md:overflow-x-visible md:overflow-y-hidden pb-0 md:pb-0 feed-page-container xl:bg-transparent"
      onTouchStart={isMediaFeed && pullDistance === 0 && !isSearchOpen ? handleTouchStart : undefined}
      onTouchMove={isMediaFeed && pullDistance === 0 && !isSearchOpen ? handleTouchMove : undefined}
      onTouchEnd={isMediaFeed && pullDistance === 0 && !isSearchOpen ? handleTouchEnd : undefined}
      style={{
        touchAction: isMediaFeed ? 'pan-y' : 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
      data-scrollable
    >
      {/* Mobile Search */}
      {!isSinglePost && (
        <MobileSearch previousPostIndex={currentPostIndex} />
      )}

      {/* Кнопка профиля/входа в левом верхнем углу (Liquid Glass стиль - горизонтальная, только иконка по центру) */}
      {/* Скрыта на десктопе (xl) */}
      {!isSinglePost && (
        <button
          onClick={() => {
            if (isAuthenticated) {
              router.push('/profile');
            } else {
              router.push('/login');
            }
          }}
          className={`fixed top-4 left-4 xl:hidden z-50 group transition-all duration-300 ${
            isSearchOpen ? 'opacity-0 -translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
          }`}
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
            
            {/* Иконка - по центру */}
            <div className="relative z-10" style={{ filter: 'none', WebkitFilter: 'none' }}>
              {isAuthenticated && user ? (
                <svg 
                  className="w-4 h-4 text-white" 
                  fill="none" 
                  stroke="currentColor" 
                  strokeWidth={2.5}
                  viewBox="0 0 24 24"
                  style={{ shapeRendering: 'geometricPrecision' }}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              ) : (
                <svg 
                  className="w-4 h-4 text-white" 
                  fill="none" 
                  stroke="currentColor" 
                  strokeWidth={2.5}
                  viewBox="0 0 24 24"
                  style={{ shapeRendering: 'geometricPrecision' }}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                </svg>
              )}
            </div>
          </div>
        </button>
      )}
      
      {/* Кнопка "Назад к профилю" на мобильных - только если открыто через профиль */}
      {fromProfileUsername && (
        <button
          onClick={() => router.push(`/profile/${fromProfileUsername}`)}
          className={`md:hidden fixed right-4 z-50 flex items-center justify-center w-10 h-10 rounded-full bg-[var(--card-bg)]/90 backdrop-blur-sm border border-[var(--border-color)]/50 shadow-lg hover:bg-[var(--card-bg)] transition-all duration-200 hover:scale-105 active:scale-95 ${
            !isSinglePost ? 'top-14' : 'top-4'
          }`}
          aria-label="Вернуться к профилю"
        >
          <svg
            className="w-5 h-5 text-[var(--foreground)]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>
      )}
      {/* Pull-to-refresh индикатор */}
      {pullDistance > 0 && (
        <div 
          className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center pointer-events-none"
          style={{
            transform: `translateY(${Math.min(pullDistance, 80)}px)`,
            transition: pullDistance === 0 ? 'transform 0.3s ease-out' : 'none',
          }}
        >
          <div className="bg-[var(--card-bg)] rounded-full p-4 shadow-lg border border-[var(--border-color)]">
            {pullProgress >= 1 ? (
              <div className="w-6 h-6 border-2 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin" />
            ) : isRefreshing ? (
              <div className="w-6 h-6 border-2 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg
                className="w-6 h-6 text-[var(--primary-500)] transition-transform"
                style={{ transform: `rotate(${pullProgress * 180}deg)` }}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 14l-7 7m0 0l-7-7m7 7V3"
                />
              </svg>
            )}
          </div>
        </div>
      )}
      {!isMediaFeed && !isSinglePost && <div className="h-12 md:h-0"></div>}
      {/* Кнопка "Назад к профилю" на десктопе - размещена вне контейнера постов */}
      {fromProfileUsername && (
        <div className="hidden md:block fixed right-4 top-4 z-50">
          <button
            onClick={() => router.push(`/profile/${fromProfileUsername}`)}
            className="flex items-center justify-center w-12 h-12 rounded-full bg-[var(--card-bg)]/90 backdrop-blur-sm border border-[var(--border-color)]/50 shadow-lg hover:bg-[var(--card-bg)] transition-all duration-200 hover:scale-105 active:scale-95"
            aria-label="Вернуться к профилю"
          >
            <svg
              className="w-6 h-6 text-[var(--foreground)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
        </div>
      )}
       <div
         className={`relative w-full ${isMediaFeed ? 'md:w-[450px]' : 'md:max-w-4xl md:px-4'} ${isMediaFeed ? 'overflow-hidden md:overflow-visible' : 'overflow-visible'} transition-all duration-300 md:mx-auto feed-container xl:bg-transparent ${!isMediaFeed ? 'md:h-[calc(100vh-4rem)]' : ''} ${isSinglePost && isMediaFeed ? 'pt-20 md:pt-0' : ''}`}
       >
        <FeedPostList
          posts={posts}
          currentPostIndex={currentPostIndex}
          isSinglePost={isSinglePost}
          feedType={feedType}
          isMediaFeed={isMediaFeed}
          containerRef={containerRef}
          scrollContainerRef={scrollContainerRef}
          dragOffset={dragOffset}
          isDragging={isDragging}
          swipeDirection={swipeDirection}
          onLike={handleLike}
          onDelete={handleDelete}
          onCommentsToggle={(postId: string | number, isOpen: boolean) => {
            if (isOpen) {
              openCommentsFor(String(postId));
            } else {
              closeComments();
            }
          }}
          isCommentsOpen={isCommentsOpen}
          commentsPostId={commentsPostId}
          onSwipe={handleSwipe}
          onToggleMute={toggleMute}
          isMuted={isMuted}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={loadMoreFeed}
        />
        {/* CommentsPanel только для медиа постов, не для промтов/сценариев */}
        {commentsPostId && isMediaFeed && (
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

      {/* CommentsPanel только для медиа постов, не для промтов/сценариев */}
      {commentsPostId && isMediaFeed && (
        <CommentsPanel
          postId={commentsPostId}
          isOpen={isCommentsOpen && !!commentsPostId}
          onClose={closeComments}
        />
      )}
      
      {welcomeBonusData && (
        <WelcomeBonusDialog
          isOpen={showWelcomeBonusDialog}
          onClose={closeWelcomeBonus}
          bonusAmount={welcomeBonusData.amount}
          isReferral={welcomeBonusData.isReferral}
          referrerUsername={welcomeBonusData.referrerUsername}
        />
      )}
    </div>
  );
}
