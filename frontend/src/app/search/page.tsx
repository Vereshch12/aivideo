'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { searchService, SearchResult } from '@/entities/search/searchService';
import { useAuthStore } from '@/features/auth';
import { postService } from '@/entities/post';
import { usePostStore } from '@/features/posts';
import { PromptCard, ScenarioCard } from '@/features/posts';
import { useAnalytics } from '@/shared/analytics';
import { useTranslation } from '@/shared/hooks/useTranslation';

type SearchTab = 'all' | 'videos' | 'users' | 'prompts' | 'scenarios';

export default function SearchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const { updatePost } = usePostStore();
  const { trackSearch, trackClick } = useAnalytics();
  const { t } = useTranslation();
  
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [activeTab, setActiveTab] = useState<SearchTab>('all');
  const [results, setResults] = useState<SearchResult>({
    videos: [],
    users: [],
    prompts: [],
    scenarios: [],
  });
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Поиск теперь доступен без авторизации

  // Search on query change (with debounce)
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim()) {
      setResults({
        videos: [],
        users: [],
        prompts: [],
        scenarios: [],
      });
      setHasSearched(false);
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      setIsLoading(true);
      setHasSearched(true);
      
      // Трекинг поиска
      trackSearch(query.trim(), {
        tab: activeTab,
      });
      
      try {
        const searchResults = await searchService.searchAll(query.trim(), 20);
        setResults(searchResults);
      } catch (error) {
        console.error('Search error:', error);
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

  // Обновляем URL при изменении query
  useEffect(() => {
    if (query && typeof window !== 'undefined') {
      const newUrl = query.trim() 
        ? `/search?q=${encodeURIComponent(query.trim())}`
        : '/search';
      window.history.replaceState({ ...window.history.state, as: newUrl, url: newUrl }, '', newUrl);
    }
  }, [query]);

  // Фокус на input при загрузке
  useEffect(() => {
    if (inputRef.current && !query) {
      inputRef.current.focus();
    }
  }, []);

  const handleLike = async (postId: string) => {
    // Проверяем авторизацию перед лайком
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }

    const allPosts = [...results.videos, ...results.prompts, ...results.scenarios];
    const post = allPosts.find(p => p.id === postId);
    if (!post) return;

    const wasLiked = post.isLiked;
    if (wasLiked) {
      await postService.unlikePost(postId);
    } else {
      await postService.likePost(postId);
    }
    
    // Обновляем пост во всех массивах
    const updatePostInResults = (posts: typeof allPosts) => {
      return posts.map(p => 
        p.id === postId 
          ? { ...p, isLiked: !wasLiked, likesCount: (p.likesCount || 0) + (wasLiked ? -1 : 1) }
          : p
      );
    };
    
    setResults({
      ...results,
      videos: updatePostInResults(results.videos),
      prompts: updatePostInResults(results.prompts),
      scenarios: updatePostInResults(results.scenarios),
    });
  };

  const tabs: Array<{ id: SearchTab; label: string; count: number }> = [
    { id: 'all', label: t('search.all'), count: results.videos.length + results.users.length + results.prompts.length + results.scenarios.length },
    { id: 'videos', label: t('search.videos'), count: results.videos.length },
    { id: 'users', label: t('search.users'), count: results.users.length },
    { id: 'prompts', label: t('search.prompts'), count: results.prompts.length },
    { id: 'scenarios', label: t('search.scenarios'), count: results.scenarios.length },
  ];

  const renderContent = () => {
    if (!hasSearched) {
      return (
        <div className="flex flex-col items-center justify-center py-20 px-4">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500/20 to-primary-600/10 flex items-center justify-center mb-6 backdrop-blur-sm">
            <svg className="w-10 h-10 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">{t('search.title')}</h2>
          <p className="text-[var(--foreground-secondary)] text-center max-w-md">
            {t('search.placeholder')}
          </p>
        </div>
      );
    }

    if (isLoading) {
      return (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
        </div>
      );
    }

    if (activeTab === 'all') {
      return (
        <div className="space-y-8">
          {results.videos.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">{t('search.videos')}</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {results.videos.map((post) => (
                  <div
                    key={post.id}
                    onClick={() => {
                      trackClick(`post_${post.id}`, 'Video from search', 'post', { post_id: post.id, from: 'search' });
                      router.push(`/feed/${post.id}`);
                    }}
                    className="relative h-48 bg-[var(--card-bg)] rounded-xl overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary-500/50 transition-all group"
                  >
                    {post.media && post.media.length > 0 && post.media[0]?.url ? (
                      <>
                        {post.media[0].thumbnailUrl ? (
                          <img
                            src={post.media[0].thumbnailUrl}
                            alt={post.caption || t('search.videoThumbnail')}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <video
                            src={post.media[0].url}
                            className="w-full h-full object-cover"
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            onMouseEnter={(e) => (e.target as HTMLVideoElement).play()}
                            onMouseLeave={(e) => {
                              (e.target as HTMLVideoElement).pause();
                              (e.target as HTMLVideoElement).currentTime = 0;
                            }}
                          />
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-primary-500/20 to-primary-600/10 flex items-center justify-center">
                        <p className="text-[var(--foreground-secondary)]">{t('search.noMedia')}</p>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="absolute bottom-0 left-0 right-0 p-4">
                        <p className="text-white text-sm font-medium line-clamp-2">{post.caption || t('search.noCaption')}</p>
                        {post.user && (
                          <p className="text-white/80 text-xs mt-1">@{post.user.username}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {results.users.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">{t('search.users')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {results.users.map((user) => (
                  <div
                    key={user.id}
                    onClick={() => {
                      trackClick(`user_${user.id}`, user.username, 'profile', { user_id: user.id, from: 'search' });
                      router.push(`/profile/${user.username}`);
                    }}
                    className="p-4 bg-[var(--card-bg)] rounded-lg cursor-pointer hover:bg-[var(--card-bg-hover)] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {user.avatarUrl ? (
                        <img src={user.avatarUrl} alt={user.username} className="w-12 h-12 rounded-full" />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-primary-500/20 flex items-center justify-center">
                          <span className="text-primary-500 font-semibold">
                            {user.username.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-[var(--foreground)]">{user.username}</p>
                        {user.reputation !== undefined && (
                          <p className="text-sm text-[var(--foreground-secondary)]">
                            {t('search.reputation', { value: user.reputation })}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {results.prompts.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">{t('search.prompts')}</h3>
              <div className="space-y-3">
                {results.prompts.map((post) => (
                  <PromptCard key={post.id} post={post} onLike={handleLike} />
                ))}
              </div>
            </div>
          )}
          
          {results.scenarios.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">{t('search.scenarios')}</h3>
              <div className="space-y-6">
                {results.scenarios.map((post) => (
                  <ScenarioCard key={post.id} post={post} onLike={handleLike} />
                ))}
              </div>
            </div>
          )}

          {results.videos.length === 0 && results.users.length === 0 && 
           results.prompts.length === 0 && results.scenarios.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 rounded-full bg-[var(--card-bg)] flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-[var(--foreground-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-[var(--foreground-secondary)] text-lg mb-1">
                {t('search.nothingFound')}
              </p>
              <p className="text-[var(--foreground-secondary)] text-sm">
                {t('search.tryChangingQuery')}
              </p>
            </div>
          )}
        </div>
      );
    }

    if (activeTab === 'videos') {
      if (results.videos.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-16 h-16 rounded-full bg-[var(--card-bg)] flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-[var(--foreground-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="text-[var(--foreground-secondary)]">{t('search.noVideosFound')}</p>
          </div>
        );
      }
      return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
          {results.videos.map((post) => (
            <div
              key={post.id}
              onClick={() => router.push(`/feed/${post.id}`)}
              className="relative h-48 bg-[var(--card-bg)] rounded-xl overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary-500/50 transition-all group"
            >
              {post.media && post.media.length > 0 && post.media[0]?.url ? (
                <video
                  src={post.media[0].url}
                  className="w-full h-full object-cover"
                  muted
                  loop
                  playsInline
                  onMouseEnter={(e) => (e.target as HTMLVideoElement).play()}
                  onMouseLeave={(e) => {
                    (e.target as HTMLVideoElement).pause();
                    (e.target as HTMLVideoElement).currentTime = 0;
                  }}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-primary-500/20 to-primary-600/10 flex items-center justify-center">
                  <p className="text-[var(--foreground-secondary)]">{t('search.noMedia')}</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <p className="text-white text-sm font-medium line-clamp-2">{post.caption || t('search.noCaption')}</p>
                  {post.user && (
                    <p className="text-white/80 text-xs mt-1">@{post.user.username}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (activeTab === 'users') {
      if (results.users.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center py-20">
            <p className="text-[var(--foreground-secondary)]">{t('search.noUsersFound')}</p>
          </div>
        );
      }
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {results.users.map((user) => (
            <div
              key={user.id}
              onClick={() => router.push(`/profile/${user.username}`)}
              className="p-4 bg-[var(--card-bg)] rounded-xl cursor-pointer hover:bg-[var(--card-bg-hover)] transition-all border border-[var(--border)] hover:border-primary-500/30 hover:shadow-lg hover:shadow-primary-500/5"
            >
              <div className="flex items-center gap-3">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.username} className="w-12 h-12 rounded-full object-cover ring-2 ring-[var(--border)]" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary-500/20 to-primary-600/10 flex items-center justify-center ring-2 ring-[var(--border)]">
                    <span className="text-primary-500 font-semibold text-lg">
                      {user.username.charAt(0).toUpperCase()}
                    </span>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[var(--foreground)] truncate">{user.username}</p>
                        {user.reputation !== undefined && (
                          <p className="text-sm text-[var(--foreground-secondary)]">
                            {t('search.reputation', { value: user.reputation })}
                          </p>
                        )}
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (activeTab === 'prompts') {
      if (results.prompts.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-16 h-16 rounded-full bg-[var(--card-bg)] flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-[var(--foreground-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-[var(--foreground-secondary)]">{t('search.noPromptsFound')}</p>
          </div>
        );
      }
      return (
        <div className="space-y-3">
          {results.prompts.map((post) => (
            <PromptCard key={post.id} post={post} onLike={handleLike} />
          ))}
        </div>
      );
    }

    if (activeTab === 'scenarios') {
      if (results.scenarios.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-16 h-16 rounded-full bg-[var(--card-bg)] flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-[var(--foreground-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <p className="text-[var(--foreground-secondary)]">{t('search.noScenariosFound')}</p>
          </div>
        );
      }
      return (
        <div className="space-y-6">
          {results.scenarios.map((post) => (
            <ScenarioCard key={post.id} post={post} onLike={handleLike} />
          ))}
        </div>
      );
    }

    return null;
  };

  // Показываем загрузку только пока проверяется авторизация
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="text-center">
          <div className="inline-block p-4 mb-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
          </div>
          <p className="text-white text-lg">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Search Header */}
      <div className="sticky top-0 z-50 bg-[var(--background)]/95 backdrop-blur-sm border-b border-[var(--border)]">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('search.placeholder')}
              className="w-full px-4 py-3 pl-12 pr-10 bg-[var(--card-bg)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--foreground-secondary)] focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
            />
            <svg
              className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--foreground-secondary)] pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              style={{ top: '50%', transform: 'translateY(-50%)' }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--foreground-secondary)] hover:text-[var(--foreground)] transition-colors p-1 rounded-full hover:bg-[var(--card-bg-hover)]"
                style={{ top: '50%', transform: 'translateY(-50%)' }}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        {hasSearched && (
          <div className="max-w-4xl mx-auto px-4 border-t border-[var(--border)]">
            <div className="flex gap-1 overflow-x-auto scrollbar-hide -mb-px">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    trackClick(`search_tab_${tab.id}`, tab.label, 'button', { tab: tab.id });
                    setActiveTab(tab.id);
                  }}
                  className={`px-4 py-3 whitespace-nowrap font-medium transition-all relative ${
                    activeTab === tab.id
                      ? 'text-primary-500'
                      : 'text-[var(--foreground-secondary)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {tab.label}
                  {tab.count > 0 && (
                    <span className={`ml-2 text-xs ${
                      activeTab === tab.id ? 'opacity-80' : 'opacity-60'
                    }`}>
                      ({tab.count})
                    </span>
                  )}
                  {activeTab === tab.id && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500 rounded-t-full" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div className="max-w-4xl mx-auto px-4 py-6">
        {renderContent()}
      </div>
    </div>
  );
}

