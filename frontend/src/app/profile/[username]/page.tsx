'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { PointsTransferConfirmation } from '@/features/points/ui/PointsTransferConfirmation';
import { FollowersList } from '@/features/followers/ui/FollowersList';
import { UnfollowConfirmModal } from '@/features/followers/ui/UnfollowConfirmModal';
import { FollowActionButton, PublicProfileHeader, PublicProfilePostsSection, PublicProfileTabs, SendPointsForm, SendPointsToggleButton, usePublicProfile, type PublicProfileTab } from '@/features/public-profile';
import { P2PStatsSection } from '@/features/p2p/ui/P2PStatsSection';
import { usePullToRefresh } from '@/shared/hooks/usePullToRefresh';
import { MobileSearch } from '@/features/search/ui/MobileSearch';
import { useSearch } from '@/features/search/context/SearchContext';
import { formatBalance } from '@/shared/utils/formatBalance';
import { useTranslation } from '@/shared/hooks/useTranslation';

const GLASS = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
};

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => { const el = e.currentTarget as HTMLElement; setTimeout(() => { if (el) el.style.boxShadow = 'none'; }, 1000); },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => { const el = e.currentTarget as HTMLElement; setTimeout(() => { if (el) el.style.boxShadow = 'none'; }, 1000); },
};


