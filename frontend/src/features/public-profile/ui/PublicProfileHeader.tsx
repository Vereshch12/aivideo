'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Avatar } from '@/shared/ui/avatar';
import { AvatarViewer } from '@/shared/ui/avatar-viewer';
import { useTranslation } from '@/shared/hooks/useTranslation';

interface PublicProfileHeaderProps {
  username: string;
  avatarUrl?: string;
  joinedDate?: string;
  postCount: number;
  followersCount: number;
  followingCount: number;
  pointsBalance?: number;
  isOwnProfile: boolean;
  onShowFollowers: () => void;
  onShowFollowing: () => void;
  /** При клике на счётчик постов — переключить на вкладку Posts (media) */
  onPostsClick?: () => void;
  /** Кнопки Follow/Transfer и форма перевода (для чужого профиля) */
  children?: React.ReactNode;
}

const glassStyle = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
} as const;

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
};

const profileCardStyle = {
  backgroundColor: 'rgba(0, 0, 0, 0.013)',
  border: '1px solid rgba(103, 0, 230, 0.2)',
  backdropFilter: 'blur(20px) saturate(180%)',
  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
  boxShadow: '0 4px 30px rgba(0, 0, 0, 0.02), 0 0 20px rgba(103, 0, 230, 0.1), inset 0 0 0 1px rgba(103, 0, 230, 0.1)',
};

export function PublicProfileHeader({
  username,
  avatarUrl,
  joinedDate,
  postCount,
  followersCount,
  followingCount,
  pointsBalance,
  isOwnProfile,
  onShowFollowers,
  onShowFollowing,
  onPostsClick,
  children,
}: PublicProfileHeaderProps) {
  const { t } = useTranslation();
  const [isAvatarViewerOpen, setIsAvatarViewerOpen] = useState(false);

  return (
    <>
      <div
        className="relative rounded-2xl overflow-hidden mb-6 md:mb-8"
        style={profileCardStyle}
      >
        <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.2) 0%, rgba(103, 0, 230, 0.05) 30%, transparent 60%)' }} />
        <div className="absolute inset-0 pointer-events-none rounded-2xl z-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.15) 0%, transparent 70%)' }} />
        <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'rgba(255, 255, 255, 0.08)', mixBlendMode: 'overlay' }} />

        <div className="relative z-10 p-4 md:p-6 text-[var(--foreground)]">
          <div className="flex items-start gap-3 md:gap-4">
            <button
              type="button"
              onClick={() => setIsAvatarViewerOpen(true)}
              className="relative flex-shrink-0 w-[72px] h-[72px] rounded-2xl flex items-center justify-center overflow-hidden transition-all duration-200 hover:scale-105 active:scale-90"
              style={glassStyle}
              {...glassHandlers}
              aria-label="View profile photo"
            >
              <Avatar
                avatarUrl={avatarUrl}
                username={username}
                size="xl"
                className="!w-[72px] !h-[72px] !rounded-2xl"
              />
            </button>
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <p className="text-lg font-bold text-white">@{username?.toLowerCase() || 'user'}</p>
              {joinedDate && (
                <p className="text-sm text-white/80">
                  {t('profile.joined')} {joinedDate}
                </p>
              )}
              {!isOwnProfile && pointsBalance !== undefined && (
                <p className="text-sm text-white/80">
                  {t('points.balance')}: <span className="font-semibold text-white">{pointsBalance}</span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 justify-center md:justify-center mt-4">
            <button
              type="button"
              onClick={() => onPostsClick?.()}
              className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
              style={glassStyle}
              {...glassHandlers}
            >
              <span className="text-sm font-bold text-white tabular-nums">{postCount}</span>
              <span className="text-xs text-white/90">{t('profile.posts')}</span>
            </button>
            <button
              type="button"
              onClick={onShowFollowers}
              className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
              style={glassStyle}
              {...glassHandlers}
            >
              <span className="text-sm font-bold text-white tabular-nums">{followersCount}</span>
              <span className="text-xs text-white/90">{t('profile.followers')}</span>
            </button>
            <button
              type="button"
              onClick={onShowFollowing}
              className="flex items-center justify-center gap-1.5 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
              style={glassStyle}
              {...glassHandlers}
            >
              <span className="text-sm font-bold text-white tabular-nums">{followingCount}</span>
              <span className="text-xs text-white/90">{t('profile.following')}</span>
            </button>
          </div>

          {isOwnProfile && (
            <div className="mt-4 flex flex-col items-center">
              <Link href="/profile" className="text-sm text-primary-400 hover:text-primary-300 hover:underline">
                {t('profile.viewFullProfile')}
              </Link>
            </div>
          )}

          {children && <div className="mt-4">{children}</div>}
        </div>
      </div>

      <AvatarViewer
        isOpen={isAvatarViewerOpen}
        onClose={() => setIsAvatarViewerOpen(false)}
        avatarUrl={avatarUrl}
        username={username}
      />
    </>
  );
}
