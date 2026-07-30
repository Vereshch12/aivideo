'use client';

import { useEffect, useRef } from 'react';

interface InfiniteScrollTriggerProps {
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
}

export function InfiniteScrollTrigger({ hasMore, isLoadingMore, onLoadMore }: InfiniteScrollTriggerProps) {
  const observerTarget = useRef<HTMLDivElement>(null);
  const isLoadingMoreRef = useRef(isLoadingMore);

  useEffect(() => {
    isLoadingMoreRef.current = isLoadingMore;
  }, [isLoadingMore]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMoreRef.current) {
          onLoadMore();
        }
      },
      {
        threshold: 0.1,
        rootMargin: '100px',
      }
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
  }, [hasMore, onLoadMore]);

  if (!hasMore) {
    return null;
  }

  return (
    <div ref={observerTarget} className="w-full h-4 flex items-center justify-center py-4">
      {isLoadingMore && (
        <div className="w-6 h-6 border-2 border-[var(--primary-500)] border-t-transparent rounded-full animate-spin" />
      )}
    </div>
  );
}