export default function PublicProfilePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<PublicProfileTab>(() =>
    searchParams.get('tab') === 'p2pStats' ? 'p2pStats' : 'posts'
  );
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const [p2pStatsSubTab, setP2PStatsSubTab] = useState<'statistics' | 'deals' | 'reviews'>(() => {
    const sub = searchParams.get('subTab');
    return sub === 'reviews' || sub === 'deals' || sub === 'statistics' ? sub : 'statistics';
  });

  useEffect(() => {
    const tab = searchParams.get('tab');
    const subTab = searchParams.get('subTab');
    if (tab === 'p2pStats') {
      setActiveTab('p2pStats');
      if (subTab === 'reviews' || subTab === 'deals' || subTab === 'statistics') {
        setP2PStatsSubTab(subTab);
      }
    }
  }, [searchParams]);

  const {
    // Данные
    profile,
    loading,
    error,
    currentUser,

    // Подписка
    isFollowing,
    isFollowLoading,
    followersCount,
    followingCount,
    confirmingUnfollow,

    // Отправка поинтов
    isSendOpen,
    amount,
    showConfirmation,
    isTransferring,
    balance,

    // Модальные окна
    showFollowersModal,
    showFollowingModal,

    // Флаги
    isOwnProfile,
    joinedDate,

    // Обработчики
    handlePostClick,
    handleSendClick,
    handleAmountChange,
    handleShowConfirmation,
    handleConfirmTransfer,
    handleFollow,
    handleUnfollowClick,
    handleCancelUnfollow,
    handleConfirmUnfollow,
    setShowFollowersModal,
    setShowFollowingModal,
    setShowConfirmation,
  } = usePublicProfile();

  const { isSearchOpen } = useSearch();

  // Pull-to-refresh для мобильных устройств
  const { isRefreshing, pullDistance, pullProgress } = usePullToRefresh({
    onRefresh: async () => {
      // Перезагружаем страницу для обновления профиля
      window.location.reload();
    },
    enabled: true,
    threshold: 80,
  });

  return (
    <div 
      className="min-h-screen bg-[var(--background)] pt-14 md:pt-8 pb-16 px-4"
      data-scrollable
    >
      <MobileSearch />

      {/* Back — слева, как в p2p deal */}
      <button
        onClick={() => router.back()}
        className={`fixed top-4 left-4 xl:hidden z-50 transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 -translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div
          className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={GLASS}
          {...glassHandlers}
        >
          <ArrowLeftIcon className="w-5 h-5 text-white" />
        </div>
      </button>

      {/* Balance — справа, как в p2p deal */}
      <Link
        href="/points"
        className={`fixed top-4 right-4 xl:hidden z-50 transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div
          className="relative flex items-center gap-2 px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={GLASS}
          {...glassHandlers}
        >
          <svg className="w-4 h-4 text-yellow-400 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm.31-8.86c-1.77-.45-2.34-.94-2.34-1.67 0-.84.79-1.43 2.1-1.43 1.38 0 1.9.66 1.94 1.64h1.71c-.05-1.34-.87-2.57-2.49-2.97V5H10.9v1.69c-1.51.32-2.72 1.3-2.72 2.81 0 1.79 1.49 2.69 3.66 3.21 1.95.46 2.34 1.15 2.34 1.87 0 .53-.39 1.39-2.1 1.39-1.6 0-2.23-.72-2.32-1.64H8.04c.1 1.7 1.36 2.66 2.86 2.97V19h2.34v-1.67c1.52-.29 2.72-1.16 2.73-2.77-.01-2.2-1.9-2.96-3.66-3.42z" />
          </svg>
          <span className="text-sm font-semibold text-white tabular-nums">{formatBalance(balance, 2)}</span>
        </div>
      </Link>

      {/* Pull-to-refresh индикатор */}
      {pullDistance > 0 && (
        <div 
          className="fixed top-0 left-0 right-0 z-40 flex items-center justify-center pointer-events-none"
          style={{
            transform: `translateY(${Math.min(pullDistance, 80)}px)`,
            opacity: Math.min(pullProgress, 1),
          }}
        >
          <div className="bg-black/50 backdrop-blur-sm rounded-full p-3">
            {isRefreshing ? (
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
            ) : (
              <svg 
                className="w-6 h-6 text-white" 
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24"
                style={{
                  transform: `rotate(${pullProgress * 180}deg)`,
                  transition: 'transform 0.2s',
                }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"></path>
              </svg>
            )}
          </div>
        </div>
      )}
      <div className="max-w-4xl mx-auto space-y-6 pt-2">

        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500" />
          </div>
        )}

        {!loading && error && (
          <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl p-8 text-center">
            <h2 className="text-xl font-semibold text-[var(--foreground)] mb-2">
              {error}
            </h2>
            <p className="text-[var(--text-secondary)]">
              {t('profile.publicProfileNotFound')}
            </p>
          </div>
        )}

        {!loading && profile && (
          <>
            {!isOwnProfile && confirmingUnfollow && (
              <UnfollowConfirmModal
                isOpen={true}
                username={profile.user.username}
                onConfirm={handleConfirmUnfollow}
                onCancel={handleCancelUnfollow}
                isLoading={isFollowLoading}
              />
            )}

            <PublicProfileHeader
              username={profile.user.username}
              avatarUrl={profile.user.avatarUrl}
              joinedDate={joinedDate}
              postCount={profile.stats.postCount}
              followersCount={followersCount}
              followingCount={followingCount}
              pointsBalance={profile.user.pointsBalance ?? 0}
              isOwnProfile={isOwnProfile}
              onShowFollowers={() => setShowFollowersModal(true)}
              onShowFollowing={() => setShowFollowingModal(true)}
              onPostsClick={() => setActiveTab('posts')}
            >
              {!isOwnProfile && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FollowActionButton
                      isFollowing={isFollowing}
                      isLoading={isFollowLoading}
                      confirmingUnfollow={confirmingUnfollow}
                      onFollow={handleFollow}
                      onUnfollowClick={handleUnfollowClick}
                      onConfirmUnfollow={handleConfirmUnfollow}
                      onCancelUnfollow={handleCancelUnfollow}
                      disabled={!currentUser}
                    />
                    <SendPointsToggleButton 
                      isSendOpen={isSendOpen}
                      onSendClick={handleSendClick}
                    />
                  </div>
                  {isSendOpen && (
                    <SendPointsForm 
                      amount={amount}
                      balance={balance}
                      recipientUsername={profile.user.username}
                      onAmountChange={handleAmountChange}
                      onConfirmClick={handleShowConfirmation}
                    />
                  )}
                </>
              )}
            </PublicProfileHeader>

            <div
              className="relative rounded-2xl overflow-hidden p-4 md:p-6 -mx-1 md:mx-0 mb-8 profile-page-glass"
              style={{ position: 'relative' }}
            >
              <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'linear-gradient(180deg, rgba(103, 0, 230, 0.08) 0%, rgba(103, 0, 230, 0.02) 30%, transparent 60%)' }} />
              <div className="absolute inset-0 pointer-events-none rounded-2xl z-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(103, 0, 230, 0.06) 0%, transparent 70%)' }} />
              <div className="absolute inset-0 pointer-events-none z-0" style={{ background: 'rgba(255, 255, 255, 0.05)', mixBlendMode: 'overlay' }} />
              <div className="relative z-10">
                <PublicProfileTabs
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
                        <PublicProfilePostsSection
                          username={profile.user.username}
                          posts={profile.posts}
                          onPostClick={handlePostClick}
                        />
                      </div>
                    ) : (
                      <div className="space-y-6">
                        <P2PStatsSection
                          userId={profile.user.id}
                          isOwnProfile={isOwnProfile}
                          initialSubTab={p2pStatsSubTab}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {!isOwnProfile && profile && (
          <PointsTransferConfirmation
            isOpen={showConfirmation}
            onClose={() => setShowConfirmation(false)}
            onConfirm={handleConfirmTransfer}
            recipientUsername={profile.user.username}
            amount={Number(amount) || 0}
            isLoading={isTransferring}
          />
        )}

        {profile && (
          <>
            <FollowersList
              isOpen={showFollowersModal}
              onClose={() => setShowFollowersModal(false)}
              username={profile.user.username}
              type="followers"
              title={`${profile.user.username}'s Followers`}
            />
            <FollowersList
              isOpen={showFollowingModal}
              onClose={() => setShowFollowingModal(false)}
              username={profile.user.username}
              type="following"
              title={`${profile.user.username}'s Following`}
            />
          </>
        )}
      </div>

    </div>
  );
}


