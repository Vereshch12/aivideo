'use client';

import { useTranslation } from '@/shared/hooks/useTranslation';
import { CheckIcon, UserPlusIcon } from '@heroicons/react/24/outline';

type FollowActionButtonProps = {
  isFollowing: boolean;
  isLoading: boolean;
  confirmingUnfollow: boolean;
  onFollow: () => void;
  onUnfollowClick: () => void;
  onConfirmUnfollow: () => void;
  onCancelUnfollow: () => void;
  disabled?: boolean;
};

const GLASS = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
};

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
};

export function FollowActionButton({
  isFollowing,
  isLoading,
  confirmingUnfollow,
  onFollow,
  onUnfollowClick,
  onConfirmUnfollow,
  onCancelUnfollow,
  disabled = false,
}: FollowActionButtonProps) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={isFollowing ? onUnfollowClick : onFollow}
      disabled={isLoading || disabled || confirmingUnfollow}
      className="relative flex items-center justify-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px] disabled:opacity-50 disabled:cursor-not-allowed"
      style={isFollowing ? { ...GLASS, border: '1px solid rgba(103, 0, 230, 0.4)', background: 'rgba(103, 0, 230, 0.15)' } : GLASS}
      {...glassHandlers}
    >
      {isLoading ? (
        <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
      ) : isFollowing ? (
        <CheckIcon className="w-4 h-4 text-white" />
      ) : (
        <UserPlusIcon className="w-4 h-4 text-white" />
      )}
      <span className="text-sm font-medium text-white">
        {isFollowing ? t('profile.following') : t('profile.follow')}
      </span>
    </button>
  );
}
