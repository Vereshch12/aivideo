'use client';

import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { useEffect } from 'react';
import { AddServerWizard } from '@/features/gpu-servers/ui/AddServerWizard';

export default function AddServerPage() {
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
        <h1 className="text-3xl font-bold text-[var(--foreground)] mb-6">Add GPU Server</h1>
        <AddServerWizard />
      </div>
    </div>
  );
}

