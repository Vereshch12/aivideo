import React, { useEffect, useRef, useState } from 'react';
import { Post } from '@/entities/post';
import { ClockIcon } from '@heroicons/react/24/outline';

interface PostGridProps {
  posts: Post[];
  onPostClick: (post: Post) => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
}

export function PostGrid({ posts, onPostClick, onLoadMore, hasMore = false, isLoadingMore = false }: PostGridProps) {
  const observerTarget = useRef<HTMLDivElement>(null);

  // Filter out posts without media (for media posts)
  const filteredPosts = posts.filter(post => {
    // For media posts, require at least one media with valid URL
    if (!post.postType || post.postType === 'media') {
      return post.media && post.media.length > 0 && post.media.some(m => !!m.url && m.url.length > 0);
    }
    // For other types (prompt/scenario), allow through
    return true;
  });

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore && onLoadMore) {
          onLoadMore();
        }
      },
      { threshold: 0.1 }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasMore, isLoadingMore, onLoadMore]);

  if (filteredPosts.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="inline-block p-4 bg-[var(--card-bg)] rounded-xl mb-4">
          <svg className="w-12 h-12 text-[var(--foreground)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
          </svg>
        </div>
        <p className="text-[var(--foreground)]">No posts yet. Create your first one!</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
        {filteredPosts.map((post) => (
          <PostGridItem key={post.id} post={post} onPostClick={onPostClick} />
        ))}
      </div>
      
      {/* Infinite scroll trigger */}
      {hasMore && (
        <div ref={observerTarget} className="h-10 flex items-center justify-center py-4">
          {isLoadingMore && (
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500"></div>
          )}
        </div>
      )}
    </>
  );
}

interface PostGridItemProps {
  post: Post;
  onPostClick: (post: Post) => void;
}

function PostGridItem({ post, onPostClick }: PostGridItemProps) {
  const [thumbnailError, setThumbnailError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const media = post.media && post.media.length > 0 ? post.media[0] : null;

  useEffect(() => {
    // Устанавливаем первый кадр видео как превью
    if (videoRef.current && media?.url && !media?.thumbnailUrl) {
      const video = videoRef.current;
      const handleLoadedMetadata = () => {
        if (video.readyState >= 1) {
          video.currentTime = 0.1; // Устанавливаем первый кадр
        }
      };
      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      return () => {
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      };
    }
  }, [media?.url, media?.thumbnailUrl]);

  if (!media?.url) {
    return (
      <div
        onClick={() => onPostClick(post)}
        className="relative h-48 bg-[var(--card-bg)] rounded-xl overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary-500/50 transition-all group"
      >
        <div className="w-full h-full bg-gradient-to-br from-primary-500/20 to-primary-600/10 flex items-center justify-center">
          <p className="text-[var(--foreground-secondary)]">No media</p>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onPostClick(post)}
      className="relative h-48 bg-[var(--card-bg)] rounded-xl overflow-hidden cursor-pointer hover:ring-2 hover:ring-primary-500/50 transition-all group"
    >
      {media.thumbnailUrl && !thumbnailError ? (
        <img
          src={media.thumbnailUrl}
          alt={post.caption || 'Video thumbnail'}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setThumbnailError(true)}
        />
      ) : !videoError ? (
        <video
          ref={videoRef}
          src={media.url}
          className="w-full h-full object-cover"
          muted
          loop
          playsInline
          preload="metadata"
          onError={() => setVideoError(true)}
          onMouseEnter={(e) => {
            const target = e.target as HTMLVideoElement;
            if (target.readyState >= 2) {
              target.play().catch(() => {});
            }
          }}
          onMouseLeave={(e) => {
            const target = e.target as HTMLVideoElement;
            target.pause();
            target.currentTime = 0.1;
          }}
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-primary-500/20 to-primary-600/10 flex items-center justify-center">
          <p className="text-[var(--foreground-secondary)] text-sm">Video</p>
        </div>
      )}
      
      {media.duration && (
        <div className="absolute top-2 right-2 bg-[var(--card-bg)]/50 backdrop-blur-sm text-white text-xs px-2 py-1 rounded-full flex items-center">
          <ClockIcon className="w-3 h-3 mr-1" />
          {media.duration || '0:15'}
        </div>
      )}
      
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
        <div className="absolute bottom-0 left-0 right-0 p-4">
          <p className="text-white text-sm font-medium line-clamp-2">{post.caption || 'No caption'}</p>
        </div>
      </div>
    </div>
  );
}