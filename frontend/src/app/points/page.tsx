'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { useTranslation } from '@/shared/hooks/useTranslation';
import { PointsCard } from '@/features/points/ui/PointsCard';
import { TransactionsList } from '@/features/points/ui/TransactionsList';
import { MobileSearch } from '@/features/search/ui/MobileSearch';
import { useSearch } from '@/features/search/context/SearchContext';

export default function PointsPage() {
  const { isAuthenticated, loading: authLoading, user } = useAuthStore();
  const { balance, loadBalance, transactions, loadTransactions, loadMoreTransactions, loading, hasMore } = usePointsStore();
  const { t } = useTranslation();
  const [loadingMore, setLoadingMore] = useState(false);
  const router = useRouter();
  const { isSearchOpen } = useSearch();

  useEffect(() => {
    // Ждем, пока загрузится аутентификация
    if (authLoading) {
      return;
    }

    if (!isAuthenticated) {
      router.push('/login');
      return;
    }

    if (isAuthenticated) {
      loadBalance();
      loadTransactions();
    }
  }, [isAuthenticated, authLoading, router, loadBalance, loadTransactions]);

  const handleRefresh = async () => {
    await loadBalance();
    await loadTransactions();
  };

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      await loadMoreTransactions();
    } finally {
      setLoadingMore(false);
    }
  };

  // Показываем загрузку пока проверяется авторизация
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  // Если не авторизован, показываем загрузку (редирект произойдет в useEffect)
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div 
      className="relative bg-[var(--background)] overflow-x-hidden md:overflow-x-visible pb-0 md:pb-0 points-page"
      style={{
        touchAction: 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {/* Mobile Search */}
      <MobileSearch />

      {/* Кнопка профиля в левом верхнем углу (Liquid Glass стиль) - только на мобилке */}
      <button
        onClick={() => {
          if (isAuthenticated) {
            router.push('/profile');
          } else {
            router.push('/login');
          }
        }}
        className={`fixed top-4 left-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 -translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div 
          className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={{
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
          {/* Иконка - по центру */}
          <div className="relative z-10" style={{ filter: 'none', WebkitFilter: 'none' }}>
            {isAuthenticated && user ? (
              <svg 
                className="w-4 h-4 text-white" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth={2.5}
                viewBox="0 0 24 24"
                style={{ shapeRendering: 'geometricPrecision' }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            ) : (
              <svg 
                className="w-4 h-4 text-white" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth={2.5}
                viewBox="0 0 24 24"
                style={{ shapeRendering: 'geometricPrecision' }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
            )}
          </div>
        </div>
      </button>

      {/* Кнопка feed в правом верхнем углу (Liquid Glass стиль) - только на мобилке */}
      <button
        onClick={() => router.push('/feed')}
        className={`fixed top-4 right-4 xl:hidden z-50 group transition-all duration-300 ${
          isSearchOpen ? 'opacity-0 translate-x-full pointer-events-none' : 'opacity-100 translate-x-0'
        }`}
      >
        <div 
          className="relative flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden min-w-[76px]"
          style={{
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
          {/* Иконка домика */}
          <div className="relative z-10" style={{ filter: 'none', WebkitFilter: 'none' }}>
            <svg 
              className="w-4 h-4 text-white" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth={2.5}
              viewBox="0 0 24 24"
              style={{ shapeRendering: 'geometricPrecision' }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
            </svg>
          </div>
        </div>
      </button>

      {/* Контент - десктоп остается без изменений */}
      <div className="min-h-screen pb-20 md:pb-0">
        <div className="max-w-4xl mx-auto px-4 py-6">
          {/* Заголовок скрыт на мобилке, виден на десктопе */}
          <h1 className="hidden md:block text-2xl font-bold text-[var(--foreground)] mb-6">{t('points.title')}</h1>
          <PointsCard balance={balance} />
          <TransactionsList
            transactions={transactions}
            loading={loading}
            loadingMore={loadingMore}
            hasMore={hasMore}
            onRefresh={handleRefresh}
            onLoadMore={handleLoadMore}
          />
        </div>
      </div>
    </div>
  );
}
