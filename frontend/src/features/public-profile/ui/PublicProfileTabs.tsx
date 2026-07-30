'use client';

import { useRef, useEffect } from 'react';
import { useHorizontalSwipe } from '@/shared/hooks/useHorizontalSwipe';
import { useTranslation } from '@/shared/hooks/useTranslation';

export type PublicProfileTab = 'posts' | 'p2pStats';

interface PublicProfileTabsProps {
  activeTab: PublicProfileTab;
  onTabChange: (tab: PublicProfileTab) => void;
  onSwipeDirection?: (direction: 'left' | 'right' | null) => void;
}

const publicTabs: PublicProfileTab[] = ['posts', 'p2pStats'];

export function PublicProfileTabs({ activeTab, onTabChange, onSwipeDirection }: PublicProfileTabsProps) {
  const { t } = useTranslation();
  const currentIndex = publicTabs.indexOf(activeTab);
  const prevIndexRef = useRef(currentIndex);

  const {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handlePointerStart,
    handlePointerMove,
    handlePointerEnd,
  } = useHorizontalSwipe({
    items: publicTabs,
    currentIndex,
    onIndexChange: (index) => {
      const direction = index > prevIndexRef.current ? 'right' : 'left';
      onSwipeDirection?.(direction);
      prevIndexRef.current = index;
      onTabChange(publicTabs[index]);
    },
    threshold: 50,
    enabled: true,
  });

  useEffect(() => {
    prevIndexRef.current = currentIndex;
  }, [currentIndex]);

  const tabLabels: Record<PublicProfileTab, string> = {
    posts: t('profile.posts'),
    p2pStats: t('profile.p2pStats'),
  };

  return (
    <div
      className="mb-6"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onPointerDown={handlePointerStart}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      style={{ touchAction: 'pan-x pan-y' }}
    >
      <div
        className="relative rounded-2xl overflow-hidden"
        style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          padding: '4px',
        }}
      >
        <div className="flex gap-1 items-center overflow-x-auto scrollbar-hide" style={{ WebkitOverflowScrolling: 'touch' }}>
          {publicTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onTabChange(tab)}
              className={`relative rounded-xl text-sm font-medium transition-all flex-1 min-w-0 ${
                activeTab === tab ? 'text-white' : 'text-white/60 hover:text-white/80'
              }`}
              style={{ height: '36px' }}
            >
              {activeTab === tab && (
                <>
                  <div
                    className="absolute inset-0 rounded-xl"
                    style={{
                      border: '1px solid rgba(255, 255, 255, 0.3)',
                      background: 'rgba(255, 255, 255, 0.05)',
                    }}
                  />
                  <div
                    className="absolute inset-0 rounded-xl opacity-50"
                    style={{
                      background: 'radial-gradient(circle at center, rgba(103, 0, 230, 0.3) 0%, transparent 70%)',
                      filter: 'blur(2px)',
                    }}
                  />
                </>
              )}
              <span className="relative z-10 px-2 whitespace-nowrap overflow-hidden text-ellipsis block text-center w-full">
                {tabLabels[tab]}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
