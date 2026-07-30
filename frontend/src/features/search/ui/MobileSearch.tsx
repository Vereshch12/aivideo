'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { searchService } from '@/entities/search/searchService';
import { Post } from '@/entities/post';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { usePostStore } from '@/features/posts';
import { useSearch } from '../context/SearchContext';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { SearchFeedViewer } from './SearchFeedViewer';

interface MobileSearchProps {
  previousPostIndex?: number;
  /** Скрыть свою кнопку открытия поиска (если страница уже рисует свою, чтобы не было двойной надписи) */
  hideTriggerButton?: boolean;
}

const POSTS_PER_PAGE = 8;

// Компонент для отображения превью видео (первый кадр)
function VideoThumbnail({ videoUrl, alt }: { videoUrl: string; alt?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoadedMetadata = () => {
      // Устанавливаем первый кадр для превью
      if (video.readyState >= 1) {
        video.currentTime = 0.1;
      }
    };

    const handleError = () => {
      setHasError(true);
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('error', handleError);

    // Принудительно загружаем метаданные для показа первого кадра
    if (video.readyState === 0) {
      video.load();
    }

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('error', handleError);
    };
  }, [videoUrl]);

  if (hasError) {
    return (
      <div className="w-full h-full bg-black/20 flex items-center justify-center">
        <p className="text-white/50 text-xs">Video</p>
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      src={videoUrl}
      className="w-full h-full object-cover"
      muted
      loop
      playsInline
      preload="metadata"
      onLoadedMetadata={(e) => {
        const video = e.target as HTMLVideoElement;
        // Устанавливаем первый кадр для превью
        if (video.readyState >= 1) {
          video.currentTime = 0.1;
        }
      }}
      onMouseEnter={(e) => {
        const video = e.target as HTMLVideoElement;
        if (video.readyState >= 2) {
          video.play().catch(() => {});
        }
      }}
      onMouseLeave={(e) => {
        const video = e.target as HTMLVideoElement;
        video.pause();
        video.currentTime = 0.1;
      }}
    />
  );
}

