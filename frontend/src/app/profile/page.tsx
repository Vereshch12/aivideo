'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { PostGrid, PostTypeSelector, PromptCard, ScenarioCard } from '@/features/posts';
import { FollowersList } from '@/features/followers/ui/FollowersList';
import { Button } from '@/shared/ui/button/button';
import { useProfile } from '@/features/profile/model/useProfile';
import { useRouter } from 'next/navigation';
import { ProfileHeader, ProfileTabs } from '@/features/profile';
import { ProductsList } from '@/features/products';
import { P2PStatsSection } from '@/features/p2p/ui/P2PStatsSection';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { FeedType } from '@/features/posts/types';
import { postService } from '@/entities/post';
import { Post } from '@/entities/post';
import { usersService } from '@/entities/user';
import { InfiniteScrollTrigger } from '@/shared/ui/InfiniteScrollTrigger';
import { MobileSearch } from '@/features/search/ui/MobileSearch';
import { useSearch } from '@/features/search/context/SearchContext';
import { formatBalance } from '@/shared/utils/formatBalance';


export default function ProfilePage() {
  const router = useRouter();
  const { t } = useTranslation();
  const [postType, setPostType] = useState<FeedType>('media');
  const [draftPostType, setDraftPostType] = useState<FeedType>('media');
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  
  const {
    activeTab,
    followersCount,
    followingCount,
    showFollowersModal,
    showFollowingModal,
    drafts,
    balance,
    transactions,
    setActiveTab,
    setShowFollowersModal,
    setShowFollowingModal,
    handleUnfollow,
    handlePostClick,
    authLoading,
    isAuthenticated,
    user,
    loading,
    loadingMore,
    hasMore,
    loadMoreTransactions,
    logout
  } = useProfile();

  const { isSearchOpen, setIsSearchOpen } = useSearch();
  const { refreshUser } = useAuthStore();

  // Посты вкладки Posts — как в публичном профиле: getProfilePosts по 8, без cleanup
  const [profilePosts, setProfilePosts] = useState<Post[]>([]);
  const [profileCursor, setProfileCursor] = useState<number | undefined>(undefined);
  const [profileHasMore, setProfileHasMore] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoadingMore, setProfileLoadingMore] = useState(false);

  const getPostType = (type: FeedType): 'media' | 'prompt' | 'scenario' | undefined => {
    if (type === 'media') return 'media';
    if (type === 'prompts') return 'prompt';
    if (type === 'scenarios') return 'scenario';
    return undefined;
  };

  const filterPostsByType = (postsToFilter: Post[], type: FeedType): Post[] => {
    if (type === 'media') {
      return postsToFilter.filter(post => {
        if (post.postType && post.postType !== 'media') return false;
        return post.media && post.media.length > 0 && post.media.some(m => !!m.url && m.url.length > 0);
      });
    }
    if (type === 'prompts') return postsToFilter.filter(post => post.postType === 'prompt');
    if (type === 'scenarios') return postsToFilter.filter(post => post.postType === 'scenario');
    return postsToFilter;
  };

  const loadProfilePosts = useCallback(async (reset: boolean) => {
    if (!user?.username) return;
    if (reset) {
      setProfileLoading(true);
      setProfilePosts([]);
      setProfileCursor(undefined);
      setProfileHasMore(false);
    }
    const apiPostType = getPostType(postType);
    try {
      const response = await usersService.getProfilePosts(user.username, 8, reset ? undefined : profileCursor, apiPostType);
      if (response.success && response.posts) {
        const filtered = filterPostsByType(response.posts, postType);
        if (reset) {
          setProfilePosts(filtered);
          if (filtered.length > 0) {
            const lastId = filtered[filtered.length - 1].id;
            setProfileCursor(typeof lastId === 'string' ? parseInt(lastId, 10) : Number(lastId));
          } else {
            setProfileCursor(undefined);
          }
        } else {
          setProfilePosts(prev => [...prev, ...filtered]);
          if (filtered.length > 0) {
            const lastId = filtered[filtered.length - 1].id;
            setProfileCursor(typeof lastId === 'string' ? parseInt(lastId, 10) : Number(lastId));
          } else {
            setProfileCursor(undefined);
          }
        }
        setProfileHasMore(response.hasMore ?? false);
      } else {
        if (reset) setProfilePosts([]);
        setProfileHasMore(false);
      }
    } catch {
      if (reset) setProfilePosts([]);
      setProfileHasMore(false);
    } finally {
      setProfileLoading(false);
      setProfileLoadingMore(false);
    }
  }, [user?.username, postType]);

  useEffect(() => {
    if (!user?.username || activeTab !== 'posts') return;
    loadProfilePosts(true);
  }, [postType, user?.username, activeTab, loadProfilePosts]);

  const handleLoadMorePosts = useCallback(async () => {
    if (profileLoadingMore || !profileHasMore || !profileCursor || !user?.username) return;
    setProfileLoadingMore(true);
    const apiPostType = getPostType(postType);
    try {
      const response = await usersService.getProfilePosts(user.username, 8, profileCursor, apiPostType);
      if (response.success && response.posts && response.posts.length > 0) {
        const filtered = filterPostsByType(response.posts, postType);
        setProfilePosts(prev => [...prev, ...filtered]);
        setProfileHasMore(response.hasMore ?? false);
        if (filtered.length > 0) {
          const lastId = filtered[filtered.length - 1].id;
          setProfileCursor(typeof lastId === 'string' ? parseInt(lastId, 10) : Number(lastId));
        } else {
          setProfileCursor(undefined);
        }
      } else {
        setProfileHasMore(false);
      }
    } catch {
      setProfileHasMore(false);
    } finally {
      setProfileLoadingMore(false);
    }
  }, [postType, user?.username, profileCursor, profileHasMore, profileLoadingMore]);

  const filteredPosts = useMemo(() => profilePosts, [profilePosts]);

  // Filter drafts by type (same logic as posts)
  const filteredDrafts = useMemo(() => {
    let list: Post[] = [];
    if (draftPostType === 'media') {
      list = drafts.filter(post => {
        if (post.postType && post.postType !== 'media') return false;
        return post.media && post.media.length > 0 && post.media.some(m => !!m.url && m.url.length > 0);
      });
    } else if (draftPostType === 'prompts') {
      list = drafts.filter(post => post.postType === 'prompt');
    } else if (draftPostType === 'scenarios') {
      list = drafts.filter(post => post.postType === 'scenario');
    } else {
      list = drafts;
    }
    return list;
  }, [drafts, draftPostType]);

  const handleLike = async (postId: string) => {
    const post = filteredPosts.find(p => p.id === postId);
    if (!post) return;
    const wasLiked = post.isLiked;
    try {
      if (wasLiked) await postService.unlikePost(postId);
      else await postService.likePost(postId);
      setProfilePosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, isLiked: !wasLiked, likesCount: (p.likesCount || 0) + (wasLiked ? -1 : 1) }
          : p
      ));
    } catch {
      // ignore
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      await postService.deletePost(postId);
      loadProfilePosts(true);
    } catch {
      // ignore
    }
  };

  if (authLoading || !isAuthenticated || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const glassButtonStyle = {
    backgroundColor: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    backdropFilter: 'blur(2px)',
    WebkitBackdropFilter: 'blur(2px)',
    boxShadow: 'none',
  };

  return (
    <div 
      className="min-h-screen bg-[var(--background)] pt-14 md:pt-8 pb-16 relative"
      data-scrollable
    >
      {/* Mobile Search */}
      <MobileSearch hideTriggerButton />

      {/* Верхняя панель: размеры в точности как в feed (76px, 88px, 76px; h-8) */}
      <div
        className={`fixed top-4 left-4 right-4 xl:hidden z-50 flex justify-between items-center gap-2 transition-opacity duration-300 ${
          isSearchOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <Link href="/feed" className="flex items-center justify-center shrink-0 w-[76px] h-8" aria-label={t('nav.feed')}>
          <div
            className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
            style={glassButtonStyle}
            onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
            onMouseUp={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
            onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
            onTouchEnd={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
          >
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
            </svg>
          </div>
        </Link>
        <button type="button" onClick={() => setIsSearchOpen(true)} className="flex items-center justify-center shrink-0 min-w-[96px] h-8 px-3" aria-label={t('search.title')}>
          <div
            className="relative flex items-center justify-center gap-2 w-full min-w-0 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
            style={glassButtonStyle}
            onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
            onMouseUp={(e) => { const el = e.currentTarget as HTMLElement; setTimeout(() => { if (el) el.style.boxShadow = 'none'; }, 1000); }}
            onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
            onTouchEnd={(e) => { const el = e.currentTarget as HTMLElement; setTimeout(() => { if (el) el.style.boxShadow = 'none'; }, 1000); }}
          >
            <svg className="w-4 h-4 text-white flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <span className="text-sm font-medium text-white whitespace-nowrap truncate min-w-0">{t('search.title')}</span>
          </div>
        </button>
        <Link href="/points" className="flex items-center justify-center shrink-0 min-w-[76px] h-8" aria-label={t('nav.points')}>
          <div
            className="relative flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
            style={glassButtonStyle}
            onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
            onMouseUp={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
            onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
            onTouchEnd={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
          >
            <svg className="w-4 h-4 text-yellow-400 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z"/>
            </svg>
            <span className="text-sm font-medium text-white tabular-nums truncate">{formatBalance(balance, 2)}</span>
          </div>
        </Link>
      </div>

      <div className="max-w-4xl mx-auto px-4 md:px-4">
        {/* Плашка 1: инфа о профиле (как в points) */}
        <ProfileHeader
          user={user}
          postsCount={profilePosts.length}
          balance={balance}
          followersCount={followersCount}
          followingCount={followingCount}
          onShowFollowers={() => setShowFollowersModal(true)}
          onShowFollowing={() => setShowFollowingModal(true)}
          onAvatarUpdate={async (url) => {
            await refreshUser();
          }}
          onPostsClick={() => {
            setActiveTab('posts');
            setPostType('media');
          }}
        />

        {/* Плашка 2: вкладки и контент (посты, черновики и т.д.) — в том же стиле что и первая */}
        <div
          className="relative rounded-2xl overflow-hidden p-4 md:p-6 -mx-1 md:mx-0 mb-8 profile-page-glass"
          style={{ position: 'relative' }}
        >
          <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.08) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)' }} />
          <div className="absolute inset-0 pointer-events-none rounded-2xl z-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.06) 0%, transparent 70%)' }} />
          <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'rgba(255, 255, 255, 0.05)', mixBlendMode: 'overlay' }} />
          <div className="relative z-10">
          <ProfileTabs 
            activeTab={activeTab} 
            onTabChange={(tab) => {
              setActiveTab(tab);
              setSwipeDirection(null);
            }}
            onSwipeDirection={setSwipeDirection}
          />

          <div className="border-t border-white/10 my-4" aria-hidden />

          <div className="relative overflow-hidden">
          <div
            key={activeTab}
            className="animate-tab-content"
            style={{
              animation: swipeDirection === 'right' 
                ? 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)' 
                : swipeDirection === 'left'
                ? 'slideInFromLeft 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)'
                : 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)',
            }}
          >
            {activeTab === 'posts' ? (
            <div className="space-y-6">
              {/* Post Type Selector */}
              <PostTypeSelector 
                currentType={postType} 
                onTypeChange={(type) => {
                  // Определяем направление для анимации
                  const types: FeedType[] = ['media', 'prompts', 'scenarios'];
                  const currentIdx = types.indexOf(postType);
                  const newIdx = types.indexOf(type);
                  setSwipeDirection(newIdx > currentIdx ? 'right' : 'left');
                  setPostType(type);
                }} 
              />
              
              <div className="flex justify-end">
                <button
                  onClick={() => router.push('/generate')}
                  className="hidden md:flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
                  style={glassButtonStyle}
                  onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                  onMouseUp={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
                  onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                  onTouchEnd={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
                >
                  <span className="text-sm font-medium text-white">+ {t('nav.create')}</span>
                </button>
              </div>
              
              {/* Posts Display */}
              <div
                key={postType}
                className="animate-tab-content"
                style={{
                  animation: swipeDirection === 'right' 
                    ? 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)' 
                    : swipeDirection === 'left'
                    ? 'slideInFromLeft 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)'
                    : 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)',
                }}
              >
              {postType === 'media' ? (
                <PostGrid 
                  posts={filteredPosts} 
                  onPostClick={handlePostClick}
                  onLoadMore={handleLoadMorePosts}
                  hasMore={profileHasMore}
                  isLoadingMore={profileLoadingMore || profileLoading}
                />
              ) : (
                <div className="space-y-6">
                  {filteredPosts.length === 0 ? (
                    <div className="text-center py-12">
                      <div className="inline-flex items-center justify-center p-4 rounded-2xl mb-4" style={glassButtonStyle}>
                        <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                        </svg>
                      </div>
                      <p className="text-white">
                        {t('profile.noPostsYet')} {postType === 'prompts' ? 'Prompts' : 'Scenarios'}. {t('nav.create')} {t('profile.your')} {t('profile.first')}!
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-4">
                        {filteredPosts.map((post) => (
                          <div key={post.id} className="w-full">
                            {postType === 'prompts' ? (
                              <PromptCard post={post} onLike={handleLike} onDelete={handleDelete} />
                            ) : (
                              <ScenarioCard post={post} onLike={handleLike} onDelete={handleDelete} />
                            )}
                          </div>
                        ))}
                      </div>
                      {/* Infinite scroll trigger for prompts/scenarios */}
                      <InfiniteScrollTrigger
                        hasMore={profileHasMore}
                        isLoadingMore={profileLoadingMore || profileLoading}
                        onLoadMore={handleLoadMorePosts}
                      />
                    </>
                  )}
                </div>
              )}
              </div>
              
              <button
                onClick={() => router.push('/generate')}
                className="md:hidden w-full flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
                style={glassButtonStyle}
                onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                onMouseUp={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
                onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                onTouchEnd={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
              >
                <span className="text-sm font-medium text-white">+ {t('nav.create')} {t('profile.posts')}</span>
              </button>
            </div>
          ) : activeTab === 'drafts' ? (
            <div className="space-y-6">
              <PostTypeSelector
                currentType={draftPostType}
                onTypeChange={(type) => {
                  const types: FeedType[] = ['media', 'prompts', 'scenarios'];
                  const currentIdx = types.indexOf(draftPostType);
                  const newIdx = types.indexOf(type);
                  setSwipeDirection(newIdx > currentIdx ? 'right' : 'left');
                  setDraftPostType(type);
                }}
              />
              <div className="flex justify-end">
                <button
                  onClick={() => router.push('/generate')}
                  className="hidden md:flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
                  style={glassButtonStyle}
                  onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                  onMouseUp={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
                  onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                  onTouchEnd={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
                >
                  <span className="text-sm font-medium text-white">+ {t('nav.create')}</span>
                </button>
              </div>
              <div
                key={draftPostType}
                className="animate-tab-content"
                style={{
                  animation: swipeDirection === 'right'
                    ? 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)'
                    : swipeDirection === 'left'
                    ? 'slideInFromLeft 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)'
                    : 'slideInFromRight 0.4s cubic-bezier(0.25, 0.1, 0.25, 1)',
                }}
              >
              {filteredDrafts.length > 0 ? (
                draftPostType === 'media' ? (
                  <PostGrid
                    posts={filteredDrafts}
                    onPostClick={handlePostClick}
                  />
                ) : (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      {filteredDrafts.map((post) => (
                        <div key={post.id} className="w-full">
                          {draftPostType === 'prompts' ? (
                            <PromptCard post={post} onLike={handleLike} onDelete={handleDelete} />
                          ) : (
                            <ScenarioCard post={post} onLike={handleLike} onDelete={handleDelete} />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <div className="text-center py-12">
                  <div className="inline-flex items-center justify-center p-4 rounded-2xl mb-4" style={glassButtonStyle}>
                    <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                    </svg>
                  </div>
                  <p className="text-white">
                    {t('profile.noPostsYet')} {draftPostType === 'prompts' ? 'Prompts' : draftPostType === 'scenarios' ? 'Scenarios' : 'Media'}. {t('nav.create')} {t('profile.your')} {t('profile.first')}!
                  </p>
                </div>
              )}
              </div>
              <button
                onClick={() => router.push('/generate')}
                className="md:hidden w-full flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden"
                style={glassButtonStyle}
                onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                onMouseUp={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
                onTouchStart={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; }}
                onTouchEnd={(e) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); }}
              >
                <span className="text-sm font-medium text-white">+ {t('nav.create')} {t('profile.posts')}</span>
              </button>
            </div>
          ) : activeTab === 'products' ? (
            <div className="space-y-6">
              <ProductsList />
            </div>
          ) : activeTab === 'p2pStats' ? (
            <div className="space-y-6">
              {user && <P2PStatsSection userId={user.id} isOwnProfile={true} />}
            </div>
          ) : null}
          </div>
          </div>
        </div>

        {/* Модальные окна подписчиков и подписок */}
        {user && (
          <>
            <FollowersList
              isOpen={showFollowersModal}
              onClose={() => setShowFollowersModal(false)}
              username={user.username}
              type="followers"
              title={t('profile.yourFollowers')}
              isOwnProfile={true}
            />
            <FollowersList
              isOpen={showFollowingModal}
              onClose={() => setShowFollowingModal(false)}
              username={user.username}
              type="following"
              title={t('profile.yourFollowing')}
              isOwnProfile={true}
              onUnfollow={handleUnfollow}
            />
          </>
        )}
        </div>
      </div>

    </div>
  );
}