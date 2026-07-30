'use client';

import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useEffect } from 'react';
import { ServersList } from '@/features/gpu-servers/ui/ServersList';
import { usePullToRefresh } from '@/shared/hooks/usePullToRefresh';
import { Button } from '@/shared/ui/button/button';

export default function ServersPage() {
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    // Ждем, пока загрузится аутентификация
    if (authLoading) {
      return;
    }

    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
  }, [isAuthenticated, authLoading, router]);

  // Pull-to-refresh для мобильных устройств
  const { isRefreshing, pullDistance, pullProgress } = usePullToRefresh({
    onRefresh: async () => {
      // Перезагружаем страницу для обновления серверов
      window.location.reload();
    },
    enabled: true,
    threshold: 80,
  });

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
      className="min-h-screen bg-[var(--background)] pt-4 md:pt-8 pb-16"
      data-scrollable
    >
      {/* Pull-to-refresh индикатор */}
      {pullDistance > 0 && (
        <div 
          className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center pointer-events-none"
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
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => router.back()} className="p-2">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </Button>
            <h1 className="text-3xl font-bold text-[var(--foreground)]">My GPU Servers</h1>
          </div>
          <button
            onClick={() => router.push('/add-server')}
            className="inline-flex items-center justify-center rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 transition-colors"
          >
            + Add Server
          </button>
        </div>
        <ServersList />
      </div>
    </div>
  );
}