export function MobileSearch({ previousPostIndex, hideTriggerButton }: MobileSearchProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { isSearchOpen: isOpen, setIsSearchOpen } = useSearch();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchFeedOpen, setSearchFeedOpen] = useState(false);
  const [searchFeedIndex, setSearchFeedIndex] = useState(0);
  const [searchFeedPosts, setSearchFeedPosts] = useState<Post[]>([]);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsContainerRef = useRef<HTMLDivElement>(null);
  const { setPosts: setFeedPosts, setCurrentPost, posts: currentFeedPosts, currentPostIndex, setIsSearchResults } = usePostStore();
  
  const onOpen = () => setIsSearchOpen(true);
  const onClose = () => setIsSearchOpen(false);

  // Focus input when search opens - для мобилки сразу открываем клавиатуру
  useEffect(() => {
    if (isOpen && inputRef.current) {
      // Для мобильных устройств делаем задержку минимальной чтобы клавиатура открылась
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 1280;
      const delay = isMobile ? 150 : 300;
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          // Для мобилки устанавливаем inputmode для гарантии открытия клавиатуры
          if (isMobile) {
            inputRef.current.setAttribute('inputmode', 'search');
            // Дополнительная попытка фокуса через requestAnimationFrame для надежности
            requestAnimationFrame(() => {
              inputRef.current?.focus();
            });
          }
        }
      }, delay);
    }
  }, [isOpen]);

  // ЖЕСТКО отключаем звук всех видео в фиде при открытии поиска (только мобилка)
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined' && window.innerWidth < 1280) {
      // Немедленно отключаем звук всех видео
      const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
      for (const video of allVideos) {
        video.muted = true;
      }

      // Дополнительная проверка через небольшую задержку
      const checkInterval = setInterval(() => {
        const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
        for (const video of allVideos) {
          // Проверяем, что видео не в SearchFeedViewer (он еще может не открыться)
          const isInSearchViewer = video.closest('[data-search-feed-viewer]');
          if (!isInSearchViewer) {
            video.muted = true;
          }
        }
      }, 50);

      return () => {
        if (checkInterval) {
          clearInterval(checkInterval);
        }
      };
    }
  }, [isOpen]);

  // Search on query change (with debounce)
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim()) {
      setResults([]);
      setHasMore(false);
      setCurrentPage(1);
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      setIsLoading(true);
      setCurrentPage(1);
      allLoadedResultsRef.current = []; // Reset loaded results
      
      try {
        const searchResults = await searchService.searchVideos(query.trim(), POSTS_PER_PAGE);
        setResults(searchResults);
        allLoadedResultsRef.current = searchResults;
        setHasMore(searchResults.length === POSTS_PER_PAGE);
      } catch (error) {
        console.error('Search error:', error);
        setResults([]);
        allLoadedResultsRef.current = [];
        setHasMore(false);
      } finally {
        setIsLoading(false);
      }
    }, 500); // 500ms debounce

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [query]);

  // Store all loaded results to avoid duplicates
  const allLoadedResultsRef = useRef<Post[]>([]);

  // Load more posts - load next batch without duplicates
  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || !query.trim()) return;

    setIsLoadingMore(true);
    try {
      // Calculate how many to load - we want next batch
      const currentCount = results.length;
      const nextBatchSize = currentCount + POSTS_PER_PAGE;
      
      // Load more results (API doesn't support offset, so we load a larger batch)
      const searchResults = await searchService.searchVideos(query.trim(), nextBatchSize);
      
      // Filter out duplicates and get only new results
      const existingIds = new Set(results.map(p => p.id));
      const newResults = searchResults.filter(p => !existingIds.has(p.id));
      
      if (newResults.length > 0) {
        setResults(prev => [...prev, ...newResults]);
        // Store all loaded results
        allLoadedResultsRef.current = searchResults;
      }
      
      // If we got less than requested or no new results, no more results
      setHasMore(searchResults.length >= nextBatchSize && newResults.length > 0);
      setCurrentPage(prev => prev + 1);
    } catch (error) {
      console.error('Error loading more:', error);
      setHasMore(false);
    } finally {
      setIsLoadingMore(false);
    }
  }, [query, results, hasMore, isLoadingMore]);

  // Infinite scroll
  useEffect(() => {
    const container = resultsContainerRef.current;
    if (!container || !hasMore || isLoadingMore) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom = scrollTop + clientHeight >= scrollHeight - 100;

      if (isNearBottom) {
        loadMore();
      }
    };

    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, [hasMore, isLoadingMore, loadMore]);

  // Store previous feed state
  const previousFeedStateRef = useRef<{ posts: Post[]; index: number } | null>(null);
  const wasSearchFeedOpenRef = useRef(false);

  // Save previous state when search opens (always update, not just first time)
  // This ensures we always restore to the latest position when closing search
  const lastSearchOpenRef = useRef(false);
  useEffect(() => {
    // Save state when search UI transitions from closed to open
    // Don't save if SearchFeedViewer is open or if we're viewing search results
    const isSearchOpening = isOpen && !lastSearchOpenRef.current;
    if (isSearchOpening && !searchFeedOpen && !isViewingSearchResultsRef.current) {
      // Always save current state when opening search (not just when null)
      // This ensures we restore to the latest position, not the first one
      previousFeedStateRef.current = {
        posts: [...currentFeedPosts],
        index: previousPostIndex !== undefined ? previousPostIndex : currentPostIndex,
      };
      wasSearchFeedOpenRef.current = false;
    }
    lastSearchOpenRef.current = isOpen;
  }, [isOpen, currentFeedPosts, currentPostIndex, previousPostIndex, searchFeedOpen]);

  // Track when SearchFeedViewer opens/closes
  useEffect(() => {
    if (searchFeedOpen) {
      wasSearchFeedOpenRef.current = true;
    }
  }, [searchFeedOpen]);

  // Track if we're viewing search results in feed
  const isViewingSearchResultsRef = useRef(false);

  // Store search results globally for feed pagination
  const searchResultsRef = useRef<Post[]>([]);
  const searchQueryRef = useRef<string>('');

  // Store clicked post for animation
  const clickedPostRef = useRef<{ post: Post; index: number; element: HTMLElement | null } | null>(null);

  // Handle video click - open SearchFeedViewer
  const handleVideoClick = async (e: React.MouseEvent, post: Post, index: number) => {
    e.stopPropagation();

    // Store search results and query for feed pagination
    searchResultsRef.current = results;
    searchQueryRef.current = query.trim();
    
    // Preload next batch of results for seamless scrolling
    let allSearchResults = [...results];
    if (hasMore && !isLoadingMore) {
      try {
        const nextBatch = await searchService.searchVideos(query.trim(), results.length + POSTS_PER_PAGE);
        // Filter out duplicates
        const existingIds = new Set(results.map(p => p.id));
        const newResults = nextBatch.filter(p => !existingIds.has(p.id));
        allSearchResults = [...results, ...newResults];
        searchResultsRef.current = allSearchResults;
      } catch (error) {
        console.error('Error preloading search results:', error);
      }
    }
    
    // Open SearchFeedViewer with search results
    setSearchFeedPosts(allSearchResults);
    setSearchFeedIndex(index);
    setSearchFeedOpen(true);
    
    // ЖЕСТКО отключаем звук всех видео из главной ленты и включаем только для видео из поиска
    // Устанавливаем через небольшую задержку чтобы SearchFeedViewer успел смонтироваться
    setTimeout(() => {
      const allVideos = Array.from(document.querySelectorAll('video')) as HTMLVideoElement[];
      for (const video of allVideos) {
        const isInSearchViewer = video.closest('[data-search-feed-viewer]');
        const videoPostId = video.getAttribute('data-post-id');
        
        if (!isInSearchViewer) {
          // Видео из главной ленты - ЖЕСТКО отключаем звук и ставим на паузу
          video.muted = true;
          video.pause();
        } else {
          // Видео из SearchFeedViewer
          if (videoPostId === post.id.toString()) {
            video.muted = false;
          } else {
            // Все остальные видео должны быть muted
            video.muted = true;
          }
        }
      }
    }, 100);
    
    // Update URL using history API (not router.push to avoid page reload)
    // Use replaceState for the first post, pushState for navigation
    const postId = post.id;
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(
        { ...window.history.state, as: `/feed/${postId}`, url: `/feed/${postId}` },
        '',
        `/feed/${postId}`
      );
    }
  };

  // Load more search results for feed
  const handleLoadMoreSearchResults = async () => {
    if (isLoadingMore || !hasMore) return;

    setIsLoadingMore(true);
    try {
      const nextBatch = await searchService.searchVideos(
        searchQueryRef.current || query.trim(), 
        searchFeedPosts.length + POSTS_PER_PAGE
      );
      
      // Filter out duplicates
      const existingIds = new Set(searchFeedPosts.map(p => p.id));
      const newResults = nextBatch.filter(p => !existingIds.has(p.id));
      
      if (newResults.length > 0) {
        setSearchFeedPosts([...searchFeedPosts, ...newResults]);
        searchResultsRef.current = [...searchFeedPosts, ...newResults];
        setHasMore(nextBatch.length === POSTS_PER_PAGE);
      } else {
        setHasMore(false);
      }
    } catch (error) {
      console.error('Error loading more search results:', error);
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Handle close - restore previous state if we're viewing search results
  const handleClose = () => {
    // First check if SearchFeedViewer is open and close it
    if (searchFeedOpen) {
      setSearchFeedOpen(false);
      wasSearchFeedOpenRef.current = false;
      setSearchFeedPosts([]);
      setSearchFeedIndex(0);
      
      // Restore previous feed state when closing SearchFeedViewer
      if (previousFeedStateRef.current) {
        const { posts: prevPosts, index: prevIndex } = previousFeedStateRef.current;
        
        if (prevPosts.length > 0 && prevIndex >= 0 && prevIndex < prevPosts.length) {
          setIsSearchResults(false);
          setFeedPosts(prevPosts);
          setCurrentPost(prevIndex);
          
          // Use requestAnimationFrame to prevent scroll glitches
          requestAnimationFrame(() => {
            const prevPost = prevPosts[prevIndex];
            if (prevPost && typeof window !== 'undefined' && window.history) {
              const newPath = `/feed/${prevPost.id}`;
              window.history.replaceState(
                {
                  ...window.history.state,
                  as: newPath,
                  url: newPath,
                  __NEXT_DATA__: window.history.state?.__NEXT_DATA__,
                },
                '',
                newPath
              );
              
              // Prevent scroll glitches - reset scroll position
              const feedContainer = document.querySelector('[data-scrollable]');
              if (feedContainer) {
                feedContainer.scrollTop = 0;
              }
              // Temporarily lock body scroll to prevent visible scroll
              document.body.style.overflow = 'hidden';
              setTimeout(() => {
                document.body.style.overflow = '';
              }, 150);
            }
          });
        }
      }
      
      isViewingSearchResultsRef.current = false;
      return; // Don't close search UI, just the viewer
    }

    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    const isViewingSearchResult = isViewingSearchResultsRef.current || 
      (currentPath.match(/^\/feed\/(\d+)$/) && results.some(p => String(p.id) === currentPath.split('/').pop()));

    if (isViewingSearchResult && previousFeedStateRef.current) {
      // Restore previous feed state
      const { posts: prevPosts, index: prevIndex } = previousFeedStateRef.current;
      
      if (prevPosts.length > 0 && prevIndex >= 0 && prevIndex < prevPosts.length) {
        // Reset search results flag FIRST to prevent reload
        setIsSearchResults(false);
        
        // Restore feed state
        setFeedPosts(prevPosts);
        setCurrentPost(prevIndex);
        
        // Update URL using history API (not router.push to avoid reload)
        requestAnimationFrame(() => {
          const prevPost = prevPosts[prevIndex];
          if (prevPost && typeof window !== 'undefined' && window.history) {
            const newPath = `/feed/${prevPost.id}`;
            window.history.replaceState(
              {
                ...window.history.state,
                as: newPath,
                url: newPath,
                __NEXT_DATA__: window.history.state?.__NEXT_DATA__,
              },
              '',
              newPath
            );
            
            // Prevent scroll glitches - reset scroll position
            const feedContainer = document.querySelector('[data-scrollable]');
            if (feedContainer) {
              feedContainer.scrollTop = 0;
            }
            // Temporarily lock body scroll
            document.body.style.overflow = 'hidden';
            setTimeout(() => {
              document.body.style.overflow = '';
            }, 150);
          }
        });
      } else {
        setIsSearchResults(false); // Reset search results flag
        // Update URL without reload
        if (typeof window !== 'undefined' && window.history) {
          window.history.replaceState(
            {
              ...window.history.state,
              as: '/feed',
              url: '/feed',
              __NEXT_DATA__: window.history.state?.__NEXT_DATA__,
            },
            '',
            '/feed'
          );
        }
      }
      
      // Don't clear previousFeedStateRef here - we need it for next search session
      // It will be updated when search opens next time
      isViewingSearchResultsRef.current = false;
    }

    setQuery('');
    setResults([]);
    setHasMore(false);
    setCurrentPage(1);
    isViewingSearchResultsRef.current = false;
    onClose();
  };

  // Reset viewing flag when search closes
  useEffect(() => {
    if (!isOpen) {
      isViewingSearchResultsRef.current = false;
    }
  }, [isOpen]);

  // Handle backdrop click - only close if clicking on backdrop itself, not on results
  const handleBackdropClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    // Only close if clicking directly on backdrop (not on search container or results)
    if (target.classList.contains('backdrop-search') || 
        (target === e.currentTarget && !target.closest('.search-container') && !target.closest('.search-results'))) {
      handleClose();
    }
  };

  return (
    <>
      {/* Search Button - shown when search is closed (скрыт на profile, там своя кнопка в верхней плашке) */}
      {!isOpen && !hideTriggerButton && (
        <button
          onClick={onOpen}
          className="fixed top-4 left-1/2 -translate-x-1/2 xl:hidden z-50 group"
          style={{ 
            width: '88px',
            transition: 'width 1s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 1s cubic-bezier(0.25, 0.46, 0.45, 0.94), transform 1s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
          }}
        >
          <div 
            className="relative flex items-center justify-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
            style={{
              width: '100%',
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
            <MagnifyingGlassIcon className="w-4 h-4 text-white flex-shrink-0" />
            <span className="text-sm font-medium text-white whitespace-nowrap">
              {t('search.title')}
            </span>
          </div>
        </button>
      )}

      {/* Search Bar - shown when search is open */}
      {isOpen && (
        <>
          {/* Backdrop */}
          <div
            className="backdrop-search fixed inset-0 xl:hidden z-40 bg-black/20 backdrop-blur-sm"
            onClick={handleBackdropClick}
          />

          {/* Search Container */}
          <div 
            className="search-container fixed top-4 left-1/2 -translate-x-1/2 xl:hidden"
            style={{
              width: 'calc(100% - 2rem)',
              transition: 'width 1s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 1s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
              opacity: isOpen ? 1 : 0,
              zIndex: 60,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div 
              className="relative flex items-center gap-2 h-8 rounded-2xl"
              style={{
                width: '100%',
                paddingLeft: '12px', // px-3 = 12px
                paddingRight: '12px',
                backgroundColor: 'transparent',
                border: '2px solid rgba(103, 0, 230, 0.6)',
                backdropFilter: 'blur(2px)',
                WebkitBackdropFilter: 'blur(2px)',
                boxShadow: '0 2px 8px rgba(103, 0, 230, 0.2), inset 0 1px 2px rgba(103, 0, 230, 0.1)',
                transition: 'border 0.7s ease-out, box-shadow 0.7s ease-out',
                position: 'relative',
                zIndex: 61, // Above results content
              }}
            >
              <MagnifyingGlassIcon className="w-4 h-4 text-white flex-shrink-0" style={{ transition: 'opacity 0.5s ease-out' }} />
              
              {isOpen ? (
                <>
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="search"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('search.postPlaceholder')}
                    className="flex-1 bg-transparent border-0 outline-none text-white placeholder-white/30 text-sm font-medium"
                    style={{ 
                      WebkitTextFillColor: 'white',
                      color: 'white',
                      fontFamily: 'inherit',
                      fontSize: '0.875rem',
                      lineHeight: '1.25rem',
                      fontWeight: 500,
                    }}
                  />

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClose(); // Always close search when clicking X
                    }}
                    className="flex-shrink-0 p-1 rounded-full transition-all duration-200 hover:scale-105 active:scale-90"
                    style={{
                      boxShadow: 'none',
                    }}
                    onMouseDown={(e) => {
                      e.currentTarget.style.boxShadow = '0 0 20px rgba(103, 0, 230, 0.6)';
                    }}
                    onMouseUp={(e) => {
                      const target = e.currentTarget;
                      setTimeout(() => {
                        if (target) {
                          target.style.boxShadow = 'none';
                        }
                      }, 200);
                    }}
                    onTouchStart={(e) => {
                      e.currentTarget.style.boxShadow = '0 0 20px rgba(103, 0, 230, 0.6)';
                    }}
                    onTouchEnd={(e) => {
                      const target = e.currentTarget;
                      setTimeout(() => {
                        if (target) {
                          target.style.boxShadow = 'none';
                        }
                      }, 200);
                    }}
                  >
                    <XMarkIcon className="w-4 h-4 text-white" />
                  </button>
                </>
              ) : (
                <span className="text-sm font-medium text-white whitespace-nowrap" style={{ transition: 'opacity 0.5s ease-out' }}>
                  {t('search.title')}
                </span>
              )}
            </div>

            {/* Search Results - scrollable container that allows content under search bar */}
            {query.trim() && (
              <div
                ref={resultsContainerRef}
                className="search-results overflow-y-auto scrollbar-hide"
                 style={{
                   height: '100vh',
                   maxHeight: '100vh',
                   minHeight: '100vh',
                   WebkitOverflowScrolling: 'touch',
                   scrollBehavior: 'smooth',
                   position: 'fixed',
                   top: 0,
                   left: 0,
                   right: 0,
                   bottom: 0,
                   paddingTop: '64px', // Space for search bar at top
                   paddingBottom: '0px',
                   zIndex: 50, // Below search bar (which is 61)
                 }}
                onClick={(e) => {
                  // Stop propagation to prevent backdrop click from closing search
                  e.stopPropagation();
                }}
              >
                {/* Spacer to push grid content down visually but allow scrolling under search bar - уменьшен для поднятия превью */}
                <div style={{ height: '12px', width: '100%', pointerEvents: 'none', flexShrink: 0 }} />
                {isLoading && results.length === 0 ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
                  </div>
                ) : results.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4">
                    <div className="w-16 h-16 rounded-full bg-[var(--card-bg)]/50 backdrop-blur-sm flex items-center justify-center mb-4">
                      <svg className="w-8 h-8 text-white/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <p className="text-white/70 text-sm">{t('search.nothingFound')}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 px-2">
                    {results.map((post, index) => {
                      const media = post.media?.[0];
                      if (!media?.url) return null;

                      return (
                        <div
                          key={post.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleVideoClick(e, post, index);
                          }}
                          className="search-result-item relative aspect-[9/16] rounded-xl overflow-hidden cursor-pointer group transition-all duration-200"
                          style={{
                            transformOrigin: 'center center',
                            backgroundColor: 'transparent',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            backdropFilter: 'blur(2px)',
                            WebkitBackdropFilter: 'blur(2px)',
                            boxShadow: 'none',
                          }}
                          onMouseDown={(e) => {
                            e.currentTarget.style.transform = 'scale(0.95)';
                            e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
                          }}
                          onMouseUp={(e) => {
                            const target = e.currentTarget;
                            setTimeout(() => {
                              if (target) {
                                target.style.transform = '';
                                target.style.boxShadow = 'none';
                              }
                            }, 200);
                          }}
                          onTouchStart={(e) => {
                            e.currentTarget.style.transform = 'scale(0.95)';
                            e.currentTarget.style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)';
                          }}
                          onTouchEnd={(e) => {
                            const target = e.currentTarget;
                            setTimeout(() => {
                              if (target) {
                                target.style.transform = '';
                                target.style.boxShadow = 'none';
                              }
                            }, 200);
                          }}
                        >
                          {media.thumbnailUrl ? (
                            <img
                              src={media.thumbnailUrl}
                              alt={post.caption || ''}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              onError={(e) => {
                                // Если thumbnail не загрузился, скрываем изображение
                                // и показываем видео превью
                                const target = e.target as HTMLImageElement;
                                const container = target.closest('.search-result-item');
                                if (container) {
                                  const videoElement = container.querySelector('video') as HTMLVideoElement;
                                  if (videoElement) {
                                    target.style.display = 'none';
                                    videoElement.style.display = 'block';
                                  }
                                }
                              }}
                            />
                          ) : null}
                          {media.thumbnailUrl ? (
                            <video
                              src={media.url}
                              className="w-full h-full object-cover hidden"
                              muted
                              loop
                              playsInline
                              preload="metadata"
                              onLoadedMetadata={(e) => {
                                const video = e.target as HTMLVideoElement;
                                // Устанавливаем первый кадр для превью
                                if (video.readyState >= 1) {
                                  video.currentTime = 0.1;
                                }
                              }}
                              onMouseEnter={(e) => {
                                const video = e.target as HTMLVideoElement;
                                if (video.readyState >= 2) {
                                  video.play().catch(() => {});
                                }
                              }}
                              onMouseLeave={(e) => {
                                const video = e.target as HTMLVideoElement;
                                video.pause();
                                video.currentTime = 0.1;
                              }}
                            />
                          ) : (
                            <VideoThumbnail
                              videoUrl={media.url}
                              alt={post.caption || ''}
                            />
                          )}
                          
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                            <div className="absolute bottom-0 left-0 right-0 p-2">
                              {post.caption && (
                                <p className="text-white text-xs font-medium line-clamp-2">{post.caption}</p>
                              )}
                              {post.user && (
                                <p className="text-white/80 text-xs mt-0.5">@{post.user.username}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    
                    {isLoadingMore && (
                      <div className="col-span-2 flex items-center justify-center py-8">
                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500"></div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Search Feed Viewer - opens when clicking on a search result */}
      {searchFeedOpen && (
        <SearchFeedViewer
          posts={searchFeedPosts}
          initialIndex={searchFeedIndex}
          isOpen={searchFeedOpen}
          onClose={() => {
            // Close SearchFeedViewer
            setSearchFeedOpen(false);
            wasSearchFeedOpenRef.current = false;
            
            // Restore previous feed state if available
            if (previousFeedStateRef.current) {
              const { posts: prevPosts, index: prevIndex } = previousFeedStateRef.current;
              
              if (prevPosts.length > 0 && prevIndex >= 0 && prevIndex < prevPosts.length) {
                // Reset search results flag FIRST to prevent reload
                setIsSearchResults(false);
                
                // Restore feed state
                setFeedPosts(prevPosts);
                setCurrentPost(prevIndex);
                
                // Update URL using history API (not router.push to avoid reload)
                // Use requestAnimationFrame to prevent scroll glitches
                requestAnimationFrame(() => {
                  const prevPost = prevPosts[prevIndex];
                  if (prevPost && typeof window !== 'undefined' && window.history) {
                    const newPath = `/feed/${prevPost.id}`;
                    window.history.replaceState(
                      {
                        ...window.history.state,
                        as: newPath,
                        url: newPath,
                        __NEXT_DATA__: window.history.state?.__NEXT_DATA__,
                      },
                      '',
                      newPath
                    );
                    
                    // Prevent scroll on body/main container
                    const feedContainer = document.querySelector('[data-scrollable]');
                    if (feedContainer) {
                      feedContainer.scrollTop = 0;
                    }
                    document.body.style.overflow = 'hidden';
                    setTimeout(() => {
                      document.body.style.overflow = '';
                    }, 100);
                  }
                });
              } else {
                setIsSearchResults(false);
              }
            } else {
              setIsSearchResults(false);
            }
            
            isViewingSearchResultsRef.current = false;
            setSearchFeedPosts([]);
            setSearchFeedIndex(0);
          }}
          onLoadMore={handleLoadMoreSearchResults}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
        />
      )}
    </>
  );
}
