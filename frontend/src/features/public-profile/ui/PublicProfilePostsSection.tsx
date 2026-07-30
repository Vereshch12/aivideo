'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { Post } from "@/entities/post";
import { PostGrid, PostTypeSelector, PromptCard, ScenarioCard } from "@/features/posts";
import { FeedType } from "@/features/posts/types";
import { postService } from "@/entities/post";
import { usersService } from "@/entities/user";
import { InfiniteScrollTrigger } from "@/shared/ui/InfiniteScrollTrigger";
import { useTranslation } from '@/shared/hooks/useTranslation';

interface PublicProfilePostsSectionProps {
  username: string;
  posts: Post[];
  onPostClick: (post: Post) => void;
}

const glassButtonStyle = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
} as const;

export function PublicProfilePostsSection({ username, posts: initialPosts, onPostClick }: PublicProfilePostsSectionProps) {
  const { t } = useTranslation();
  const [postType, setPostType] = useState<FeedType>('media');
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const [displayedPosts, setDisplayedPosts] = useState<Post[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<number | undefined>(undefined);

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

  const loadPosts = async (apiPostType?: 'media' | 'prompt' | 'scenario') => {
    try {
      const response = await usersService.getProfilePosts(username, 8, undefined, apiPostType);
      if (response.success && response.posts) {
        const filtered = filterPostsByType(response.posts, postType);
        setDisplayedPosts(filtered);
        setHasMore(response.hasMore ?? false);
        if (filtered.length > 0) {
          setCursor(parseInt(String(filtered[filtered.length - 1].id)));
        } else {
          setCursor(undefined);
        }
      } else {
        setDisplayedPosts([]);
        setHasMore(false);
        setCursor(undefined);
      }
    } catch (error) {
      setDisplayedPosts([]);
      setHasMore(false);
      setCursor(undefined);
    }
  };

  useEffect(() => {
    const apiPostType = getPostType(postType);
    setDisplayedPosts([]);
    setCursor(undefined);
    setHasMore(false);
    loadPosts(apiPostType);
  }, [postType, username]);

  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMore || !cursor) return;
    setIsLoadingMore(true);
    try {
      const apiPostType = getPostType(postType);
      const response = await usersService.getProfilePosts(username, 8, cursor, apiPostType);
      if (response.success && response.posts) {
        const filtered = filterPostsByType(response.posts, postType);
        setDisplayedPosts(prev => [...prev, ...filtered]);
        setHasMore(response.hasMore ?? false);
        if (filtered.length > 0) {
          setCursor(parseInt(String(filtered[filtered.length - 1].id)));
        } else setCursor(undefined);
      } else setHasMore(false);
    } catch (error) {
      setHasMore(false);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const filteredPosts = displayedPosts;

  const handleLike = async (postId: string) => {
    const post = filteredPosts.find(p => p.id === postId);
    if (!post) return;
    const wasLiked = post.isLiked;
    try {
      if (wasLiked) await postService.unlikePost(postId);
      else await postService.likePost(postId);
      setDisplayedPosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, isLiked: !wasLiked, likesCount: (p.likesCount || 0) + (wasLiked ? -1 : 1) }
          : p
      ));
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  const types: FeedType[] = ['media', 'prompts', 'scenarios'];

  return (
    <div className="space-y-6">
      <PostTypeSelector
        currentType={postType}
        onTypeChange={(type) => {
          const currentIdx = types.indexOf(postType);
          const newIdx = types.indexOf(type);
          setSwipeDirection(newIdx > currentIdx ? 'right' : 'left');
          setPostType(type);
        }}
      />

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
            onPostClick={onPostClick}
            onLoadMore={handleLoadMore}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
          />
        ) : (
          <div className="space-y-6">
            {filteredPosts.length === 0 ? (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center p-4 rounded-2xl mb-4" style={glassButtonStyle}>
                  <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <p className="text-white">
                  {t('profile.noPostsYet')} {postType === 'prompts' ? 'Prompts' : 'Scenarios'}.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {filteredPosts.map((post) => (
                    <div key={post.id} className="w-full">
                      {postType === 'prompts' ? (
                        <PromptCard post={post} onLike={handleLike} />
                      ) : (
                        <ScenarioCard post={post} onLike={handleLike} />
                      )}
                    </div>
                  ))}
                </div>
                <InfiniteScrollTrigger
                  hasMore={hasMore}
                  isLoadingMore={isLoadingMore}
                  onLoadMore={handleLoadMore}
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
