'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/features/auth/model/useAuthStore';
import { usePwaStore } from '@/features/pwa/model/usePwaStore';
import { usePointsStore } from '@/features/points/model/usePointsStore';
import { useLanguageStore } from '@/features/settings/model/useLanguageStore';

export function Providers({ children }: { children: React.ReactNode }) {
  const { initialize, isAuthenticated } = useAuthStore();
  const { loadBalance } = usePointsStore();
  const { setIsInstallable, setDeferredPrompt } = usePwaStore();
  const { initialize: initializeLanguage } = useLanguageStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Инициализация языка (должна быть первой)
    initializeLanguage();

    // Инициализация аутентификации
    initialize();

    // PWA установка
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Проверяем, установлено ли приложение как PWA
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (!isStandalone) {
      // Можно добавить логику для определения, когда показывать подсказку
    }

    setMounted(true);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, [initialize, initializeLanguage, setIsInstallable, setDeferredPrompt]);

  // Загружаем баланс после успешной аутентификации (с задержкой чтобы не перезаписать баланс установленный при регистрации)
  useEffect(() => {
    if (isAuthenticated) {
      // Небольшая задержка чтобы баланс установленный при регистрации не перезаписался
      const timeoutId = setTimeout(() => {
        loadBalance();
      }, 1000);
      return () => clearTimeout(timeoutId);
    }
  }, [isAuthenticated, loadBalance]);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return <>{children}</>;
}