'use client';

import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useEffect, useState } from 'react';
import { ServerDetails } from '@/features/gpu-servers/ui/ServerDetails';

export default function ServerDetailsPage() {
  const { isAuthenticated, loading: authLoading } = useAuthStore();
  const router = useRouter();
  const params = useParams();
  const serverId = params.id as string;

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
    <div className="min-h-screen bg-[var(--background)] pt-4 md:pt-8 pb-16">
      <div className="max-w-4xl mx-auto px-4">
        <button
          onClick={() => router.push('/servers')}
          className="mb-4 text-sm text-[var(--text-secondary)] hover:text-[var(--foreground)]"
        >
          ← Back to Servers
        </button>
        <ServerDetails serverId={serverId} />
      </div>
    </div>
  );
}

